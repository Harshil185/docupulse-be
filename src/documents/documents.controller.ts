import {
  BadRequestException,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiHeader,
  ApiOperation,
  ApiQuery,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { DocumentsService } from './documents.service.js';

@ApiTags('Documents & BullMQ Pipeline')
@ApiSecurity('tenant-id')
@Controller('api/documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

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
  getQueueStats() {
    return this.documentsService.getQueueStats();
  }

  @Get()
  @ApiOperation({ summary: 'List all documents for the current tenant' })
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
  getDocument(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    return this.documentsService.getDocument(this.requireTenant(tenantId), id);
  }

  @Post(':id/retry')
  @ApiOperation({ summary: 'Retry a failed BullMQ document ingestion job' })
  retryDocument(
    @Headers('x-tenant-id') tenantId: string,
    @Param('id') id: string,
  ) {
    return this.documentsService.retryFailedJob(
      this.requireTenant(tenantId),
      id,
    );
  }
}
