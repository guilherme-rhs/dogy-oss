import { type Kysely, sql } from 'kysely';

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table dogy_work_items add column completed_at timestamptz`.execute(db);
  await sql`
    create function dogy_set_completion_time() returns trigger language plpgsql as $$
    begin
      if new.status <> 'feito' then
        new.completed_at := null;
      elsif tg_op = 'INSERT' then
        new.completed_at := now();
      elsif old.status is distinct from new.status then
        new.completed_at := now();
      end if;
      return new;
    end;
    $$
  `.execute(db);
  await sql`
    create trigger dogy_work_item_completion_time
      before insert or update of status on dogy_work_items
      for each row execute function dogy_set_completion_time()
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop trigger dogy_work_item_completion_time on dogy_work_items`.execute(db);
  await sql`drop function dogy_set_completion_time()`.execute(db);
  await sql`alter table dogy_work_items drop column completed_at`.execute(db);
}
