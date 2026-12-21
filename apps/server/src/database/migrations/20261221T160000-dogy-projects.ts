import { type Kysely, sql } from 'kysely';

// Dogy Gestão: projects and their features (modules), each tied to a page,
// the planned date of a work item, the status "em_andamento" and the type
// "melhoria".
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

  await base('dogy_projects')
    .addColumn('space_id', 'uuid', (col) =>
      col.notNull().references('spaces.id').onDelete('cascade'),
    )
    .addColumn('page_id', 'uuid', (col) =>
      col.references('pages.id').onDelete('set null'),
    )
    .addColumn('name', 'text', (col) => col.notNull())
    .addColumn('owner_name', 'text')
    .addColumn('summary', 'text')
    .addColumn('is_example', 'boolean', (col) => col.notNull().defaultTo(false))
    .addColumn('deleted_at', 'timestamptz')
    .execute();
  // A page is the root of one project at most.
  await sql`create unique index dogy_projects_page_unique on dogy_projects (page_id) where deleted_at is null`.execute(
    db,
  );
  await sql`create index dogy_projects_space_idx on dogy_projects (space_id)`.execute(
    db,
  );

  await base('dogy_features')
    .addColumn('project_id', 'uuid', (col) =>
      col.notNull().references('dogy_projects.id').onDelete('cascade'),
    )
    .addColumn('page_id', 'uuid', (col) =>
      col.references('pages.id').onDelete('set null'),
    )
    .addColumn('name', 'text', (col) => col.notNull())
    .addColumn('position', 'float8', (col) => col.notNull().defaultTo(0))
    .addColumn('deleted_at', 'timestamptz')
    .execute();
  await sql`create index dogy_features_project_idx on dogy_features (project_id)`.execute(
    db,
  );

  await db.schema
    .alterTable('dogy_work_items')
    .addColumn('planned_date', 'date')
    .addColumn('project_id', 'uuid', (col) =>
      col.references('dogy_projects.id').onDelete('set null'),
    )
    .addColumn('feature_id', 'uuid', (col) =>
      col.references('dogy_features.id').onDelete('set null'),
    )
    .execute();
  await sql`create index dogy_work_items_project_idx on dogy_work_items (project_id)`.execute(
    db,
  );

  await sql`alter table dogy_work_items drop constraint if exists dogy_work_items_status_check`.execute(
    db,
  );
  await sql`alter table dogy_work_items add constraint dogy_work_items_status_check check (status in ('a_fazer','fazendo','em_andamento','revisao','feito'))`.execute(
    db,
  );
  await sql`alter table dogy_work_items drop constraint if exists dogy_work_items_type_check`.execute(
    db,
  );
  await sql`alter table dogy_work_items add constraint dogy_work_items_type_check check (type in ('tarefa','historia','bug','ideia','melhoria'))`.execute(
    db,
  );
}

export async function down(db: Kysely<any>): Promise<void> {
  // The old checks do not know the new values: they go back to the nearest.
  await sql`update dogy_work_items set status = 'fazendo' where status = 'em_andamento'`.execute(
    db,
  );
  await sql`update dogy_work_items set type = 'tarefa' where type = 'melhoria'`.execute(
    db,
  );
  await sql`alter table dogy_work_items drop constraint if exists dogy_work_items_status_check`.execute(
    db,
  );
  await sql`alter table dogy_work_items add constraint dogy_work_items_status_check check (status in ('a_fazer','fazendo','revisao','feito'))`.execute(
    db,
  );
  await sql`alter table dogy_work_items drop constraint if exists dogy_work_items_type_check`.execute(
    db,
  );
  await sql`alter table dogy_work_items add constraint dogy_work_items_type_check check (type in ('tarefa','historia','bug','ideia'))`.execute(
    db,
  );
  await db.schema
    .alterTable('dogy_work_items')
    .dropColumn('feature_id')
    .dropColumn('project_id')
    .dropColumn('planned_date')
    .execute();
  await db.schema.dropTable('dogy_features').execute();
  await db.schema.dropTable('dogy_projects').execute();
}
