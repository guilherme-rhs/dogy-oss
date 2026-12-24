import { type Kysely, sql } from 'kysely';

// The day the work is planned to start. Items that exist stay without one.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table dogy_work_items
      add column start_date date,
      add constraint dogy_work_items_start_check check (start_date <= due_date)
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table dogy_work_items
      drop constraint dogy_work_items_start_check,
      drop column start_date
  `.execute(db);
}
