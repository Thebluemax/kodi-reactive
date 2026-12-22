// ==========================================================================
// APPLICATION - Send Message Use Case
// ==========================================================================
// El bucle de un turno: envía la conversación al modelo, ejecuta las tools que
// pide, le devuelve cada resultado y repite hasta que contesta con texto.
//
// - Solo se ofrecen las tools de los grupos activos; si el modelo pide otra, no
//   se ejecuta y se le devuelve un resultado que lo dice.
// - Las tools sensibles esperan la decisión del usuario (`requestApproval`).
// - Cada resultado se acota antes de entregarse al modelo.
// - El turno se detiene al alcanzar `MAX_TOOL_ROUNDS` rondas de tools.
// - Cancelar conserva lo ya recibido y no deja llamadas sin respuesta.
//
// Un fallo de conexión (`AssistantError`) NO se lanza: vuelve en `error`, junto
// con la conversación consistente hasta ese punto.
// ==========================================================================

import { Injectable, inject } from '@angular/core';

import { AssistantError } from '../../domain/entities/assistant-error.entity';
import { LlmModel, supportsTools } from '../../domain/entities/llm-model.entity';
import { Message, MessageFactory } from '../../domain/entities/message.entity';
import { ToolInfo } from '../../domain/entities/tool-info.entity';
import { ToolCall, ToolResult, ToolResultFactory } from '../../domain/entities/tool-result.entity';
import { LlmRepository } from '../../domain/repositories/llm.repository';
import { ToolsRepository } from '../../domain/repositories/tools.repository';
import { CONTEXT_LENGTH, MAX_RESPONSE_TOKENS, MAX_TOOL_ROUNDS } from '../../domain/rules/assistant-limits';
import { isSensitive } from '../../domain/rules/sensitive-tools';
import { systemPromptFor } from '../../domain/rules/system-prompt';
import { ToolGroupId, isOffered, offeredTools } from '../../domain/rules/tool-groups';

export interface TurnInput {
  readonly model: LlmModel;
  /** La conversación hasta ahora, con el mensaje del usuario ya incluido. Sin el prompt de sistema. */
  readonly history: readonly Message[];
  /** Todas las tools del servidor; el caso de uso filtra por grupos. */
  readonly tools: readonly ToolInfo[];
  readonly activeGroups: readonly ToolGroupId[];
}

export interface TurnHooks {
  /** La conversación cambió (respuesta en curso, tool ejecutándose, resultado). */
  onMessages(messages: readonly Message[]): void;
  /** Pide al usuario confirmar una tool sensible; `true` si la acepta. */
  requestApproval(call: ToolCall): Promise<boolean>;
}

export interface TurnResult {
  /** La conversación resultante, sin llamadas a tool sin responder. */
  readonly messages: readonly Message[];
  /** Fallo de conexión que cortó el turno. */
  readonly error?: AssistantError;
}

/** Mensaje que cierra un turno al llegar al máximo de rondas. */
export const ROUND_LIMIT_MESSAGE =
  `Me detengo: se ha alcanzado el máximo de ${MAX_TOOL_ROUNDS} rondas de herramientas en este turno. ` +
  'Dime cómo quieres seguir.';

/** Mensaje de un turno en el que el modelo no contesta ni pide ninguna tool. */
export const EMPTY_REPLY_MESSAGE =
  'El modelo no ha devuelto ninguna respuesta. Vuelve a intentarlo o pídelo de otra forma.';

let callCounter = 0;
function nextCallId(): string {
  callCounter += 1;
  return `call-${callCounter}`;
}

@Injectable()
export class SendMessageUseCase {
  private readonly llm = inject(LlmRepository);
  private readonly tools = inject(ToolsRepository);

