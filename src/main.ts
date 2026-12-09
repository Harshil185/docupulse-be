import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import * as express from 'express';
import * as path from 'path';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.use(helmet({ contentSecurityPolicy: false }));
  app.enableCors();

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const config = new DocumentBuilder()
    .setTitle('DocuPulse API')
    .setDescription(
      'Async document ingestion pipeline with BullMQ workers, Server-Sent Events (SSE) progress streaming, and tenant-isolated MongoDB full-text search.',
    )
    .setVersion('1.0.0')
    .addApiKey({ type: 'apiKey', name: 'x-tenant-id', in: 'header' }, 'tenant-id')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  app.use('/assets', express.static(path.join(process.cwd(), 'public')));

  SwaggerModule.setup('docs', app, document, {
    customSiteTitle: 'DocuPulse API Docs',
    customfavIcon: '/assets/logo-icon.png',
  });

  const port = Number(process.env.PORT) || 4004;
  await app.listen(port, '0.0.0.0');
  console.log(`DocuPulse API running on http://localhost:${port}/docs`);
}

bootstrap();