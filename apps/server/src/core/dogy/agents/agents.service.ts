import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { InjectKysely } from 'nestjs-kysely';
import { sql } from 'kysely';
import { KyselyDB } from '@dogy/db/types/kysely.types';
import { User } from '@dogy/db/types/entity.types';
import { SpaceMemberRepo } from '@dogy/db/repos/space/space-member.repo';
import {
  EncryptionPurpose,
  EncryptionService,
} from '../../../integrations/encryption/encryption.service';
import {
  OutboundUrlError,
  OutboundUrlGuard,
} from '../../../integrations/outbound/outbound-url.guard';
import { UserRole } from '../../../common/helpers/types/permission';
import {
  AccessTokenService,
  hashToken,
  newToken,
} from '../access-token/access-token.service';
import { AgentWebhookService, isSafeUrl } from '../room/agent-webhook.service';
import { plainName } from '../room/mentions';
import { looksLike, mixesAlphabets } from './lookalike';
import {
  AgentPermissionsDto,
  AgentWebhookDto,
  CreateAgentDto,
  UpdateAgentDto,
} from './agents.dto';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_AGENTS = 30;
/** Of a token made by hand, for a program without sign-in. */
const MANUAL_TOKEN_DAYS = 90;
const NO_WEBHOOK = {
  autoReply: false,
  webhookUrl: null,
  webhookSecret: null,
  webhookSavedAt: null,
  webhookError: null,
};
const UNIQUE_VIOLATION = '23505';

const isAdmin = (user: User) =>
  user.role === UserRole.OWNER || user.role === UserRole.ADMIN;

