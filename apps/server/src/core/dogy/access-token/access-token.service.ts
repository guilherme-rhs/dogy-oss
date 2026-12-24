import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { createHash, randomBytes } from 'crypto';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@dogy/db/types/kysely.types';
import { User } from '@dogy/db/types/entity.types';
import { SpaceMemberRepo } from '@dogy/db/repos/space/space-member.repo';
import { UserRepo } from '@dogy/db/repos/user/user.repo';
import { comparePasswordHash, isUserDisabled } from '../../../common/helpers';
import { PasswordLockService } from '../../auth/services/password-lock.service';
import { CreateAccessTokenDto, TokenKind } from './access-token.dto';

const PREFIX = 'dogy_pat_';
// "pat" is made on a screen; "oat" comes from a sign-in through the browser.
const TOKEN_FORMAT = /^dogy_(pat|oat)_[\w-]{43}$/;
const MAX_ACTIVE_TOKENS = 50;
const DAY_MS = 24 * 60 * 60 * 1000;
const USES_KEPT_DAYS = 90;

export const newToken = (prefix: string) =>
  prefix + randomBytes(32).toString('base64url');

// A random token of 256 bits needs no slow hash: it cannot be guessed.
export const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

/** The agent that a token belongs to, with the permissions of this moment. */
export interface AgentAccess {
  id: string;
  name: string;
  canCreate: boolean;
  canEdit: boolean;
}

/** The token is good, but a person turned its agent off. */
export class AgentOffError extends ForbiddenException {
  constructor() {
    super(
      'Este agente está desligado no Dogy. O dono dele religa em Configurações, Agentes.',
    );
  }
}

/** What a request with a valid token can reach at this moment. */
export interface TokenAccess {
  tokenId: string;
  user: User;
  canWrite: boolean;
  /** Spaces that the token allows and that the owner is still a member of. */
  spaceIds: string[];
  /** Tokens from before the agents, and those of the extension, have none. */
  agent?: AgentAccess;
}

export type UseOutcome = 'ok' | 'erro' | 'recusado';

