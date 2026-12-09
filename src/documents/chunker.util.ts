export interface TextChunk {
  chunkIndex: number;
  content: string;
  tokenEstimate: number;
}

export function chunkText(
  rawText: string,
  chunkSize = 500,
  overlap = 80,
): TextChunk[] {
  const normalized = rawText.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];

  if (overlap >= chunkSize) {
    throw new Error('overlap must be smaller than chunkSize');
  }

  const chunks: TextChunk[] = [];
  let start = 0;
  let index = 0;

  while (start < normalized.length) {
    const end = Math.min(start + chunkSize, normalized.length);
    const slice = normalized.slice(start, end).trim();

    if (slice.length > 0) {
      chunks.push({
        chunkIndex: index++,
        content: slice,
        tokenEstimate: Math.ceil(slice.length / 4),
      });
    }

    if (end === normalized.length) break;
    start = end - overlap;
  }

  return chunks;
}