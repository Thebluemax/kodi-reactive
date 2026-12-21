import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { AssistantConfigService } from '../../application/assistant-config.service';
import { FakeLlmRepository } from '../../application/testing/fake-repositories';
import { ChatChunk, ChatRequest } from '../../domain/entities/chat.entity';
import { MessageFactory } from '../../domain/entities/message.entity';
import { OllamaChatRepository } from './ollama-chat.repository';
import { OpenAiChatRepository } from './openai-chat.repository';
import { ProviderLlmRepository } from './provider-llm.repository';

describe('ProviderLlmRepository', () => {
  const ollama = new FakeLlmRepository();
  const openAi = new FakeLlmRepository();
  let config: AssistantConfigService;
  let repo: ProviderLlmRepository;

  const request: ChatRequest = {
    model: { name: 'm', capabilities: [] },
    messages: [MessageFactory.user('hola')],
    tools: [],
    contextLength: 8192,
    maxTokens: 2048
  };

  async function collect(chunks: AsyncIterable<ChatChunk>): Promise<ChatChunk[]> {
    const out: ChatChunk[] = [];
    for await (const chunk of chunks) {
      out.push(chunk);
    }
    return out;
  }

  beforeEach(() => {
    localStorage.clear();
    ollama.models = [{ name: 'de-ollama', capabilities: ['tools'] }];
    openAi.models = [{ name: 'del-servidor', capabilities: ['tools'] }];
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        ProviderLlmRepository,
        { provide: OllamaChatRepository, useValue: ollama },
        { provide: OpenAiChatRepository, useValue: openAi }
      ]
    });
    config = TestBed.inject(AssistantConfigService);
    repo = TestBed.inject(ProviderLlmRepository);
  });

  afterEach(() => localStorage.clear());

  it('con Ollama como proveedor delega en Ollama', async () => {
    ollama.script([{ content: 'de ollama' }]);

    expect(await repo.listModels()).toEqual(ollama.models);
    expect(await collect(repo.chat(request))).toEqual([{ content: 'de ollama' }]);
  });

  it('cambiar de proveedor surte efecto en la siguiente operación', async () => {
    openAi.script([{ content: 'del servidor' }]);

    config.setProvider('openai-compatible');

    expect(await repo.listModels()).toEqual(openAi.models);
    expect(await collect(repo.chat(request))).toEqual([{ content: 'del servidor' }]);
  });
});
