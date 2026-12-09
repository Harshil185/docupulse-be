import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { BullModule } from '@nestjs/bullmq';
import { DocumentsController } from './documents.controller.js';
import { DocumentsProcessor } from './documents.processor.js';
import { DocumentsService } from './documents.service.js';
import { DocumentChunk, DocumentChunkSchema } from './schemas/document-chunk.schema.js';
import { DocumentRecord, DocumentRecordSchema } from './schemas/document-record.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: DocumentRecord.name, schema: DocumentRecordSchema },
      { name: DocumentChunk.name, schema: DocumentChunkSchema },
    ]),
    BullModule.registerQueue({ name: 'document-ingestion' }),
  ],
  controllers: [DocumentsController],
  providers: [DocumentsService, DocumentsProcessor],
  exports: [MongooseModule],
})
export class DocumentsModule {}