/** Agents: programs that act for a person, with less than the person can do. */
@Injectable()
export class AgentsService {
  private readonly logger = new Logger(AgentsService.name);

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly spaceMemberRepo: SpaceMemberRepo,
    private readonly tokens: AccessTokenService,
    private readonly encryption: EncryptionService,
    private readonly urlGuard: OutboundUrlGuard,
    private readonly webhook: AgentWebhookService,
  ) {}

  /** The person's own agents; an administrator sees those of everyone. */
  async list(user: User) {
    const rows = await this.db
      .selectFrom('dogyAgents')
      .innerJoin('users', 'users.id', 'dogyAgents.ownerId')
      .select((eb) => [
        'dogyAgents.id',
        'dogyAgents.name',
        'dogyAgents.program',
        'dogyAgents.canCreate',
        'dogyAgents.canEdit',
        'dogyAgents.spaceIds',
        'dogyAgents.ownerId',
        'users.name as ownerName',
        'dogyAgents.lastSeenAt',
        'dogyAgents.disabledAt',
        'dogyAgents.disabledById',
        'dogyAgents.createdAt',
        'dogyAgents.purpose',
        'dogyAgents.instructions',
        'dogyAgents.autoReply',
        'dogyAgents.webhookUrl',
        'dogyAgents.webhookSavedAt',
        'dogyAgents.webhookError',
        'dogyAgents.runsIn',
        sql<boolean>`wake_hash is not null`.as('hasWakeKey'),
        eb
          .exists(
            eb
              .selectFrom('dogyAccessTokens as token')
              .select('token.id')
              .whereRef('token.agentId', '=', 'dogyAgents.id')
              .where('token.revokedAt', 'is', null)
              .where((or) =>
                or.or([
                  or('token.expiresAt', 'is', null),
                  or('token.expiresAt', '>', new Date()),
                  or('token.refreshExpiresAt', '>', new Date()),
                ]),
              ),
          )
          .as('hasConnection'),
        // The screen that waits for a new connection looks at this.
        eb
          .selectFrom('dogyAccessTokens as token')
          .select((max) => max.fn.max('token.createdAt').as('at'))
          .whereRef('token.agentId', '=', 'dogyAgents.id')
          .where('token.revokedAt', 'is', null)
          .as('connectedAt'),
      ])
      .where('dogyAgents.workspaceId', '=', user.workspaceId)
      .where('dogyAgents.deletedAt', 'is', null)
      .$if(!isAdmin(user), (qb) => qb.where('ownerId', '=', user.id))
      .orderBy('dogyAgents.id')
      .execute();
    return rows.map(({ ownerId, disabledById, webhookUrl, ...agent }) => ({
      ...agent,
      isMine: ownerId === user.id,
      repliesAtOnce: this.repliesAtOnce({ ...agent, webhookUrl }),
      hasWebhook: webhookUrl !== null,
      // What the owner wrote is for the owner and the agent. The address may
      // carry a key of its own, so that only its host goes to the screen.
      ...(ownerId === user.id
        ? { webhookHost: webhookUrl && new URL(webhookUrl).host }
        : { purpose: null, instructions: null, webhookError: null }),
      // What an administrator turned off, the owner cannot turn on again.
      canTurnOn:
        isAdmin(user) || disabledById === null || disabledById === user.id,
    }));
  }

  private repliesAtOnce(agent: Parameters<AgentWebhookService['isOn']>[0]) {
    return agent.runsIn === 'interno' || this.webhook.isOn(agent);
  }

  async findOwn(id: string, user: User) {
    const agent = await this.db
      .selectFrom('dogyAgents')
      .selectAll()
      .where('id', '=', id)
      .where('ownerId', '=', user.id)
      .where('workspaceId', '=', user.workspaceId)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();
    if (!agent) throw new NotFoundException('Agente não encontrado.');
    return agent;
  }

  /** To pick from, when a program connects again. */
  listOwn(user: User) {
    return this.db
      .selectFrom('dogyAgents')
      .select(['id', 'name', 'canCreate', 'canEdit', 'spaceIds'])
      .where('ownerId', '=', user.id)
      .where('workspaceId', '=', user.workspaceId)
      .where('deletedAt', 'is', null)
      .where('disabledAt', 'is', null)
      .orderBy('name')
      .execute();
  }

  findActive(id: string) {
    return this.db
      .selectFrom('dogyAgents')
      .select(['id', 'ownerId', 'workspaceId', 'name'])
      .where('id', '=', id)
      .where('deletedAt', 'is', null)
      .where('disabledAt', 'is', null)
      .executeTakeFirst();
  }

  /** "Claude de Ana", or with a number when that one exists. */
  async freeName(program: string, user: User) {
    const person = (user.name ?? '').replace(/@/g, '').trim().split(/\s+/)[0];
    const base = `${program}${person ? ` de ${person}` : ''}`.slice(0, 36);
    const taken = await this.db
      .selectFrom('dogyAgents')
      .select(sql<string>`lower(name)`.as('name'))
      .where('workspaceId', '=', user.workspaceId)
      .where('deletedAt', 'is', null)
      .execute();
    const names = new Set(taken.map(({ name }) => name));
    let name = base;
    for (let n = 2; names.has(name.toLowerCase()); n++) name = `${base} ${n}`;
    return name;
  }

  private async checkSpaces(spaceIds: string[] | null | undefined, user: User) {
    if (!spaceIds) return null;
    const own = await this.spaceMemberRepo.getUserSpaceIds(user.id);
    if (!spaceIds.every((id) => own.includes(id))) {
      throw new BadRequestException('Espaço não encontrado.');
    }
    return [...new Set(spaceIds)];
  }

  async create(dto: CreateAgentDto, user: User, sessionId: string) {
    if (dto.canCreate || dto.canEdit) {
      await this.tokens.assertPassword(dto.password, user, sessionId);
    }
    await this.assertNotAPerson(dto.name, user);
    const spaceIds = await this.checkSpaces(dto.spaceIds, user);
    const { count } = await this.db
      .selectFrom('dogyAgents')
      .select(sql<number>`count(*)::int`.as('count'))
      .where('ownerId', '=', user.id)
      .where('deletedAt', 'is', null)
      .executeTakeFirstOrThrow();
    if (count >= MAX_AGENTS) {
      throw new BadRequestException(
        `Você já tem ${MAX_AGENTS} agentes. Remova um que não usa.`,
      );
    }
    return this.uniqueName(() =>
      this.db
        .insertInto('dogyAgents')
        .values({
          workspaceId: user.workspaceId,
          ownerId: user.id,
          name: dto.name.trim(),
          program: dto.program,
          canCreate: dto.canCreate,
          canEdit: dto.canEdit,
          spaceIds,
          runsIn: dto.runsIn,
          purpose: dto.purpose?.trim() || null,
          instructions: dto.instructions?.trim() || null,
        })
        .returningAll()
        .executeTakeFirstOrThrow(),
    );
  }

  /** An agent that looks like a person could speak for them in a room. */
  private async assertNotAPerson(name: string, user: User) {
    if (mixesAlphabets(name)) {
      throw new BadRequestException(
        'Este nome mistura letras de alfabetos diferentes na mesma palavra. Escreva cada palavra em um só alfabeto.',
      );
    }
    const asked = looksLike(name);
    const people = await this.db
      .selectFrom('users')
      .select('name')
      .where('workspaceId', '=', user.workspaceId)
      .where('deletedAt', 'is', null)
      .execute();
    const isPerson = people.some((person) => {
      const full = looksLike(person.name ?? '');
      return full !== '' && (full === asked || full.split(' ')[0] === asked);
    });
    if (isPerson) {
      throw new BadRequestException(
        'Este é o nome de uma pessoa deste Dogy. Escolha um nome que mostre que é um agente, como "Claude de Ana".',
      );
    }
  }

  private async uniqueName<T>(save: () => Promise<T>) {
    try {
      return await save();
    } catch (err: any) {
      if (err?.code === UNIQUE_VIOLATION) {
        throw new ConflictException(
          'Já existe um agente com esse nome. Escolha outro.',
        );
      }
      throw err;
    }
  }

  async update(dto: UpdateAgentDto, user: User, sessionId: string) {
    const agent = await this.findOwn(dto.id, user);
    if (this.gains(agent, dto)) {
      await this.tokens.assertPassword(dto.password, user, sessionId);
    }
    if (plainName(dto.name) !== plainName(agent.name)) {
      await this.assertNotAPerson(dto.name, user);
    }
    // Spaces that the owner left stay out without an error.
    const own = await this.spaceMemberRepo.getUserSpaceIds(user.id);
    const asked = dto.spaceIds?.filter(
      (id) => own.includes(id) || !agent.spaceIds?.includes(id),
    );
    if (dto.spaceIds && !asked.length) {
      throw new BadRequestException('Escolha ao menos um espaço.');
    }
    const spaceIds =
      dto.spaceIds === undefined
        ? agent.spaceIds
        : await this.checkSpaces(asked, user);
    await this.uniqueName(() =>
      this.db
        .updateTable('dogyAgents')
        .set({
          name: dto.name.trim(),
          canCreate: dto.canCreate,
          canEdit: dto.canEdit,
          spaceIds,
          runsIn: dto.runsIn,
          purpose:
            dto.purpose === undefined ? undefined : dto.purpose.trim() || null,
          instructions:
            dto.instructions === undefined
              ? undefined
              : dto.instructions.trim() || null,
          // Without an address there is nothing to turn on.
          autoReply: agent.webhookUrl ? dto.autoReply : undefined,
        })
        .where('id', '=', agent.id)
        .execute(),
    );
  }

  /** The change lets the agent do something, or see a space, that it could not. */
  private gains(
    agent: { canCreate: boolean; canEdit: boolean; spaceIds: string[] | null },
    dto: AgentPermissionsDto,
  ) {
    const { spaceIds } = agent;
    return (
      (dto.canCreate && !agent.canCreate) ||
      (dto.canEdit && !agent.canEdit) ||
      (spaceIds !== null &&
        dto.spaceIds !== undefined &&
        (dto.spaceIds === null ||
          dto.spaceIds.some((id) => !spaceIds.includes(id))))
    );
  }

  /** The owner or an administrator. It is valid from the next call on. */
  async turnOff(id: string, user: User) {
    await this.db.transaction().execute(async (trx) => {
      const agent = await trx
        .updateTable('dogyAgents')
        .set({ disabledAt: new Date(), disabledById: user.id })
        .where('id', '=', id)
        .where('workspaceId', '=', user.workspaceId)
        .where('deletedAt', 'is', null)
        .where('disabledAt', 'is', null)
        .$if(!isAdmin(user), (qb) => qb.where('ownerId', '=', user.id))
        .returning('id')
        .executeTakeFirst();
      if (!agent) throw new NotFoundException('Agente não encontrado.');
      await this.cancelDecisions(trx, id, 'O agente foi desligado.');
    });
  }

  async turnOn(id: string, user: User) {
    const agent = await this.db
      .selectFrom('dogyAgents')
      .select(['ownerId', 'disabledById'])
      .where('id', '=', id)
      .where('workspaceId', '=', user.workspaceId)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();
    if (!agent || (agent.ownerId !== user.id && !isAdmin(user))) {
      throw new NotFoundException('Agente não encontrado.');
    }
    if (
      !isAdmin(user) &&
      agent.disabledById !== null &&
      agent.disabledById !== user.id
    ) {
      throw new ForbiddenException(
        'Um administrador desligou este agente. Só um administrador religa.',
      );
    }
    await this.db
      .updateTable('dogyAgents')
      .set({ disabledAt: null, disabledById: null })
      .where('id', '=', id)
      .execute();
  }

  /** The connection ends for good. What the agent did and wrote stays. */
  async remove(id: string, user: User) {
    await this.findOwn(id, user);
    await this.db.transaction().execute(async (trx) => {
      await trx
        .updateTable('dogyAgents')
        .set({ deletedAt: new Date(), wakeHash: null, ...NO_WEBHOOK })
        .where('id', '=', id)
        .execute();
      await trx
        .updateTable('dogyAccessTokens')
        .set({ revokedAt: new Date() })
        .where('agentId', '=', id)
        .where('revokedAt', 'is', null)
        .execute();
      await this.cancelDecisions(trx, id, 'O agente foi removido.');
    });
  }

  private cancelDecisions(db: KyselyDB, agentId: string, result: string) {
    return db
      .updateTable('dogyDecisions')
      .set({ status: 'cancelada', result, decidedAt: new Date() })
      .where('agentId', '=', agentId)
      .where('status', '=', 'pendente')
      .execute();
  }

  // Connections. One agent has one connection: a new one ends the one before.

  async replaceConnection(
    agent: { id: string; ownerId: string; workspaceId: string; name: string },
    values: {
      tokenHash: string;
      expiresAt: Date;
      refreshHash?: string;
      refreshExpiresAt?: Date;
      clientIdHash?: string;
    },
  ) {
    await this.db.transaction().execute(async (trx) => {
      await trx
        .updateTable('dogyAccessTokens')
        .set({ revokedAt: new Date() })
        .where('agentId', '=', agent.id)
        .where('revokedAt', 'is', null)
        .execute();
      await trx
        .insertInto('dogyAccessTokens')
        .values({
          workspaceId: agent.workspaceId,
          userId: agent.ownerId,
          agentId: agent.id,
          name: agent.name,
          // The agent's own permissions count; this row alone gives nothing.
          canWrite: false,
          ...values,
        })
        .execute();
    });
  }

  /** For a program that cannot sign in through the browser. */
  async createManualToken(
    id: string,
    user: User,
    sessionId: string,
    password?: string,
  ) {
    const agent = await this.findOwn(id, user);
    if (agent.canCreate || agent.canEdit) {
      await this.tokens.assertPassword(password, user, sessionId);
    }
    return this.issueManualToken(agent);
  }

  async issueManualToken(
    agent: Parameters<AgentsService['replaceConnection']>[0],
  ) {
    const token = newToken('dogy_pat_');
    await this.replaceConnection(agent, {
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + MANUAL_TOKEN_DAYS * DAY_MS),
    });
    return { id: agent.id, token, days: MANUAL_TOKEN_DAYS };
  }

  /** What the agent did, like the uses of a token. */
  async listUses(id: string, user: User) {
    await this.findOwn(id, user);
    return this.db
      .selectFrom('dogyAccessTokenUses as use')
      .leftJoin('dogyAccessTokens as token', 'token.id', 'use.tokenId')
      .select(['use.id', 'use.action', 'use.outcome', 'use.createdAt'])
      .where((eb) =>
        eb.or([eb('token.agentId', '=', id), eb('use.agentId', '=', id)]),
      )
      .orderBy('use.id', 'desc')
      .limit(50)
      .execute();
  }

  // Wake key: it only tells how many things wait for the agent.

  async createWakeKey(id: string, user: User) {
    await this.findOwn(id, user);
    const key = newToken('dogy_wake_');
    await this.db
      .updateTable('dogyAgents')
      .set({ wakeHash: hashToken(key) })
      .where('id', '=', id)
      .execute();
    return { key };
  }

  async removeWakeKey(id: string, user: User) {
    await this.findOwn(id, user);
    await this.db
      .updateTable('dogyAgents')
      .set({ wakeHash: null })
      .where('id', '=', id)
      .execute();
  }

  // Webhook: Dogy tells the program at once that somebody called the agent.

  async saveWebhook(dto: AgentWebhookDto, user: User) {
    const agent = await this.findOwn(dto.id, user);
    const url = dto.url.trim();
    const secret = dto.secret.trim();
    if (!isSafeUrl(url)) {
      throw new BadRequestException(
        'A URL precisa ser completa e começar com https://.',
      );
    }
    if (!/^[\x21-\x7e]{8,}$/.test(secret)) {
      throw new BadRequestException(
        'Este segredo não parece completo. Copie de novo, sem espaços.',
      );
    }
    try {
      await this.urlGuard.validate(url);
    } catch (err) {
      if (!(err instanceof OutboundUrlError)) throw err;
      throw new BadRequestException(
        err.retryable
          ? 'Não encontrei este endereço. Confira a URL e a internet.'
          : 'O Dogy não pode chamar este endereço.',
      );
    }
    await this.db
      .updateTable('dogyAgents')
      .set({
        autoReply: true,
        webhookUrl: url,
        webhookSecret: this.encryption.encrypt(
          secret,
          EncryptionPurpose.AGENT_WEBHOOKS,
        ),
        webhookSavedAt: new Date(),
        webhookError: null,
      })
      .where('id', '=', agent.id)
      .execute();
  }

  async removeWebhook(id: string, user: User) {
    await this.findOwn(id, user);
    await this.db
      .updateTable('dogyAgents')
      .set(NO_WEBHOOK)
      .where('id', '=', id)
      .execute();
  }

  /** What the agent reads about itself. Its token already proved who it is. */
  async spec(id: string, spaceIds: string[]) {
    const [agent, spaces] = await Promise.all([
      this.db
        .selectFrom('dogyAgents')
        .select([
          'id',
          'name',
          'purpose',
          'instructions',
          'canCreate',
          'canEdit',
          'autoReply',
          'webhookUrl',
          'runsIn',
        ])
        .where('id', '=', id)
        .executeTakeFirstOrThrow(),
      spaceIds.length
        ? this.db
            .selectFrom('spaces')
            .select(['id', 'name'])
            .where('id', 'in', spaceIds)
            .orderBy('name')
            .execute()
        : [],
    ]);
    return { ...agent, spaces, repliesAtOnce: this.repliesAtOnce(agent) };
  }

  /** A sign-in that stopped halfway leaves an agent that never connected. */
  @Interval('dogy-agents-cleanup', DAY_MS)
  async deleteUnused() {
    try {
      await this.db
        .deleteFrom('dogyAgents')
        .where('lastSeenAt', 'is', null)
        // Dogy runs this one: it waits for its first call.
        .where('runsIn', '=', 'externo')
        .where('createdAt', '<', new Date(Date.now() - DAY_MS))
        .where((eb) =>
          eb.not(
            eb.exists(
              eb
                .selectFrom('dogyAccessTokens as token')
                .select('token.id')
                .whereRef('token.agentId', '=', 'dogyAgents.id'),
            ),
          ),
        )
        .execute();
    } catch (err) {
      this.logger.error('Could not delete unused agents', err);
    }
  }
}
