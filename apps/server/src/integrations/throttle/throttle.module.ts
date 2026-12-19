import { Logger, Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { EnvironmentService } from '../environment/environment.service';
import { EnvironmentModule } from '../environment/environment.module';
import {
  createRetryStrategy,
  parseRedisUrl,
  REDIS_KEEPALIVE_MS,
} from '../../common/helpers';
import {
  AUTH_THROTTLER,
  UNFURL_THROTTLER,
  UNSPLASH_THROTTLER,
  LINK_PREVIEW_THROTTLER,
} from './throttler-names';
import Redis from 'ioredis';

@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      imports: [EnvironmentModule],
      useFactory: (environmentService: EnvironmentService) => {
        const redisConfig = parseRedisUrl(environmentService.getRedisUrl());
        const redis = new Redis({
          host: redisConfig.host,
          port: redisConfig.port,
          username: redisConfig.username,
          password: redisConfig.password,
          db: redisConfig.db,
          family: redisConfig.family,
          tls: redisConfig.tls,
          retryStrategy: createRetryStrategy(),
          keepAlive: REDIS_KEEPALIVE_MS,
          keyPrefix: 'throttle:',
        });
        const logger = new Logger(ThrottleModule.name);
        redis.on('error', (err) =>
          logger.error({ err }, 'Throttler Redis connection failed'),
        );

        return {
          throttlers: [
            { name: AUTH_THROTTLER, ttl: 60_000, limit: 10 },
            { name: UNFURL_THROTTLER, ttl: 60_000, limit: 120 },
            { name: UNSPLASH_THROTTLER, ttl: 60_000, limit: 30 },
            { name: LINK_PREVIEW_THROTTLER, ttl: 60_000, limit: 30 },
          ],
          errorMessage: 'Too many requests',
          storage: new ThrottlerStorageRedisService(redis),
        };
      },
      inject: [EnvironmentService],
    }),
  ],
})
export class ThrottleModule {}
