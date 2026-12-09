import { ApiProperty } from '@nestjs/swagger';

export class SearchResultResponseDto {
  @ApiProperty({ example: '665f1a2b3c4d5e6f7890abcd' })
  documentId!: string;

  @ApiProperty({ example: 'report.pdf' })
  filename!: string;

  @ApiProperty({ example: 3 })
  chunkIndex!: number;

  @ApiProperty({ example: 0.923 })
  relevanceScore!: number;

  @ApiProperty({ example: 128 })
  tokenEstimate!: number;

  @ApiProperty({ example: '...redis sliding window implementation...' })
  snippet!: string;
}

export class SearchResponseDto {
  @ApiProperty({ example: 'tenant-123' })
  tenantId!: string;

  @ApiProperty({ example: 'redis sliding window' })
  query!: string;

  @ApiProperty({ example: 4 })
  totalMatches!: number;

  @ApiProperty({ type: [SearchResultResponseDto] })
  results!: SearchResultResponseDto[];
}
