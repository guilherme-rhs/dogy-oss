import { type Kysely, sql } from 'kysely';

// Personal access tokens of the MCP server. Only the hash of a token is kept.
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createTable('dogy_access_tokens')
    .addColumn('id', 'uuid', (col) =>
      col.primaryKey().defaultTo(sql`gen_uuid_v7()`),
    )
    .addColumn('workspace_id', 'uuid', (col) =>
      col.notNull().references('workspaces.id').onDelete('cascade'),
    )
    .addColumn('user_id', 'uuid', (col) =>
      col.notNull().references('users.id').onDelete('cascade'),
    )
    .addColumn('name', 'text', (col) => col.notNull())
    .addColumn('token_hash', 'text', (col) => col.notNull().unique())
    .addColumn('can_write', 'boolean', (col) => col.notNull().defaultTo(false))
    // Null means every space of the user, also the ones created later.
    .addColumn('space_ids', sql`uuid[]`)
    .addColumn('expires_at', 'timestamptz')
    .addColumn('last_used_at', 'timestamptz')
    .addColumn('revoked_at', 'timestamptz')
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .execute();

  await db.schema
    .createIndex('idx_dogy_access_tokens_user')
    .on('dogy_access_tokens')
    .column('user_id')
    .execute();

  // What each token did and when, never the content.
  await db.schema
    .createTable('dogy_access_token_uses')
    .addColumn('id', 'uuid', (col) =>
      col.primaryKey().defaultTo(sql`gen_uuid_v7()`),
    )
    .addColumn('token_id', 'uuid', (col) =>
      col.notNull().references('dogy_access_tokens.id').onDelete('cascade'),
    )
    .addColumn('action', 'text', (col) => col.notNull())
    .addColumn('outcome', 'varchar', (col) =>
      col.notNull().check(sql`outcome in ('ok','erro','recusado')`),
    )
    .addColumn('created_at', 'timestamptz', (col) =>
      col.notNull().defaultTo(sql`now()`),
    )
    .execute();

  await db.schema
    .createIndex('idx_dogy_access_token_uses_token')
    .on('dogy_access_token_uses')
    .columns(['token_id', 'id'])
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropTable('dogy_access_token_uses').execute();
  await db.schema.dropTable('dogy_access_tokens').execute();
}
