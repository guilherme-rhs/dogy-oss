import { type Kysely, sql } from 'kysely';

// The speech and the audio of a meeting belong to who transcribed it. The
// others in the space read the summary, the topics, the demands and the tasks.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table dogy_meetings
      add column transcript_owner_id uuid references users (id) on delete set null,
      add column topics jsonb not null default '[]'::jsonb,
      add column demands jsonb not null default '[]'::jsonb,
      add column digest_draft jsonb,
      add column transcription_status varchar
        check (transcription_status in ('fila', 'processando', 'pronta', 'erro')),
      add column transcription_mode varchar
        check (transcription_mode in ('local', 'paga')),
      add column transcription_progress integer,
      add column transcription_seconds integer,
      add column transcription_error text
  `.execute(db);

  // Before this, only the creator is known.
  await sql`
    update dogy_meetings meeting
    set transcript_owner_id = creator_id
    where audio_path is not null
      or exists (
        select 1 from dogy_transcript_segments segment
        where segment.meeting_id = meeting.id
      )
  `.execute(db);

  // A task made from an excerpt had the speech in its description, which
  // everybody in the space reads. The whole old text goes to the link, where
  // only the owner of the transcript reads it.
  await sql`alter table dogy_links add column original_description text`.execute(
    db,
  );
  await sql`
    update dogy_links link
    set original_description = item.description
    from dogy_work_items item
    where link.source_type = 'meeting'
      and link.target_type = 'task'
      and link.target_id = item.id
      and link.excerpt is not null
      and item.description is not null
  `.execute(db);
  // What the person wrote around an untouched excerpt stays in the task. An
  // edited excerpt cannot be told apart from the rest, so all of it leaves.
  await sql`
    update dogy_work_items item
    set description = case
      when strpos(item.description, link.excerpt) > 0
        then nullif(btrim(replace(item.description, link.excerpt, ''), E' \n\r\t'), '')
      else null
    end
    from dogy_links link
    where link.source_type = 'meeting'
      and link.target_type = 'task'
      and link.target_id = item.id
      and link.excerpt is not null
      and link.excerpt <> ''
      and item.description is not null
  `.execute(db);

  // One row for each person, and one with no user for the whole company.
  await sql`
    create table dogy_transcription_settings (
      id uuid primary key default gen_uuid_v7(),
      workspace_id uuid not null references workspaces (id) on delete cascade,
      user_id uuid references users (id) on delete cascade,
      mode varchar check (mode in ('local', 'paga', 'desligada')),
      model varchar,
      api_key text,
      api_key_saved_at timestamptz,
      updated_by_id uuid references users (id) on delete set null,
      updated_at timestamptz not null default now()
    )
  `.execute(db);
  await sql`
    create unique index dogy_transcription_settings_person
      on dogy_transcription_settings (workspace_id, user_id)
      where user_id is not null
  `.execute(db);
  await sql`
    create unique index dogy_transcription_settings_company
      on dogy_transcription_settings (workspace_id)
      where user_id is null
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table dogy_transcription_settings`.execute(db);
  // Keeps what was written in the task after the change.
  await sql`
    update dogy_work_items item
    set description = case
      when item.description is null
        or strpos(link.original_description, item.description) > 0
        or item.description = btrim(replace(link.original_description, link.excerpt, ''), E' \n\r\t')
        then link.original_description
      else link.original_description || E'\n\n' || item.description
    end
    from dogy_links link
    where link.target_type = 'task'
      and link.target_id = item.id
      and link.original_description is not null
  `.execute(db);
  await sql`alter table dogy_links drop column original_description`.execute(
    db,
  );
  await sql`
    alter table dogy_meetings
      drop column transcript_owner_id,
      drop column topics,
      drop column demands,
      drop column digest_draft,
      drop column transcription_status,
      drop column transcription_mode,
      drop column transcription_progress,
      drop column transcription_seconds,
      drop column transcription_error
  `.execute(db);
}
