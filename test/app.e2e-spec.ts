import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { SearchController } from '../src/search/search.controller.js';
import { SearchService } from '../src/search/search.service.js';

describe('DocuPulse Search API (E2E)', () => {
  let app: INestApplication;

  const mockSearchService = {
    searchChunks: vi.fn((tenantId: string, query: string) => ({
      tenantId,
      query,
      totalMatches: tenantId === 'tenant_alpha' ? 1 : 0,
      results:
        tenantId === 'tenant_alpha'
          ? [
              {
                documentId: 'doc_1',
                filename: 'architecture.md',
                chunkIndex: 0,
                relevanceScore: 1.25,
                tokenEstimate: 42,
                snippet: '...Redis Lua sliding-window rate limiter...',
              },
            ]
          : [],
    })),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [SearchController],
      providers: [{ provide: SearchService, useValue: mockSearchService }],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/search rejects missing x-tenant-id with 400', () => {
    return request(app.getHttpServer()).get('/api/search?q=redis').expect(400);
  });

  it('GET /api/search rejects empty query parameter "q" with 400', () => {
    return request(app.getHttpServer())
      .get('/api/search?q=')
      .set('x-tenant-id', 'tenant_alpha')
      .expect(400);
  });

  it('GET /api/search returns tenant-scoped matches for valid header and query', () => {
    return request(app.getHttpServer())
      .get('/api/search?q=redis')
      .set('x-tenant-id', 'tenant_alpha')
      .expect(200)
      .expect((res) => {
        expect(res.body.tenantId).toBe('tenant_alpha');
        expect(res.body.totalMatches).toBe(1);
        expect(res.body.results[0].filename).toBe('architecture.md');
      });
  });

  it('GET /api/search isolates results for another tenant', () => {
    return request(app.getHttpServer())
      .get('/api/search?q=redis')
      .set('x-tenant-id', 'tenant_beta')
      .expect(200)
      .expect((res) => {
        expect(res.body.totalMatches).toBe(0);
        expect(res.body.results).toEqual([]);
      });
  });
});