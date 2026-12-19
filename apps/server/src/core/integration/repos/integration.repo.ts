import { Injectable } from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB, KyselyTransaction } from '@dogy/db/types/kysely.types';
import {
  Integration,
  InsertableIntegration,
  UpdatableIntegration,
} from '@dogy/db/types/entity.types';
import { dbOrTx } from '@dogy/db/utils';

@Injectable()
export class IntegrationRepo {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
  ) {}

  private installed(trx?: KyselyTransaction) {
    return dbOrTx(this.db, trx)
      .selectFrom('integrations')
      .selectAll()
      .where('deletedAt', 'is', null);
  }

  async findById(
    integrationId: string,
    trx?: KyselyTransaction,
  ): Promise<Integration | undefined> {
    return this.installed(trx)
      .where('id', '=', integrationId)
      .executeTakeFirst();
  }

  async findByWorkspaceAndType(
    workspaceId: string,
    type: string,
    trx?: KyselyTransaction,
  ): Promise<Integration | undefined> {
    return this.installed(trx)
      .where('workspaceId', '=', workspaceId)
      .where('type', '=', type)
      .executeTakeFirst();
  }

  async findAllByWorkspace(
    workspaceId: string,
    trx?: KyselyTransaction,
  ): Promise<Integration[]> {
    return this.installed(trx)
      .where('workspaceId', '=', workspaceId)
      .execute();
  }

  async insertOrRestore(
    integration: InsertableIntegration,
    trx?: KyselyTransaction,
  ): Promise<Integration> {
    const db = dbOrTx(this.db, trx);
    return db
      .insertInto('integrations')
      .values(integration)
      .onConflict((oc) =>
        oc.columns(['type', 'workspaceId']).doUpdateSet({
          deletedAt: null,
          installedById: integration.installedById,
          // Stale settings could re-claim a tenant (slackTeamId) another workspace now holds.
          settings: null,
          updatedAt: new Date(),
        }),
      )
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async update(
    integrationId: string,
    data: UpdatableIntegration,
    trx?: KyselyTransaction,
  ): Promise<Integration> {
    const db = dbOrTx(this.db, trx);
    return db
      .updateTable('integrations')
      .set({ ...data, updatedAt: new Date() })
      .where('id', '=', integrationId)
      .returningAll()
      .executeTakeFirstOrThrow();
  }

  async softDelete(
    integrationId: string,
    trx?: KyselyTransaction,
  ): Promise<void> {
    const db = dbOrTx(this.db, trx);
    await db
      .updateTable('integrations')
      .set({ deletedAt: new Date() })
      .where('id', '=', integrationId)
      .execute();
  }

  async findByTypeAndSettingsField(
    type: string,
    key: string,
    value: string,
    trx?: KyselyTransaction,
  ): Promise<Integration | undefined> {
    return this.installed(trx)
      .where('type', '=', type)
      .where(sql<string>`settings->>${sql.lit(key)}`, '=', value)
      .executeTakeFirst();
  }
}
