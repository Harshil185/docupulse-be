import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { Connection } from 'mongoose';
import { Redis } from 'ioredis';
import { ConfigService } from '@nestjs/config';

@ApiTags('System')
@Controller()
export class AppController {
  private readonly redisPingClient: Redis;

  constructor(
    @InjectConnection() private readonly mongoConnection: Connection,
    config: ConfigService,
  ) {
    this.redisPingClient = new Redis(config.getOrThrow<string>('REDIS_URL'), {
      maxRetriesPerRequest: 2,
    });
  }

  @Get()
  root(@Res() res: Response) {
    return res.redirect('/docs');
  }

  @Get('health')
  @ApiOperation({ summary: 'Check API uptime, MongoDB Atlas, and Upstash Redis connectivity' })
  async health(@Res() res: Response) {
    const mongoOk = this.mongoConnection.readyState === 1;
    let redisOk = false;

    try {
      redisOk = (await this.redisPingClient.ping()) === 'PONG';
    } catch {
      redisOk = false;
    }

    const healthy = mongoOk && redisOk;
    return res.status(healthy ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE).json({
      status: healthy ? 'ok' : 'degraded',
      mongodb: mongoOk ? 'connected' : 'disconnected',
      redis: redisOk ? 'connected' : 'disconnected',
      uptime: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  }
}