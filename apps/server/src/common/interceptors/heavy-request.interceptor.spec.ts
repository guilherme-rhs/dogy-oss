import { Controller, Post, Res, UseInterceptors } from '@nestjs/common';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { HeavyPage } from './heavy-request.interceptor';

let running = 0;
let most = 0;
async function load() {
  most = Math.max(most, ++running);
  await new Promise((resolve) => setTimeout(resolve, 5));
  running--;
  return { ok: true };
}

@Controller()
class PagesController {
  @UseInterceptors(HeavyPage)
  @Post('read')
  read() {
    return load();
  }

  @UseInterceptors(HeavyPage)
  @Post('send')
  async send(@Res() reply: any) {
    reply.send(await load());
  }

  @UseInterceptors(HeavyPage)
  @Post('fail')
  async fail() {
    await load();
    throw new Error('no');
  }
}

it('loads few pages at a time in a burst, and refuses nobody', async () => {
  const module = await Test.createTestingModule({
    controllers: [PagesController],
  }).compile();
  module.useLogger(false);
  const app = module.createNestApplication<NestFastifyApplication>(
    new FastifyAdapter(),
  );
  await app.listen(0, '127.0.0.1');
  const url = await app.getUrl();
  const answers = await Promise.all(
    Array.from({ length: 120 }, (_, i) =>
      fetch(`${url}/${['read', 'send', 'fail'][i % 3]}`, { method: 'POST' }),
    ),
  );
  await app.close();
  expect(answers.map(({ status }) => status)).toEqual(
    Array.from({ length: 120 }, (_, i) => [201, 201, 500][i % 3]),
  );
  // The same person in all the requests.
  expect(most).toBe(2);
}, 30_000);
