import { BadRequestException, Controller, Get, Headers, Query } from '@nestjs/common';
import {
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { SearchService } from './search.service.js';
import { SearchResponseDto } from './dto/search-response.dto.js';

@ApiTags('Tenant-Isolated Search')
@ApiSecurity('tenant-id')
@Controller('api/search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  @ApiOperation({ summary: 'Full-text search across processed document chunks for the current tenant' })
  @ApiOkResponse({ type: SearchResponseDto })
  @ApiHeader({ name: 'x-tenant-id', required: false, description: 'Or set via Authorize button' })
  @ApiQuery({ name: 'q', required: true, example: 'redis sliding window' })
  @ApiQuery({ name: 'limit', required: false, type: Number, example: 10 })
  search(
    @Headers('x-tenant-id') tenantId: string | undefined,
    @Query('q') q?: string,
    @Query('limit') limit?: string,
  ) {
    if (!tenantId || !tenantId.trim()) {
      throw new BadRequestException('Missing x-tenant-id header');
    }
    if (!q || !q.trim()) {
      throw new BadRequestException('Query parameter "q" is required');
    }

    return this.searchService.searchChunks(
      tenantId.trim(),
      q.trim(),
      limit ? Number(limit) : 10,
    );
  }
}