  async execute(input: TurnInput, hooks: TurnHooks, signal?: AbortSignal): Promise<TurnResult> {
    const offered = supportsTools(input.model)
      ? offeredTools(input.tools, input.activeGroups)
      : [];
    let committed: readonly Message[] = input.history;

    for (let round = 0; ; round++) {
      // ── 1. El modelo responde ──────────────────────────────────────────
      let content = '';
      let thinking = '';
      const calls: ToolCall[] = [];

      try {
        const stream = this.llm.chat(
          {
            model: input.model,
            messages: [MessageFactory.system(systemPromptFor(new Date())), ...committed],
            tools: offered,
            contextLength: CONTEXT_LENGTH,
            maxTokens: MAX_RESPONSE_TOKENS
          },
          signal
        );

        for await (const chunk of stream) {
          content += chunk.content ?? '';
          thinking += chunk.thinking ?? '';
          for (const call of chunk.toolCalls ?? []) {
            calls.push({ id: nextCallId(), name: call.name, arguments: call.arguments });
          }
          hooks.onMessages([...committed, MessageFactory.assistant(content, { thinking })]);
        }
      } catch (error) {
        if (!(error instanceof AssistantError)) {
          throw error;
        }
        return { messages: this.keepPartial(committed, content, thinking), error };
      }

      // Interrumpido: se conserva lo recibido, sin las tools que pedía.
      if (signal?.aborted) {
        return { messages: this.keepPartial(committed, content, thinking) };
      }

      // ── 2. Respuesta final ─────────────────────────────────────────────
      if (!calls.length) {
        // Vacía (p. ej. agotó el tope de la respuesta): el turno no puede acabar mudo.
        const reply = content.trim() ? content : EMPTY_REPLY_MESSAGE;
        committed = [...committed, MessageFactory.assistant(reply, { thinking })];
        hooks.onMessages(committed);
        return { messages: committed };
      }

      // ── 3. Límite de rondas ────────────────────────────────────────────
      if (round >= MAX_TOOL_ROUNDS) {
        committed = [
          ...committed,
          MessageFactory.assistant(content, { thinking }),
          MessageFactory.assistant(ROUND_LIMIT_MESSAGE)
        ];
        hooks.onMessages(committed);
        return { messages: committed };
      }

      // ── 4. Se ejecutan las tools, una a una ────────────────────────────
      const results: ToolResult[] = [];
      const withResults = (answered: readonly ToolCall[]): Message[] => [
        MessageFactory.assistant(content, { thinking, toolCalls: answered }),
        ...results.map(result => MessageFactory.tool(result))
      ];

      for (const call of calls) {
        hooks.onMessages([...committed, ...withResults(calls)]);

        let result: ToolResult | null;
        try {
          result = await this.runCall(call, input.activeGroups, hooks, signal);
        } catch (error) {
          if (!(error instanceof AssistantError)) {
            throw error;
          }
          return {
            messages: this.keepAnswered(committed, content, thinking, calls, results),
            error
          };
        }

        if (!result) {
          // Cancelado durante la tool: se conserva lo respondido hasta aquí.
          return {
            messages: this.keepAnswered(committed, content, thinking, calls, results)
          };
        }
        results.push(result);
      }

      committed = [...committed, ...withResults(calls)];
      hooks.onMessages(committed);
    }
  }

  // ── Privado ──────────────────────────────────────────────────────────────

  /** Ejecuta una llamada; `null` si el turno se canceló mientras tanto. */
  private async runCall(
    call: ToolCall,
    activeGroups: readonly ToolGroupId[],
    hooks: TurnHooks,
    signal?: AbortSignal
  ): Promise<ToolResult | null> {
    if (!isOffered(call.name, activeGroups)) {
      return ToolResultFactory.unavailable(call);
    }

    if (isSensitive(call.name)) {
      const approved = await hooks.requestApproval(call);
      if (signal?.aborted) {
        return null;
      }
      if (!approved) {
        return ToolResultFactory.rejected(call);
      }
    }

    try {
      const execution = await this.tools.callTool(call.name, call.arguments, signal);
      return signal?.aborted ? null : ToolResultFactory.executed(call, execution);
    } catch (error) {
      if (signal?.aborted) {
        return null;
      }
      throw error;
    }
  }

  /** Conserva lo recibido de una respuesta interrumpida, sin tools. */
  private keepPartial(
    committed: readonly Message[],
    content: string,
    thinking: string
  ): readonly Message[] {
    return content || thinking
      ? [...committed, MessageFactory.assistant(content, { thinking })]
      : committed;
  }

  /** Conserva solo las llamadas que llegaron a tener resultado. */
  private keepAnswered(
    committed: readonly Message[],
    content: string,
    thinking: string,
    calls: readonly ToolCall[],
    results: readonly ToolResult[]
  ): readonly Message[] {
    const answered = calls.slice(0, results.length);
    if (!answered.length) {
      return this.keepPartial(committed, content, thinking);
    }
    return [
      ...committed,
      MessageFactory.assistant(content, { thinking, toolCalls: answered }),
      ...results.map(result => MessageFactory.tool(result))
    ];
  }
}
