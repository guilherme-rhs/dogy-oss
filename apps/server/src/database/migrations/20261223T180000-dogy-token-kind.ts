import { type Kysely, sql } from 'kysely';

// A token of the browser extension must not open /mcp, nor the other way round.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table dogy_access_tokens
      add column kind varchar not null default 'mcp'
        check (kind in ('mcp', 'extensao'))
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  // Without the kind, a token of the extension would open /mcp.
  await sql`delete from dogy_access_tokens where kind = 'extensao'`.execute(db);
  await sql`alter table dogy_access_tokens drop column kind`.execute(db);
}
