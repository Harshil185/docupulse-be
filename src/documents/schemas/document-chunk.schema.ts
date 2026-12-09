import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type DocumentChunkDocument = HydratedDocument<DocumentChunk>;

@Schema({ timestamps: true })
export class DocumentChunk {
  @Prop({ required: true, index: true })
  tenantId!: string;

  @Prop({ type: Types.ObjectId, ref: 'DocumentRecord', required: true, index: true })
  documentId!: Types.ObjectId;

  @Prop({ required: true })
  filename!: string;

  @Prop({ required: true })
  chunkIndex!: number;

  @Prop({ required: true })
  content!: string;

  @Prop({ required: true })
  tokenEstimate!: number;
}

export const DocumentChunkSchema = SchemaFactory.createForClass(DocumentChunk);

// Full-text search index across chunk content and filename
DocumentChunkSchema.index({ content: 'text', filename: 'text' });
DocumentChunkSchema.index({ tenantId: 1, documentId: 1, chunkIndex: 1 });