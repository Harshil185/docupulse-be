import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { DocumentStatus } from '../schemas/document-record.schema.js';

export class UploadDocumentResponseDto {
  @ApiProperty({ example: '665f1a2b3c4d5e6f7890abcd' })
  documentId!: string;

  @ApiProperty({ example: '42' })
  jobId!: string;

  @ApiProperty({ example: 'tenant-123' })
  tenantId!: string;

  @ApiProperty({ example: 'report.pdf' })
  filename!: string;

  @ApiProperty({ enum: ['queued', 'processing', 'completed', 'failed'], example: 'queued' })
  status!: DocumentStatus;

  @ApiProperty({ example: '/api/documents/665f1a2b3c4d5e6f7890abcd/progress' })
  progressStreamUrl!: string;
}

export class QueueCountsResponseDto {
  @ApiProperty({ example: 0 })
  waiting!: number;

  @ApiProperty({ example: 1 })
  active!: number;

  @ApiProperty({ example: 12 })
  completed!: number;

  @ApiProperty({ example: 0 })
  failed!: number;

  @ApiProperty({ example: 2 })
  delayed!: number;
}

export class QueueStatsResponseDto {
  @ApiProperty({ example: 'document-ingestion' })
  queue!: string;

  @ApiProperty({ type: QueueCountsResponseDto })
  counts!: QueueCountsResponseDto;
}

export class DocumentRecordResponseDto {
  @ApiProperty({ type: String, example: '665f1a2b3c4d5e6f7890abcd' })
  _id!: string;

  @ApiProperty({ example: 'tenant-123' })
  tenantId!: string;

  @ApiProperty({ example: 'report.pdf' })
  filename!: string;

  @ApiProperty({ example: 'application/pdf' })
  mimeType!: string;

  @ApiProperty({ example: 204800 })
  sizeBytes!: number;

  @ApiProperty({ enum: ['queued', 'processing', 'completed', 'failed'], example: 'processing' })
  status!: DocumentStatus;

  @ApiProperty({ example: 50 })
  progress!: number;

  @ApiProperty({ example: 8 })
  chunkCount!: number;

  @ApiProperty({ type: String, nullable: true, example: '42' })
  jobId!: string | null;

  @ApiProperty({ type: String, nullable: true, example: null })
  errorMessage!: string | null;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt!: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  updatedAt!: Date;

  @ApiProperty({ example: 0 })
  __v!: number;
}

export class RetryDocumentResponseDto {
  @ApiProperty({ example: true })
  retried!: boolean;

  @ApiProperty({ example: '665f1a2b3c4d5e6f7890abcd' })
  documentId!: string;

  @ApiProperty({ example: '42' })
  jobId!: string;
}

export class DocumentProgressEventDto {
  @ApiProperty({ example: '665f1a2b3c4d5e6f7890abcd' })
  documentId!: string;

  @ApiProperty({ example: 'tenant-123' })
  tenantId!: string;

  @ApiProperty({ enum: ['queued', 'processing', 'completed', 'failed'], example: 'processing' })
  status!: DocumentStatus;

  @ApiProperty({ example: 50 })
  progress!: number;

  @ApiPropertyOptional({ example: 8 })
  chunkCount?: number;

  @ApiPropertyOptional({ type: String, nullable: true, example: null })
  errorMessage?: string | null;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  timestamp?: string;
}
