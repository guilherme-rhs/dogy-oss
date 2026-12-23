import { type Kysely, sql } from 'kysely';

/**
 * Agents of people, the room of a space and the decisions that agents ask
 * for. It only adds: what exists keeps working as it was.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table dogy_agents (
      id uuid primary key default gen_uuid_v7(),
      workspace_id uuid not null references workspaces (id) on delete cascade,
      owner_id uuid not null references users (id) on delete cascade,
      name text not null,
      program text not null default 'outro',
      can_create boolean not null default false,
      can_edit boolean not null default false,
      -- Null means every space of the owner, also the ones created later.
      space_ids uuid[],
      -- Of the key that only tells if there is something new for the agent.
      wake_hash text unique,
      last_seen_at timestamptz,
      disabled_at timestamptz,
      disabled_by_id uuid references users (id) on delete set null,
      -- The room keeps the name of an agent that was removed.
      deleted_at timestamptz,
      created_at timestamptz not null default now()
    )
  `.execute(db);
  // In the room, "@name" must mean one agent.
  await sql`create unique index idx_dogy_agents_name on dogy_agents (workspace_id, lower(name)) where deleted_at is null`.execute(
    db,
  );
  await sql`create index idx_dogy_agents_owner on dogy_agents (owner_id)`.execute(
    db,
  );

  // A sign-in through the browser is one row: a refresh changes its hashes.
  await sql`
    alter table dogy_access_tokens
      add column agent_id uuid references dogy_agents (id) on delete cascade,
      add column refresh_hash text unique,
      add column previous_refresh_hash text,
      add column refreshed_at timestamptz,
      add column refresh_expires_at timestamptz,
      add column client_id_hash text
  `.execute(db);
  await sql`create index idx_dogy_access_tokens_agent on dogy_access_tokens (agent_id)`.execute(
    db,
  );
  await sql`create index idx_dogy_access_tokens_previous on dogy_access_tokens (previous_refresh_hash) where previous_refresh_hash is not null`.execute(
    db,
  );

  await sql`
    create table dogy_rooms (
      space_id uuid primary key references spaces (id) on delete cascade,
      workspace_id uuid not null references workspaces (id) on delete cascade,
      enabled boolean not null default false,
      updated_by_id uuid references users (id) on delete set null,
      updated_at timestamptz not null default now()
    )
  `.execute(db);

  await sql`
    create table dogy_decisions (
      id uuid primary key default gen_uuid_v7(),
      workspace_id uuid not null references workspaces (id) on delete cascade,
      space_id uuid not null references spaces (id) on delete cascade,
      agent_id uuid not null references dogy_agents (id) on delete cascade,
      owner_id uuid not null references users (id) on delete cascade,
      action text not null check (action in ('apagar', 'publicar', 'outra')),
      title text not null,
      reason text,
      -- What runs on approval, and how each item was when it was asked.
      payload jsonb not null,
      status text not null default 'pendente' check (
        status in ('pendente', 'executando', 'aprovada', 'recusada', 'mudanca', 'cancelada', 'falhou')
      ),
      note text,
      result text,
      decided_at timestamptz,
      executed_at timestamptz,
      answer_seen_at timestamptz,
      expires_at timestamptz not null,
      created_at timestamptz not null default now()
    )
  `.execute(db);
  await sql`create index idx_dogy_decisions_waiting on dogy_decisions (owner_id) where status = 'pendente'`.execute(
    db,
  );
  await sql`create index idx_dogy_decisions_agent on dogy_decisions (agent_id, id)`.execute(
    db,
  );

  await sql`
    create table dogy_room_messages (
      id uuid primary key default gen_uuid_v7(),
      workspace_id uuid not null references workspaces (id) on delete cascade,
      space_id uuid not null references spaces (id) on delete cascade,
      user_id uuid references users (id) on delete set null,
      agent_id uuid references dogy_agents (id) on delete set null,
      -- For when the author no longer exists.
      author_name text not null,
      by_agent boolean not null default false,
      body text not null,
      -- [{ type, id }] of tasks, pages and meetings. Each reader gets only the
      -- ones they can open.
      refs jsonb not null default '[]',
      decision_id uuid references dogy_decisions (id) on delete cascade,
      created_at timestamptz not null default now(),
      deleted_at timestamptz
    )
  `.execute(db);
  await sql`create index idx_dogy_room_messages_space on dogy_room_messages (space_id, id)`.execute(
    db,
  );

  await sql`
    create table dogy_room_mentions (
      id uuid primary key default gen_uuid_v7(),
      message_id uuid not null references dogy_room_messages (id) on delete cascade,
      agent_id uuid references dogy_agents (id) on delete cascade,
      user_id uuid references users (id) on delete cascade,
      seen_at timestamptz,
      check ((agent_id is null) <> (user_id is null))
    )
  `.execute(db);
  await sql`create index idx_dogy_room_mentions_message on dogy_room_mentions (message_id)`.execute(
    db,
  );
  await sql`create index idx_dogy_room_mentions_agent on dogy_room_mentions (agent_id) where seen_at is null and agent_id is not null`.execute(
    db,
  );

  await sql`
    create table dogy_room_files (
      id uuid primary key default gen_uuid_v7(),
      workspace_id uuid not null references workspaces (id) on delete cascade,
      space_id uuid not null references spaces (id) on delete cascade,
      -- Null until the message is sent.
      message_id uuid references dogy_room_messages (id) on delete cascade,
      user_id uuid references users (id) on delete set null,
      name text not null,
      mime text not null,
      size integer not null,
      path text not null,
      created_at timestamptz not null default now()
    )
  `.execute(db);
  await sql`create index idx_dogy_room_files_message on dogy_room_files (message_id)`.execute(
    db,
  );

  await sql`
    create table dogy_room_reads (
      user_id uuid not null references users (id) on delete cascade,
      space_id uuid not null references spaces (id) on delete cascade,
      read_at timestamptz not null default now(),
      primary key (user_id, space_id)
    )
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  // Without the agent, its token would lose the limits of the agent.
  await sql`delete from dogy_access_tokens where agent_id is not null`.execute(
    db,
  );
  await sql`
    alter table dogy_access_tokens
      drop column agent_id,
      drop column refresh_hash,
      drop column previous_refresh_hash,
      drop column refreshed_at,
      drop column refresh_expires_at,
      drop column client_id_hash
  `.execute(db);
  for (const table of [
    'dogy_room_reads',
    'dogy_room_files',
    'dogy_room_mentions',
    'dogy_room_messages',
    'dogy_decisions',
    'dogy_rooms',
    'dogy_agents',
  ]) {
    await sql`drop table ${sql.table(table)}`.execute(db);
  }
}
