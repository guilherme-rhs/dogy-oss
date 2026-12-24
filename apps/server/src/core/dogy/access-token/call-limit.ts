import { RedisService } from '@nestjs-labs/nestjs-ioredis';

export const BAD_TOKENS_PER_MINUTE = 20;

/** Counts one call and tells if the key passed its limit in this window. */
export async function isOverLimit(
  redis: RedisService,
  kind: string,
  key: string,
  max: number,
  seconds = 60,
): Promise<boolean> {
  const window = Math.floor(Date.now() / (seconds * 1_000));
  const counter = `dogy:mcp:${kind}:${key}:${window}`;
  const [[, count]] = await redis
    .getOrThrow()
    .multi()
    .incr(counter)
    .expire(counter, seconds * 2)
    .exec();
  return Number(count) > max;
}
