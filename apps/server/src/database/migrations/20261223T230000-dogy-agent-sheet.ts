import { type Kysely, sql } from 'kysely';

// What the owner writes for the agent to follow, and the address that Dogy
// calls when somebody mentions it. The secret is encrypted.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table dogy_agents
      add column purpose text,
      add column instructions text,
      add column auto_reply boolean not null default false,
      add column webhook_url text,
      add column webhook_secret text,
      add column webhook_saved_at timestamptz,
      add column webhook_error text
        check (webhook_error in ('assinatura', 'recusado', 'sem_resposta')),
      add constraint dogy_agents_webhook_check
        check ((webhook_url is null) = (webhook_secret is null))
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table dogy_agents
      drop constraint dogy_agents_webhook_check,
      drop column webhook_error,
      drop column webhook_saved_at,
      drop column webhook_secret,
      drop column webhook_url,
      drop column auto_reply,
      drop column instructions,
      drop column purpose
  `.execute(db);
}
