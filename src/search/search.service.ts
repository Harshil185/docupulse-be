import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { DocumentChunk, DocumentChunkDocument } from '../documents/schemas/document-chunk.schema.js';

@Injectable()
export class SearchService {
  constructor(
    @InjectModel(DocumentChunk.name)
    private readonly chunkModel: Model<DocumentChunkDocument>,
  ) {}

  private buildSnippet(content: string, query: string): string {
    const firstTerm = query.trim().split(/\s+/)[0]?.toLowerCase() || '';
    const idx = firstTerm ? content.toLowerCase().indexOf(firstTerm) : -1;
    if (idx === -1) {
      return content.length > 220 ? `${content.slice(0, 220)}...` : content;
    }
    const start = Math.max(0, idx - 60);
    const end = Math.min(content.length, idx + 160);
    const prefix = start > 0 ? '...' : '';
    const suffix = end < content.length ? '...' : '';
    return `${prefix}${content.slice(start, end)}${suffix}`;
  }

  async searchChunks(tenantId: string, query: string, limit = 10) {
    const safeLimit = Math.min(Math.max(limit, 1), 30);

    const results = await this.chunkModel
      .find(
        {
          tenantId, // Strict multi-tenant isolation
          $text: { $search: query },
        },
        {
          score: { $meta: 'textScore' },
          documentId: 1,
          filename: 1,
          chunkIndex: 1,
          content: 1,
          tokenEstimate: 1,
        },
      )
      .sort({ score: { $meta: 'textScore' } })
      .limit(safeLimit)
      .lean();

    return {
      tenantId,
      query,
      totalMatches: results.length,
      results: results.map((r) => ({
        documentId: String(r.documentId),
        filename: r.filename,
        chunkIndex: r.chunkIndex,
        relevanceScore: Number(((r as unknown as { score?: number }).score ?? 0).toFixed(3)),
        tokenEstimate: r.tokenEstimate,
        snippet: this.buildSnippet(r.content, query),
      })),
    };
  }
}