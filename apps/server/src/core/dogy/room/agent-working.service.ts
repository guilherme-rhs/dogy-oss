import { Injectable, Logger } from '@nestjs/common';
import { RedisService } from '@nestjs-labs/nestjs-ioredis';

/** Without a renewal, the sign goes away by itself after this time. */
export const WORKING_MS = 2 * 60 * 1000;
export const MAX_WORKING_TEXT = 80;

export interface Working {
  text: string;
  /** Time left, and not a date: the clock of the screen can be another. */
  leftMs: number;
}

const keyOf = (spaceId: string, agentId: string) =>
  `dogy:room-working:${spaceId}:${agentId}`;

/** One short line: the text goes to the screen of everyone in the room. */
export const cleanText = (text: string) =>
  text
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_WORKING_TEXT);

/**
 * Which agents are at work in a room. It is only a sign on the screen: it
 * lives in Redis with an end, and a failure here stops nothing else.
 */
@Injectable()
export class AgentWorkingService {
  private readonly logger = new Logger(AgentWorkingService.name);

  constructor(private readonly redis: RedisService) {}

  /** Turns the sign on, or renews it. Without a text, it keeps the last one. */
  async start(spaceId: string, agentId: string, text?: string) {
    const key = keyOf(spaceId, agentId);
    await this.quietly(async (redis) => {
      if (text === undefined) {
        await redis.set(key, '', 'PX', WORKING_MS, 'NX');
        await redis.pexpire(key, WORKING_MS);
      } else {
        await redis.set(key, cleanText(text), 'PX', WORKING_MS);
      }
    });
  }

  async stop(spaceId: string, agentId: string) {
    await this.quietly((redis) => redis.del(keyOf(spaceId, agentId)));
  }

  async list(spaceId: string, agentIds: string[]) {
    const working = new Map<string, Working>();
    if (agentIds.length === 0) return working;
    await this.quietly(async (redis) => {
      const pipeline = redis.pipeline();
      for (const id of agentIds) {
        pipeline.get(keyOf(spaceId, id)).pttl(keyOf(spaceId, id));
      }
      const answers = await pipeline.exec();
      agentIds.forEach((id, index) => {
        const text = answers[index * 2][1] as string | null;
        const leftMs = Number(answers[index * 2 + 1][1]);
        if (text !== null && leftMs > 0) working.set(id, { text, leftMs });
      });
    });
    return working;
  }

  private async quietly(
    run: (redis: ReturnType<RedisService['getOrThrow']>) => Promise<unknown>,
  ) {
    try {
      await run(this.redis.getOrThrow());
    } catch (err) {
      this.logger.warn(`Could not use the sign of a working agent: ${err}`);
    }
  }
}
