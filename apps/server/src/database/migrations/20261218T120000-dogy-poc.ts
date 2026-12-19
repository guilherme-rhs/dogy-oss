import { type Kysely, sql } from 'kysely';

// Tables of the Dogy modules: work items, meetings, contexts and their links.
export async function up(db: Kysely<any>): Promise<void> {
  const base = (name: string) =>
    db.schema
      .createTable(name)
      .addColumn('id', 'uuid', (col) =>
        col.primaryKey().defaultTo(sql`gen_uuid_v7()`),
      )
      .addColumn('workspace_id', 'uuid', (col) =>
        col.notNull().references('workspaces.id').onDelete('cascade'),
      )
      .addColumn('creator_id', 'uuid', (col) =>
        col.references('users.id').onDelete('set null'),
      )
      .addColumn('created_at', 'timestamptz', (col) =>
        col.notNull().defaultTo(sql`now()`),
      )
      .addColumn('updated_at', 'timestamptz', (col) =>
        col.notNull().defaultTo(sql`now()`),
      );

  await base('dogy_work_items')
    .addColumn('number', 'integer', (col) => col.notNull())
    .addColumn('type', 'varchar', (col) =>
      col
        .notNull()
        .defaultTo('tarefa')
        .check(sql`type in ('tarefa','historia','bug','ideia')`),
    )
    .addColumn('title', 'text', (col) => col.notNull())
    .addColumn('description', 'text')
    .addColumn('status', 'varchar', (col) =>
      col
        .notNull()
        .defaultTo('a_fazer')
        .check(sql`status in ('a_fazer','fazendo','revisao','feito')`),
    )
    .addColumn('priority', 'varchar', (col) =>
      col
        .notNull()
        .defaultTo('media')
        .check(sql`priority in ('baixa','media','alta','urgente')`),
    )
    .addColumn('assignee_name', 'text')
    .addColumn('due_date', 'date')
    .addColumn('position', 'float8', (col) => col.notNull().defaultTo(0))
    .addColumn('is_example', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('deleted_at', 'timestamptz')
    .addUniqueConstraint('dogy_work_items_number_unique', [
      'workspace_id',
      'number',
    ])
    .execute();

  await base('dogy_meetings')
    .addColumn('title', 'text', (col) => col.notNull())
    .addColumn('starts_at', 'timestamptz', (col) => col.notNull())
    .addColumn('participants', 'text')
    .addColumn('notes', 'text')
    .addColumn('audio_path', 'text')
    .addColumn('audio_mime', 'varchar')
    .addColumn('audio_size', 'integer')
    .addColumn('is_example', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('deleted_at', 'timestamptz')
    .execute();

  await db.schema
    .createTable('dogy_transcript_segments')
    .addColumn('id', 'uuid', (col) =>
      col.primaryKey().defaultTo(sql`gen_uuid_v7()`),
    )
    .addColumn('meeting_id', 'uuid', (col) =>
      col.notNull().references('dogy_meetings.id').onDelete('cascade'),
    )
    .addColumn('idx', 'integer', (col) => col.notNull())
    .addColumn('speaker', 'text')
    .addColumn('start_ms', 'integer')
    .addColumn('end_ms', 'integer')
    .addColumn('text', 'text', (col) => col.notNull())
    .execute();

  await db.schema
    .createIndex('idx_dogy_transcript_segments_meeting')
    .on('dogy_transcript_segments')
    .columns(['meeting_id', 'idx'])
    .execute();

  await base('dogy_contexts')
    .addColumn('name', 'text', (col) => col.notNull())
    .addColumn('description', 'text')
    .addColumn('is_example', 'boolean', (col) => col.notNull().defaultTo(false))
    .addUniqueConstraint('dogy_contexts_name_unique', ['workspace_id', 'name'])
    .execute();

  const entity = sql`('doc','task','meeting','context')`;
  await base('dogy_links')
    .addColumn('source_type', 'varchar', (col) =>
      col.notNull().check(sql`source_type in ${entity}`),
    )
    .addColumn('source_id', 'uuid', (col) => col.notNull())
    .addColumn('target_type', 'varchar', (col) =>
      col.notNull().check(sql`target_type in ${entity}`),
    )
    .addColumn('target_id', 'uuid', (col) => col.notNull())
    .addColumn('excerpt', 'text')
    .addUniqueConstraint('dogy_links_pair_unique', [
      'workspace_id',
      'source_id',
      'target_id',
    ])
    .execute();

  await db.schema
    .createIndex('idx_dogy_links_target')
    .on('dogy_links')
    .columns(['workspace_id', 'target_id'])
    .execute();

  // The page itself is the "tech" text. Other audiences live here.
  await db.schema
    .createTable('dogy_page_versions')
    .addColumn('page_id', 'uuid', (col) =>
      col.notNull().references('pages.id').onDelete('cascade'),
    )
    .addColumn('audience', 'varchar', (col) =>
      col.notNull().check(sql`audience in ('nao_tech')`),
    )
    .addColumn('content', 'text', (col) => col.notNull())
    .addColumn('updated_by_id', 'uuid', (col) =>
      col.references('users.id').onDelete('set null'),
    )
    .addColumn('updated_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .addPrimaryKeyConstraint('dogy_page_versions_pkey', ['page_id', 'audience'])
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  for (const table of [
    'dogy_page_versions',
    'dogy_links',
    'dogy_contexts',
    'dogy_transcript_segments',
    'dogy_meetings',
    'dogy_work_items',
  ]) {
    await db.schema.dropTable(table).execute();
  }
}
