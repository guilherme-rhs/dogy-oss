import { randomUUID } from 'node:crypto';
import { Kysely, sql } from 'kysely';
import { PostgresJSDialect } from 'kysely-postgres-js';
import * as postgres from 'postgres';
import {
  down,
  up,
} from '../../database/migrations/20261224T200000-dogy-start-from-planned';

const databaseUrl = process.env.DOGY_TEST_DATABASE_URL;

// The start that each old item has after the update, from planned, due and start.
const CASES = [
  ['only planned', 'a_fazer', '2026-12-30', null, null, '2026-12-30'],
  ['planned today', 'a_fazer', '2026-12-24', '2027-01-10', null, '2026-12-24'],
  ['planned day gone', 'a_fazer', '2026-12-10', null, null, '2026-12-10'],
  ['in progress', 'fazendo', '2026-12-22', '2026-12-31', null, '2026-12-22'],
  [
    'after the due date',
    'a_fazer',
    '2027-01-20',
    '2027-01-05',
    null,
    '2027-01-05',
  ],
  [
    'has a start',
    'a_fazer',
    '2026-12-30',
    '2027-01-05',
    '2026-12-26',
    '2026-12-26',
  ],
  ['no dates', 'a_fazer', null, null, null, null],
  ['only due', 'a_fazer', null, '2027-01-05', null, null],
] as const;

(databaseUrl ? describe : describe.skip)(
  'the planned start from the old planned date, in PostgreSQL',
  () => {
    it('fills only the empty ones and deletes nothing', async () => {
      const db = new Kysely<unknown>({
        dialect: new PostgresJSDialect({
          postgres: postgres(databaseUrl, { max: 1 }),
        }),
      });
      const tx = await db.startTransaction().execute();
      try {
        const schema = sql.id('dogy_test_' + randomUUID());
        await sql`create schema ${schema}`.execute(tx);
        await sql`set local search_path to ${schema}`.execute(tx);
        await sql`
          create table dogy_work_items (
            title text, status text, planned_date date, due_date date,
            start_date date check (start_date <= due_date)
          )`.execute(tx);
        for (const [title, status, planned, due, start] of CASES) {
          await sql`insert into dogy_work_items values
            (${title}, ${status}, ${planned}, ${due}, ${start})`.execute(tx);
        }
        const read = async () =>
          (
            await sql<Record<string, string>>`
              select title, status, planned_date::text planned,
                due_date::text due, start_date::text start
              from dogy_work_items`.execute(tx)
          ).rows.sort((a, b) => a.title.localeCompare(b.title));
        const expected = CASES.map(
          ([title, status, planned, due, , start]) => ({
            title,
            status,
            planned,
            due,
            start,
          }),
        ).sort((a, b) => a.title.localeCompare(b.title));

        await up(tx);
        expect(await read()).toEqual(expected);
        // Again, and back: the same dates.
        await up(tx);
        await down();
        expect(await read()).toEqual(expected);
      } finally {
        await tx.rollback().execute();
        await db.destroy();
      }
    });
  },
);
