import { type Kysely, sql } from 'kysely';

// "Data planejada" is gone from the screens. Its day becomes the planned start
// of items that have none, never after the due date. The old value stays.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    update dogy_work_items
      set start_date = least(planned_date, due_date)
      where start_date is null and planned_date is not null
  `.execute(db);
}

// A copied start looks like one that a person wrote, so it stays.
export async function down(): Promise<void> {}
