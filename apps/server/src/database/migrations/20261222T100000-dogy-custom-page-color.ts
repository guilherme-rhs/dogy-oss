import { type Kysely, sql } from 'kysely';

const presets = sql`color in ('red','orange','yellow','green','teal','blue','indigo','purple','pink','gray')`;
const custom = sql`length(color) = 7 and color ~ '^#[0-9a-fA-F]{6}$'`;

// This is one statement so a validation failure leaves the previous constraint
// in place. Rolling back with custom colors present requires resolving those
// colors first, instead of silently overwriting them.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table pages drop constraint pages_color_check,
    add constraint pages_color_check check (${presets} or (${custom}))`.execute(
    db,
  );
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`alter table pages drop constraint pages_color_check,
    add constraint pages_color_check check (${presets})`.execute(db);
}