@Injectable()
export class AccessTokenService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AccessTokenService.name);

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly spaceMemberRepo: SpaceMemberRepo,
    private readonly userRepo: UserRepo,
    private readonly passwordLock: PasswordLockService,
  ) {}

  private ownTokens(user: User) {
    return (
      this.db
        .selectFrom('dogyAccessTokens')
        .select([
          'id',
          'name',
          'kind',
          'canWrite',
          'spaceIds',
          'expiresAt',
          'lastUsedAt',
          'createdAt',
        ])
        .where('userId', '=', user.id)
        .where('workspaceId', '=', user.workspaceId)
        // Those of agents are on the screen of the agents.
        .where('agentId', 'is', null)
        .where('revokedAt', 'is', null)
    );
  }

  list(user: User) {
    return this.ownTokens(user).orderBy('id', 'desc').execute();
  }

  /** The only moment when the value of a token leaves the server. */
  async create(dto: CreateAccessTokenDto, user: User, sessionId = user.id) {
    const kind = dto.kind ?? 'mcp';
    if (kind === 'extensao' && (!dto.canWrite || dto.expiresInDays === null)) {
      throw new BadRequestException('An extension token writes and expires');
    }
    if (dto.canWrite || dto.expiresInDays === null) {
      await this.assertPassword(dto.password, user, sessionId);
    }
    if ((await this.list(user)).length >= MAX_ACTIVE_TOKENS) {
      throw new BadRequestException('Too many access tokens');
    }
    const spaceIds = dto.spaceIds ? [...new Set(dto.spaceIds)] : null;
    if (spaceIds) {
      const own = await this.spaceMemberRepo.getUserSpaceIds(user.id);
      if (!spaceIds.every((id) => own.includes(id))) {
        throw new BadRequestException('Space not found');
      }
    }
    const token = newToken(PREFIX);
    const { id } = await this.db
      .insertInto('dogyAccessTokens')
      .values({
        workspaceId: user.workspaceId,
        userId: user.id,
        name: dto.name.trim(),
        tokenHash: hashToken(token),
        kind,
        canWrite: dto.canWrite,
        spaceIds,
        expiresAt: dto.expiresInDays
          ? new Date(Date.now() + dto.expiresInDays * DAY_MS)
          : null,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    const saved = await this.ownTokens(user)
      .where('id', '=', id)
      .executeTakeFirstOrThrow();
    return { ...saved, token };
  }

  /** An open session is not enough for a token that writes or never ends. */
  async assertPassword(
    password: string | undefined,
    user: User,
    sessionId: string,
  ) {
    if (!password) throw new ForbiddenException('Confirme com a sua senha.');
    const isRight = await this.passwordLock.check(sessionId, async () => {
      const owner = await this.userRepo.findById(user.id, user.workspaceId, {
        includePassword: true,
      });
      return !!owner?.password && comparePasswordHash(password, owner.password);
    });
    if (!isRight) throw new ForbiddenException('Senha incorreta.');
  }

  async revoke(id: string, user: User) {
    const row = await this.db
      .updateTable('dogyAccessTokens')
      .set({ revokedAt: new Date() })
      .where('id', '=', id)
      .where('userId', '=', user.id)
      .where('workspaceId', '=', user.workspaceId)
      .where('revokedAt', 'is', null)
      .returning('id')
      .executeTakeFirst();
    if (!row) throw new NotFoundException('Access token not found');
  }

  async listUses(id: string, user: User) {
    const token = await this.ownTokens(user)
      .where('id', '=', id)
      .executeTakeFirst();
    if (!token) throw new NotFoundException('Access token not found');
    return this.db
      .selectFrom('dogyAccessTokenUses')
      .select(['id', 'action', 'outcome', 'createdAt'])
      .where('tokenId', '=', id)
      .orderBy('id', 'desc')
      .limit(50)
      .execute();
  }

  /**
   * Checks the token, its owner and the owner's spaces in the database on
   * every request, so a change of any of them is valid at once.
   */
  async authenticate(
    token: string | undefined,
    workspaceId: string | undefined,
    kind: TokenKind,
  ): Promise<TokenAccess | null> {
    if (!token || !workspaceId || !TOKEN_FORMAT.test(token)) return null;
    const row = await this.validTokens()
      .select(['id', 'userId', 'canWrite', 'spaceIds', 'agentId'])
      .where('tokenHash', '=', hashToken(token))
      .where('workspaceId', '=', workspaceId)
      .where('kind', '=', kind)
      .executeTakeFirst();
    if (!row) return null;
    const access = await this.accessOf(row, workspaceId);
    if (access) {
      await this.db
        .updateTable('dogyAccessTokens')
        .set({ lastUsedAt: new Date() })
        .where('id', '=', row.id)
        .execute();
    }
    return access;
  }

  /** The same access, checked again: a call that waits can outlive it. */
  async refreshAccess(access: TokenAccess): Promise<TokenAccess | null> {
    const row = await this.validTokens()
      .select(['id', 'userId', 'canWrite', 'spaceIds', 'agentId'])
      .where('id', '=', access.tokenId)
      .executeTakeFirst();
    return row ? this.accessOf(row, access.user.workspaceId) : null;
  }

  /** What the agent of a wake key reaches. The key itself opens nothing. */
  async accessByWakeKey(
    key: string | undefined,
    workspaceId: string | undefined,
  ): Promise<TokenAccess | null> {
    if (!key || !workspaceId || !/^dogy_wake_[\w-]{43}$/.test(key)) return null;
    const agent = await this.db
      .selectFrom('dogyAgents')
      .select(['id', 'ownerId'])
      .where('wakeHash', '=', hashToken(key))
      .where('workspaceId', '=', workspaceId)
      .executeTakeFirst();
    if (!agent) return null;
    return this.accessOf(
      {
        id: '',
        userId: agent.ownerId,
        canWrite: false,
        spaceIds: null,
        agentId: agent.id,
      },
      workspaceId,
      false,
    );
  }

  /** What an agent that Dogy itself runs reaches at this moment. */
  async accessOfAgent(agentId: string): Promise<TokenAccess | null> {
    const agent = await this.db
      .selectFrom('dogyAgents')
      .select(['id', 'ownerId', 'workspaceId'])
      .where('id', '=', agentId)
      .executeTakeFirst();
    if (!agent) return null;
    return this.accessOf(
      {
        id: '',
        userId: agent.ownerId,
        canWrite: false,
        spaceIds: null,
        agentId: agent.id,
      },
      agent.workspaceId,
    );
  }

  private validTokens() {
    return this.db
      .selectFrom('dogyAccessTokens')
      .where('revokedAt', 'is', null)
      .where((eb) =>
        eb.or([eb('expiresAt', 'is', null), eb('expiresAt', '>', new Date())]),
      );
  }

  private async accessOf(
    row: {
      id: string;
      userId: string;
      canWrite: boolean;
      spaceIds: string[] | null;
      agentId: string | null;
    },
    workspaceId: string,
    // Waiting in the background is not activity.
    isActivity = true,
  ): Promise<TokenAccess | null> {
    const user = await this.userRepo.findById(row.userId, workspaceId);
    if (!user || isUserDisabled(user)) return null;

    let { canWrite, spaceIds } = row;
    let agent: AgentAccess | undefined;
    if (row.agentId) {
      const saved = await this.db
        .updateTable('dogyAgents')
        .set(isActivity ? { lastSeenAt: new Date() } : { id: row.agentId })
        .where('id', '=', row.agentId)
        .where('ownerId', '=', user.id)
        .where('deletedAt', 'is', null)
        .returning([
          'id',
          'name',
          'canCreate',
          'canEdit',
          'spaceIds',
          'disabledAt',
        ])
        .executeTakeFirst();
      if (!saved) return null;
      if (saved.disabledAt) throw new AgentOffError();
      const { id, name, canCreate, canEdit } = saved;
      agent = { id, name, canCreate, canEdit };
      canWrite = canCreate || canEdit;
      spaceIds = saved.spaceIds;
    }

    const own = await this.spaceMemberRepo.getUserSpaceIds(user.id);
    return {
      tokenId: row.id,
      user,
      canWrite,
      spaceIds: [...new Set(own)].filter(
        (id) => !spaceIds || spaceIds.includes(id),
      ),
      ...(agent && { agent }),
    };
  }

  /** A computer that is turned off every day never reaches the interval. */
  async onApplicationBootstrap() {
    await this.deleteOldUses();
  }

  @Interval('dogy-token-uses-cleanup', DAY_MS)
  async deleteOldUses() {
    try {
      await this.db
        .deleteFrom('dogyAccessTokenUses')
        .where('createdAt', '<', new Date(Date.now() - USES_KEPT_DAYS * DAY_MS))
        .execute();
    } catch (err) {
      this.logger.error('Could not delete old token uses', err);
    }
  }

  /** Keeps which tool ran and when, not what was read or written. */
  async recordUse(
    { tokenId, agent }: Pick<TokenAccess, 'tokenId' | 'agent'>,
    action: string,
    outcome: UseOutcome,
  ) {
    try {
      await this.db
        .insertInto('dogyAccessTokenUses')
        .values({
          tokenId: tokenId || null,
          agentId: tokenId ? null : agent.id,
          action,
          outcome,
        })
        .execute();
    } catch (err) {
      this.logger.error(
        `Could not record the use of ${tokenId || agent?.id}`,
        err,
      );
    }
  }
}
