// ==========================================================================
// PRESENTATION - Inline Markdown
// ==========================================================================
// Los modelos contestan con markdown (`**negrita**`, `*cursiva*`, `` `código` ``)
// y la burbuja es texto plano, así que los asteriscos salían tal cual. Esto no es
// un intérprete de markdown: reconoce solo el formato en línea, y devuelve
// segmentos (nunca HTML) para que la plantilla los pinte con `<strong>`, `<em>` y
// `<code>` sin `innerHTML`. Los saltos de línea y las listas ya se ven bien con
// `white-space: pre-wrap`.
// ==========================================================================

export type InlineKind = 'text' | 'bold' | 'italic' | 'bold-italic' | 'code';

export interface InlineSegment {
  readonly kind: InlineKind;
  readonly text: string;
}

// Orden de las alternativas: de más a menos asteriscos. La cursiva exige que tras
// el `*` no haya un espacio: así `* item` o `4 * 3 * 2` no se toman por formato.
const INLINE = /(\*\*\*[^*\n]+\*\*\*|\*\*[^*\n]+\*\*|\*[^*\s][^*\n]*\*|`[^`\n]+`)/;

export function parseInline(text: string): InlineSegment[] {
  const segments: InlineSegment[] = [];

  // Con un grupo de captura, `split` intercala los fragmentos de texto (índices
  // pares) con lo que casó con el patrón (impares): solo estos llevan formato.
  text.split(INLINE).forEach((part, index) => {
    if (!part) {
      return;
    }

    if (index % 2 === 0) {
      segments.push({ kind: 'text', text: part });
    } else if (part.startsWith('***')) {
      segments.push({ kind: 'bold-italic', text: part.slice(3, -3) });
    } else if (part.startsWith('**')) {
      segments.push({ kind: 'bold', text: part.slice(2, -2) });
    } else if (part.startsWith('*')) {
      segments.push({ kind: 'italic', text: part.slice(1, -1) });
    } else {
      segments.push({ kind: 'code', text: part.slice(1, -1) });
    }
  });

  return segments;
}
