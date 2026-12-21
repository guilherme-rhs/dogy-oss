import { type Kysely, sql } from 'kysely';

// The color a person picks for a page. Null means automatic (by type or parent).
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('pages')
    .addColumn('color', 'varchar(16)', (col) =>
      col.check(
        sql`color in ('red','orange','yellow','green','teal','blue','indigo','purple','pink','gray')`,
      ),
    )
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.alterTable('pages').dropColumn('color').execute();
}
