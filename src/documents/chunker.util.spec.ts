import { chunkText } from "./chunker.util.js";

describe('Overlapping Text Chunker', () => {
  it('returns an empty array for blank or whitespace-only input', () => {
    expect(chunkText('')).toEqual([]);
    expect(chunkText('   \n\t  ')).toEqual([]);
  });

  it('normalizes extra whitespace and estimates tokens', () => {
    const chunks = chunkText('Hello    world\n\nfrom   DocuPulse', 500, 80);
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toEqual({
      chunkIndex: 0,
      content: 'Hello world from DocuPulse',
      tokenEstimate: 7,
    });
  });

  it('splits long text into sequential chunks with exact overlap', () => {
    const text = 'A'.repeat(120) + 'B'.repeat(120); // 240 chars
    const chunks = chunkText(text, 100, 20);

    expect(chunks.length).toBe(3);
    expect(chunks[0].chunkIndex).toBe(0);
    expect(chunks[1].chunkIndex).toBe(1);
    expect(chunks[2].chunkIndex).toBe(2);
    // Chunk 1 starts at 100 - 20 = 80, so its first 20 chars overlap the end of Chunk 0
    expect(chunks[1].content.slice(0, 20)).toBe(chunks[0].content.slice(-20));
  });

  it('throws an error when overlap >= chunkSize', () => {
    expect(() => chunkText('sample text', 100, 100)).toThrow(
      'overlap must be smaller than chunkSize',
    );
  });
});