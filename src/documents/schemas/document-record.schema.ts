import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type DocumentStatus = 'queued' | 'processing' | 'completed' | 'failed';
export type DocumentRecordDocument = HydratedDocument<DocumentRecord>;

@Schema({ timestamps: true })
export class DocumentRecord {
  @Prop({ required: true, index: true })
  tenantId!: string;

  @Prop({ required: true })
  filename!: string;

  @Prop({ required: true })
  mimeType!: string;

  @Prop({ required: true })
  sizeBytes!: number;

  @Prop({ default: 'queued', enum: ['queued', 'processing', 'completed', 'failed'] })
  status!: DocumentStatus;

  @Prop({ default: 0, min: 0, max: 100 })
  progress!: number;

  @Prop({ default: 0 })
  chunkCount!: number;

  @Prop({ type: String, default: null })
  jobId!: string | null;

  @Prop({ type: String, default: null })
  errorMessage!: string | null;
}

export const DocumentRecordSchema = SchemaFactory.createForClass(DocumentRecord);
DocumentRecordSchema.index({ tenantId: 1, createdAt: -1 });