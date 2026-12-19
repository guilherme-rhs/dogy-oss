import { type Kysely } from 'kysely';

// The daily cleanup of old token uses looks them up by date.
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .createIndex('idx_dogy_access_token_uses_created_at')
    .on('dogy_access_token_uses')
    .column('created_at')
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.dropIndex('idx_dogy_access_token_uses_created_at').execute();
}
