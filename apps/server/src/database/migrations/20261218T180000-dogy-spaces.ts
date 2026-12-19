import { type Kysely, sql } from 'kysely';

const TABLES = ['dogy_contexts', 'dogy_meetings', 'dogy_work_items'];

// Gives a space to the rows that are linked to something that already has one.
async function inheritFrom(db: Kysely<any>, table: string, linked: string) {
  await sql`
    update ${sql.table(table)} as t
    set space_id = (
      select n.space_id
      from dogy_links l
      join ${sql.table(linked)} n
        on n.id = case when l.source_id = t.id then l.target_id else l.source_id end
      join spaces s on s.id = n.space_id and s.deleted_at is null
      where t.id in (l.source_id, l.target_id)
        and l.workspace_id = t.workspace_id
      order by l.id
      limit 1
    )
    where t.space_id is null
  `.execute(db);
}

// Work items, meetings and contexts now belong to a space.
export async function up(db: Kysely<any>): Promise<void> {
  for (const table of TABLES) {
    await db.schema
      .alterTable(table)
      .addColumn('space_id', 'uuid', (col) =>
        col.references('spaces.id').onDelete('cascade'),
      )
      .execute();
  }

  // Existing rows: the space of the linked page comes first.
  await inheritFrom(db, 'dogy_contexts', 'pages');
  await inheritFrom(db, 'dogy_meetings', 'pages');
  await inheritFrom(db, 'dogy_meetings', 'dogy_contexts');
  await inheritFrom(db, 'dogy_work_items', 'pages');
  await inheritFrom(db, 'dogy_work_items', 'dogy_meetings');
  await inheritFrom(db, 'dogy_work_items', 'dogy_contexts');

  // No link: the space that already has the most items of the workspace.
  for (const table of TABLES) {
    await sql`
      update ${sql.table(table)} as t
      set space_id = (
        select s.id
        from spaces s
        join workspaces w on w.id = s.workspace_id
        where s.workspace_id = t.workspace_id
        order by
          s.deleted_at is not null,
          (select count(*) from dogy_work_items i where i.space_id = s.id) desc,
          s.id = w.default_space_id desc nulls last,
          s.created_at,
          s.id
        limit 1
      )
      where t.space_id is null
    `.execute(db);
    await db.schema
      .alterTable(table)
      .alterColumn('space_id', (col) => col.setNotNull())
      .execute();
    await db.schema
      .createIndex(`idx_${table}_space`)
      .on(table)
      .column('space_id')
      .execute();
  }

  // Two spaces can have a context with the same name.
  await db.schema
    .alterTable('dogy_contexts')
    .dropConstraint('dogy_contexts_name_unique')
    .execute();
  await db.schema
    .alterTable('dogy_contexts')
    .addUniqueConstraint('dogy_contexts_name_unique', ['space_id', 'name'])
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('dogy_contexts')
    .dropConstraint('dogy_contexts_name_unique')
    .execute();
  for (const table of TABLES) {
    await db.schema.alterTable(table).dropColumn('space_id').execute();
  }
  await db.schema
    .alterTable('dogy_contexts')
    .addUniqueConstraint('dogy_contexts_name_unique', ['workspace_id', 'name'])
    .execute();
}
