import { type Kysely, sql } from 'kysely';

// Agents that Dogy runs by itself: where each one runs, the Claude account of
// its owner, and one row for each time that somebody called it. The rows are
// also the queue, and the unique index keeps one session per agent at a time.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table dogy_agents
      add column runs_in text not null default 'externo'
        check (runs_in in ('interno', 'externo'))
  `.execute(db);
  await sql`
    create table dogy_engine_settings (
      user_id uuid primary key references users(id) on delete cascade,
      workspace_id uuid not null references workspaces(id) on delete cascade,
      enabled boolean not null default true,
      login text not null default 'pc'
        check (login in ('pc', 'dogy', 'nenhum')),

      api_key text,
      api_key_saved_at timestamptz,
      limited_until timestamptz,
      updated_at timestamptz not null default now()
    )
  `.execute(db);
  await sql`
    create table dogy_agent_runs (
      id uuid primary key default gen_uuid_v7(),
      agent_id uuid not null references dogy_agents(id) on delete cascade,
      space_id uuid not null references spaces(id) on delete cascade,
      message_id uuid not null references dogy_room_messages(id) on delete cascade,
      state text not null default 'fila'
        check (state in ('fila', 'rodando', 'espera', 'feito', 'erro', 'cancelado')),
      error text check (error in
        ('limite', 'conta', 'tempo', 'voltas', 'interrompido', 'falha')),
      tries smallint not null default 0,
      run_after timestamptz,
      started_at timestamptz,
      beat_at timestamptz,
      finished_at timestamptz,
      turns integer,
      created_at timestamptz not null default now(),
      unique (message_id, agent_id)
    )
  `.execute(db);
  await sql`
    create unique index idx_dogy_agent_runs_one_at_a_time
      on dogy_agent_runs (agent_id) where state = 'rodando'
  `.execute(db);
  await sql`
    create index idx_dogy_agent_runs_open
      on dogy_agent_runs (id) where state in ('fila', 'rodando', 'espera')
  `.execute(db);
  await sql`
    create index idx_dogy_agent_runs_agent on dogy_agent_runs (agent_id, id)
  `.execute(db);
  // An agent that runs here has no token, and its activity is kept the same way.
  await sql`
    alter table dogy_access_token_uses
      alter column token_id drop not null,
      add column agent_id uuid references dogy_agents(id) on delete cascade,
      add constraint dogy_access_token_uses_who_check
        check ((token_id is null) <> (agent_id is null))
  `.execute(db);
  await sql`
    create index idx_dogy_access_token_uses_agent
      on dogy_access_token_uses (agent_id, id) where agent_id is not null
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`delete from dogy_access_token_uses where token_id is null`.execute(
    db,
  );
  await sql`drop index idx_dogy_access_token_uses_agent`.execute(db);
  await sql`
    alter table dogy_access_token_uses
      drop constraint dogy_access_token_uses_who_check,
      drop column agent_id,
      alter column token_id set not null
  `.execute(db);
  await sql`drop table dogy_agent_runs`.execute(db);
  await sql`drop table dogy_engine_settings`.execute(db);
  await sql`alter table dogy_agents drop column runs_in`.execute(db);
}
