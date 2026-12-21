import { type Kysely, sql } from 'kysely';

// Dogy Gestão: "Fazendo" and "Em andamento" are one column, "Em andamento",
// stored as 'fazendo'. Cards in 'em_andamento' move there; none is lost.

export async function up(db: Kysely<any>): Promise<void> {
  await sql`update dogy_work_items set status = 'fazendo' where status = 'em_andamento'`.execute(
    db,
  );
  await sql`alter table dogy_work_items drop constraint if exists dogy_work_items_status_check`.execute(
    db,
  );
  await sql`alter table dogy_work_items add constraint dogy_work_items_status_check check (status in ('a_fazer','fazendo','revisao','feito'))`.execute(
    db,
  );
}

// Back to the check of 20261221T160000. The cards stay in 'fazendo': which ones
// were 'em_andamento' is not kept, and both mean the same.
export async function down(db: Kysely<any>): Promise<void> {
  await sql`alter table dogy_work_items drop constraint if exists dogy_work_items_status_check`.execute(
    db,
  );
  await sql`alter table dogy_work_items add constraint dogy_work_items_status_check check (status in ('a_fazer','fazendo','em_andamento','revisao','feito'))`.execute(
    db,
  );
}
