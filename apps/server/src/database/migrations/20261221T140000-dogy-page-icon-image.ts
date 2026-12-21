import { type Kysely } from 'kysely';

// Dogy: an uploaded picture used as the icon of a top-level page.
// It points to a cover-type upload of the same page (/api/files/<id>/<name>).
export async function up(db: Kysely<any>): Promise<void> {
  await db.schema
    .alterTable('pages')
    .addColumn('icon_image', 'varchar(1024)')
    .execute();
}

export async function down(db: Kysely<any>): Promise<void> {
  await db.schema.alterTable('pages').dropColumn('icon_image').execute();
}
