import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { RedisService } from '@nestjs-labs/nestjs-ioredis';

const TRIES = 5;
const WAIT_SECONDS = 15 * 60;

/**
 * Stops guesses of the password by someone who has an open session, in every
 * action that asks for the password again. The count is of the session: a
 * stolen one cannot lock the owner, who signs in again and gets a new count.
 */
@Injectable()
export class PasswordLockService {
  constructor(private readonly redis: RedisService) {}

  /** Counts before it compares, so that tries at the same time count too. */
  async check(
    sessionId: string,
    isRight: () => Promise<boolean>,
  ): Promise<boolean> {
    const redis = this.redis.getOrThrow();
    const counter = `dogy:password-tries:${sessionId}`;
    // The wait starts at the first try: later ones do not make it longer.
    const [, [, tries]] = await redis
      .multi()
      .set(counter, 0, 'EX', WAIT_SECONDS, 'NX')
      .incr(counter)
      .exec();
    if (Number(tries) > TRIES) {
      throw new HttpException(
        'Muitas senhas erradas. Espere 15 minutos, ou saia e entre de novo.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (!(await isRight())) return false;
    await redis.del(counter);
    return true;
  }
}
