import { ForbiddenException } from '@nestjs/common';
import { SignupService } from './signup.service';

it('locks the setup, and refuses a second first owner', async () => {
  const steps: string[] = [];
  const count = {
    select: () => count,
    executeTakeFirst: async () => {
      steps.push('count');
      return { count: '1' };
    },
  };
  const executor = {
    transformQuery: (node: any) => node,
    compileQuery: (node: any) => ({ sql: node.sqlFragments.join('?') }),
    executeQuery: async (query: { sql: string }) => {
      steps.push(query.sql);
      return { rows: [] };
    },
  };
  const trx = { getExecutor: () => executor, selectFrom: () => count };
  const insertUser = jest.fn();
  const service = Object.assign(Object.create(SignupService.prototype), {
    userRepo: { insertUser },
  }) as SignupService;

  await expect(
    service.initialSetup({} as any, trx as any),
  ).rejects.toBeInstanceOf(ForbiddenException);
  expect(steps).toEqual(['select pg_advisory_xact_lock(?)', 'count']);
  expect(insertUser).not.toHaveBeenCalled();
});
