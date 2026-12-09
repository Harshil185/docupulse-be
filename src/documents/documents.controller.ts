import {
  BadRequestException,
  Controller,
  Get,
  Headers,
  MessageEvent,
  NotFoundException,
  Param,
  Post,
  Query,
  Sse,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiCreatedResponse,
  ApiConsumes,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiProduces,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { DocumentsService } from './documents.service.js';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Observable, fromEvent, map, merge, of, takeWhile } from 'rxjs';
import {
  DocumentProgressEventDto,
  DocumentRecordResponseDto,
  QueueStatsResponseDto,
  RetryDocumentResponseDto,
  UploadDocumentResponseDto,
} from './dto/document-responses.dto.js';

@ApiTags('Documents & BullMQ Pipeline')
@ApiSecurity('tenant-id')
@Controller('api/documents')
export class DocumentsController {
  constructor(
    private readonly documentsService: DocumentsService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  private requireTenant(tenantId?: string): string {
    if (!tenantId || !tenantId.trim()) {
      throw new BadRequestException('Missing x-tenant-id header');
    }
    return tenantId.trim();
  }

  @Post('upload')
  @ApiOperation({
    summary: 'Upload a .pdf, .md, or .txt file for async BullMQ chunking',
  })
  @ApiCreatedResponse({ type: UploadDocumentResponseDto })
  @ApiHeader({
    name: 'x-tenant-id',
    required: false,
    description: 'Or set via Authorize button',
  })
  @ApiQuery({
    name: 'priority',
    required: false,
    type: Number,
    example: 1,
    description: '1 (highest) to 10 (lowest)',
  })
  @ApiQuery({
    name: 'simulateFail',
    required: false,
    type: Boolean,
    example: false,
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
    }),
  )
  uploadDocument(
    @Headers('x-tenant-id') tenantId: string | undefined,
    @UploadedFile()
    file: Parameters<DocumentsService['enqueueUpload']>[0]['file'],
    @Query('priority') priority?: string,
    @Query('simulateFail') simulateFail?: string,
  ) {
    const tenant = this.requireTenant(tenantId);
    if (!file) throw new BadRequestException('file is required');

    return this.documentsService.enqueueUpload({
      tenantId: tenant,
      file,
      priority: priority ? Number(priority) : 5,
      simulateFail: simulateFail === 'true',
    });
  }

  @Get('queue/stats')
  @ApiOperation({
    summary:
      'Inspect live BullMQ job counts (waiting, active, completed, failed)',
  })
  @ApiOkResponse({ type: QueueStatsResponseDto })
  getQueueStats() {
    return this.documentsService.getQueueStats();
  }

  @Get()
  @ApiOperation({ summary: 'List all documents for the current tenant' })
  @ApiOkResponse({ type: DocumentRecordResponseDto, isArray: true })
  @ApiQuery({
    name: 'status',
    required: false,
    enum: ['queued', 'processing', 'completed', 'failed'],
  })
  listDocuments(
    @Headers('x-tenant-id') tenantId: string,
    @Query('status') status?: string,
  ) {
    return this.documentsService.listDocuments(
      this.requireTenant(tenantId),
      status,
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get document metadata and ingestion status' })
  @ApiOkResponse({ type: DocumentRecordResponseDto })
  getDocument(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    return this.documentsService.getDocument(this.requireTenant(tenantId), id);
  }

  @Post(':id/retry')
  @ApiOperation({ summary: 'Retry a failed BullMQ document ingestion job' })
  @ApiOkResponse({ type: RetryDocumentResponseDto })
  retryDocument(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    return this.documentsService.retryFailedJob(
      this.requireTenant(tenantId),
      id,
    );
  }

  @Sse(':id/progress')
  @ApiOperation({
    summary:
      'Stream real-time BullMQ ingestion progress via Server-Sent Events (SSE)',
  })
  @ApiProduces('text/event-stream')
  @ApiOkResponse({
    description: 'SSE stream of document ingestion progress events',
    type: DocumentProgressEventDto,
  })
  @ApiHeader({ name: 'x-tenant-id', required: false })
  @ApiQuery({
    name: 'tenantId',
    required: false,
    description: 'Optional query param for browser EventSource',
  })
  async streamProgress(
    @Param('id') id: string,
    @Headers('x-tenant-id') headerTenant?: string,
    @Query('tenantId') queryTenant?: string,
  ): Promise<Observable<MessageEvent>> {
    const tenant = this.requireTenant(headerTenant || queryTenant);
    const doc = await this.documentsService.getDocument(tenant, id);

    const initialEvent: MessageEvent = {
      data: {
        documentId: String(doc._id),
        tenantId: doc.tenantId,
        status: doc.status,
        progress: doc.progress,
        chunkCount: doc.chunkCount,
        errorMessage: doc.errorMessage,
      },
    };

    // If already finished, emit final state and close stream cleanly
    if (doc.status === 'completed' || doc.status === 'failed') {
      return of(initialEvent);
    }

    const live$ = fromEvent<Record<string, unknown>>(
      this.eventEmitter,
      `doc.progress.${id}`,
    ).pipe(map((payload): MessageEvent => ({ data: payload })));

    return merge(of(initialEvent), live$).pipe(
      takeWhile((evt) => {
        const data = evt.data as { status?: string };
        return data.status !== 'completed' && data.status !== 'failed';
      }, true), // inclusive=true emits the final completed/failed event before closing
    );
  }
}
