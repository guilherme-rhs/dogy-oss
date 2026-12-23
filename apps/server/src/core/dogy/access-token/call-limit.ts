import { RedisService } from '@nestjs-labs/nestjs-ioredis';

export const BAD_TOKENS_PER_MINUTE = 20;

/** Counts one call and tells if the key passed its limit in this minute. */
export async function isOverLimit(
  redis: RedisService,
  kind: string,
  key: string,
  max: number,
): Promise<boolean> {
  const minute = Math.floor(Date.now() / 60_000);
  const counter = `dogy:mcp:${kind}:${key}:${minute}`;
  const [[, count]] = await redis
    .getOrThrow()
    .multi()
    .incr(counter)
    .expire(counter, 120)
    .exec();
  return Number(count) > max;
}
