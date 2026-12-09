import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { InjectModel } from '@nestjs/mongoose';
import { Queue } from 'bullmq';
import { Model } from 'mongoose';
import { IngestJobData } from './documents.processor.js';
import { DocumentRecord, DocumentRecordDocument } from './schemas/document-record.schema.js';

@Injectable()
export class DocumentsService {
  constructor(
    @InjectModel(DocumentRecord.name)
    private readonly docModel: Model<DocumentRecordDocument>,
    @InjectQueue('document-ingestion')
    private readonly ingestionQueue: Queue<IngestJobData>,
  ) {}

  async enqueueUpload(params: {
    tenantId: string;
    file: {
      originalname: string;
      mimetype: string;
      size: number;
      buffer: Buffer;
    };
    priority?: number;
    simulateFail?: boolean;
  }) {
    const { tenantId, file, priority = 5, simulateFail = false } = params;

    const allowedExt = ['.pdf', '.md', '.txt'];
    const lowerName = file.originalname.toLowerCase();
    if (!allowedExt.some((ext) => lowerName.endsWith(ext))) {
      throw new BadRequestException('Only .pdf, .md, and .txt files are supported');
    }

    const doc = await this.docModel.create({
      tenantId,
      filename: file.originalname,
      mimeType: file.mimetype,
      sizeBytes: file.size,
      status: 'queued',
      progress: 0,
    });

    const job = await this.ingestionQueue.add(
      'ingest-document',
      {
        documentId: String(doc._id),
        tenantId,
        filename: file.originalname,
        mimeType: file.mimetype,
        fileBase64: file.buffer.toString('base64'),
        simulateFail,
      },
      {
        priority: Math.min(Math.max(priority, 1), 10),
        attempts: 3,
        backoff: { type: 'exponential', delay: 3000 },
        removeOnComplete: 50,
        removeOnFail: 50,
      },
    );

    doc.jobId = String(job.id);
    await doc.save();

    return {
      documentId: String(doc._id),
      jobId: doc.jobId,
      tenantId: doc.tenantId,
      filename: doc.filename,
      status: doc.status,
      progressStreamUrl: `/api/documents/${doc._id}/progress`,
    };
  }

  async listDocuments(tenantId: string, status?: string) {
    const filter: Record<string, unknown> = { tenantId };
    if (status) filter.status = status;
    return this.docModel.find(filter).sort({ createdAt: -1 }).limit(50).lean();
  }

  async getDocument(tenantId: string, documentId: string) {
    const doc = await this.docModel.findOne({ _id: documentId, tenantId }).lean();
    if (!doc) throw new NotFoundException('Document not found for this tenant');
    return doc;
  }

  async getQueueStats() {
    const counts = await this.ingestionQueue.getJobCounts(
      'waiting',
      'active',
      'completed',
      'failed',
      'delayed',
    );
    return { queue: 'document-ingestion', counts };
  }

  async retryFailedJob(tenantId: string, documentId: string) {
    const doc = await this.docModel.findOne({ _id: documentId, tenantId });
    if (!doc) throw new NotFoundException('Document not found for this tenant');
    if (!doc.jobId) throw new BadRequestException('No BullMQ job associated with this document');

    const job = await this.ingestionQueue.getJob(doc.jobId);
    if (!job) {
      throw new NotFoundException('Original BullMQ job expired from Redis');
    }

    await job.retry();
    doc.status = 'queued';
    doc.progress = 0;
    doc.errorMessage = null;
    await doc.save();

    return { retried: true, documentId: String(doc._id), jobId: doc.jobId };
  }
}