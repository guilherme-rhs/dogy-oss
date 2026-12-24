import { type Kysely, sql } from 'kysely';

// What a task was before an agent changed it. A text written by somebody else
// can mislead an agent, and a task has no history of its own.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table dogy_item_changes (
      id uuid primary key default gen_uuid_v7(),
      workspace_id uuid not null references workspaces(id) on delete cascade,
      item_id uuid not null references dogy_work_items(id) on delete cascade,
      agent_id uuid references dogy_agents(id) on delete set null,
      author text not null,
      before jsonb not null,
      after jsonb not null,
      created_at timestamptz not null default now(),
      undone_at timestamptz
    )
  `.execute(db);
  await sql`
    create index idx_dogy_item_changes_item on dogy_item_changes (item_id, id)
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table dogy_item_changes`.execute(db);
}
