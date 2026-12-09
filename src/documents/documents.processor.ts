import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Job } from 'bullmq';
import { Model, Types } from 'mongoose';
import pdfParse = require('pdf-parse');
import { chunkText } from './chunker.util.js';
import { DocumentChunk, DocumentChunkDocument } from './schemas/document-chunk.schema.js';
import { DocumentRecord, DocumentRecordDocument } from './schemas/document-record.schema.js';

export interface IngestJobData {
  documentId: string;
  tenantId: string;
  filename: string;
  mimeType: string;
  fileBase64: string;
  simulateFail?: boolean;
}

@Processor('document-ingestion', {
  concurrency: 2,
  stalledInterval: 60000,
  drainDelay: 10,
})
export class DocumentsProcessor extends WorkerHost {
  private readonly logger = new Logger(DocumentsProcessor.name);

  constructor(
    @InjectModel(DocumentRecord.name)
    private readonly docModel: Model<DocumentRecordDocument>,
    @InjectModel(DocumentChunk.name)
    private readonly chunkModel: Model<DocumentChunkDocument>,
    private readonly eventEmitter: EventEmitter2,
  ) {
    super();
  }

  private async emitProgress(
    documentId: string,
    tenantId: string,
    status: string,
    progress: number,
    extra: Record<string, unknown> = {},
  ) {
    await this.docModel.updateOne(
      { _id: documentId },
      { $set: { status, progress, ...extra } },
    );

    this.eventEmitter.emit(`doc.progress.${documentId}`, {
      documentId,
      tenantId,
      status,
      progress,
      ...extra,
      timestamp: new Date().toISOString(),
    });
  }

  async process(job: Job<IngestJobData>): Promise<{ chunkCount: number }> {
    const { documentId, tenantId, filename, mimeType, fileBase64, simulateFail } = job.data;

    await this.emitProgress(documentId, tenantId, 'processing', 15);
    await job.updateProgress(15);

    if (simulateFail) {
      throw new Error('Simulated parser outage for BullMQ retry/DLQ demo');
    }

    // 1. Extract text from PDF or UTF-8 text/Markdown
    const buffer = Buffer.from(fileBase64, 'base64');
    let extractedText = '';

    if (mimeType === 'application/pdf' || filename.toLowerCase().endsWith('.pdf')) {
      const parsed = await pdfParse(buffer);
      extractedText = parsed.text;
    } else {
      extractedText = buffer.toString('utf8');
    }

    await this.emitProgress(documentId, tenantId, 'processing', 50);
    await job.updateProgress(50);

    // 2. Split into overlapping chunks
    const chunks = chunkText(extractedText, 500, 80);
    if (chunks.length === 0) {
      throw new Error('Document contains no extractable text');
    }

    await this.emitProgress(documentId, tenantId, 'processing', 80);
    await job.updateProgress(80);

    // 3. Idempotent write: clear any prior partial chunks, then bulk-insert
    const docObjectId = new Types.ObjectId(documentId);
    await this.chunkModel.deleteMany({ documentId: docObjectId });
    await this.chunkModel.insertMany(
      chunks.map((c) => ({
        tenantId,
        documentId: docObjectId,
        filename,
        chunkIndex: c.chunkIndex,
        content: c.content,
        tokenEstimate: c.tokenEstimate,
      })),
    );

    await this.emitProgress(documentId, tenantId, 'completed', 100, {
      chunkCount: chunks.length,
      errorMessage: null,
    });
    await job.updateProgress(100);

    this.logger.log(`Processed "${filename}" (${chunks.length} chunks) for tenant ${tenantId}`);
    return { chunkCount: chunks.length };
  }

  @OnWorkerEvent('failed')
  async onFailed(job: Job<IngestJobData> | undefined, err: Error) {
    if (!job) return;
    const { documentId, tenantId } = job.data;
    const maxAttempts = job.opts.attempts ?? 1;

    if (job.attemptsMade >= maxAttempts) {
      this.logger.warn(`Job ${job.id} exhausted ${maxAttempts} attempts: ${err.message}`);
      await this.emitProgress(documentId, tenantId, 'failed', 0, {
        errorMessage: err.message,
      });
    } else {
      this.logger.warn(
        `Job ${job.id} attempt ${job.attemptsMade}/${maxAttempts} failed; retrying...`,
      );
    }
  }
}