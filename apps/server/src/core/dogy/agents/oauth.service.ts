import { BadRequestException, Injectable } from '@nestjs/common';
import { RedisService } from '@nestjs-labs/nestjs-ioredis';
import { createHash, createHmac } from 'crypto';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@dogy/db/types/kysely.types';
import { User } from '@dogy/db/types/entity.types';
import { UserRepo } from '@dogy/db/repos/user/user.repo';
import { isUserDisabled } from '../../../common/helpers';
import { EnvironmentService } from '../../../integrations/environment/environment.service';
import {
  AccessTokenService,
  hashToken,
  newToken,
} from '../access-token/access-token.service';
import { DogyService } from '../dogy.service';
import { ApproveSignInDto, PROGRAMS, SignInRequestDto } from './agents.dto';
import { AgentsService } from './agents.service';
import {
  isAllowedRedirect,
  isSameRedirect,
  issueClientId,
  OauthClient,
  readClientId,
  redirectPlace,
} from './oauth-client';

const CODE_SECONDS = 120;
const ACCESS_SECONDS = 60 * 60;
const REFRESH_MS = 90 * 24 * 60 * 60 * 1000;
/** Two windows of the same program can renew at the same time. */
const RENEW_AGAIN_MS = 60_000;

/** An error in the words of the OAuth standard, for the program. */
export class OauthError extends Error {
  constructor(
    readonly code:
      | 'invalid_request'
      | 'invalid_client'
      | 'invalid_grant'
      | 'invalid_target'
      | 'invalid_redirect_uri'
      | 'unsupported_grant_type'
      | 'unsupported_response_type',
    message: string,
  ) {
    super(message);
  }
}

interface SavedCode {
  agentId: string;
  workspaceId: string;
  clientIdHash: string;
  redirectUri: string;
  codeChallenge: string;
}

export interface TokenRequest {
  grant_type?: string;
  code?: string;
  redirect_uri?: string;
  client_id?: string;
  code_verifier?: string;
  refresh_token?: string;
  resource?: string;
}

function programOf(name: string): (typeof PROGRAMS)[number] {
  if (/claude/i.test(name)) return 'claude-code';
  if (/codex/i.test(name)) return 'codex';
  if (/cursor/i.test(name)) return 'cursor';
  return 'outro';
}

/**
 * The sign-in of the MCP standard: the program opens the browser, the person
 * approves on a screen of this Dogy, and no token is copied by hand.
 */
@Injectable()
export class OauthService {
  /** Derived, so that a leak of one signature says nothing of the secret. */
  private readonly key: Buffer;
  readonly issuer: string;
  readonly resource: string;
  /** Sites that may receive a code, besides this computer. */
  private readonly returnAddresses: string[];

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly userRepo: UserRepo,
    private readonly agents: AgentsService,
    private readonly tokens: AccessTokenService,
    private readonly dogy: DogyService,
    private readonly redis: RedisService,
    environment: EnvironmentService,
  ) {
    this.key = createHmac('sha256', environment.getAppSecret())
      .update('dogy:oauth:v1')
      .digest();
    this.issuer = environment.getAppUrl();
    this.resource = `${this.issuer}/mcp`;
    this.returnAddresses = environment.getMcpReturnAddresses();
  }

  resourceMetadata() {
    return {
      resource: this.resource,
      authorization_servers: [this.issuer],
      bearer_methods_supported: ['header'],
      scopes_supported: ['dogy'],
      resource_name: 'Dogy',
    };
  }

  serverMetadata() {
    return {
      issuer: this.issuer,
      authorization_endpoint: `${this.issuer}/oauth/authorize`,
      token_endpoint: `${this.issuer}/oauth/token`,
      registration_endpoint: `${this.issuer}/oauth/register`,
      response_types_supported: ['code'],
      response_modes_supported: ['query'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      token_endpoint_auth_methods_supported: ['none'],
      code_challenge_methods_supported: ['S256'],
      authorization_response_iss_parameter_supported: true,
      scopes_supported: ['dogy'],
    };
  }

  register(body: any) {
    const issued = issueClientId(
      { name: body?.client_name, redirectUris: body?.redirect_uris },
      this.key,
      this.returnAddresses,
    );
    if (!issued) {
      throw new OauthError(
        'invalid_redirect_uri',
        'Use up to 10 redirect_uris on this computer (http://127.0.0.1). An administrator can allow an https address in MCP_RETURN_ADDRESSES.',
      );
    }
    return {
      client_id: issued.clientId,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_name: issued.client.name,
      redirect_uris: issued.client.redirectUris,
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    };
  }

  /** What the program asked, checked. No error goes to its address. */
  checkRequest(request: SignInRequestDto): OauthClient {
    const client = readClientId(request.clientId, this.key);
    if (!client) {
      throw new OauthError(
        'invalid_client',
        'Este Dogy não conhece o programa que pediu a conexão. Apague a conexão nele e conecte de novo.',
      );
    }
    if (!isAllowedRedirect(request.redirectUri, this.returnAddresses)) {
      throw new OauthError(
        'invalid_redirect_uri',
        'Este Dogy só entrega o acesso a um programa deste computador. Quem administra pode liberar outro endereço em MCP_RETURN_ADDRESSES.',
      );
    }
    if (
      !client.redirectUris.some((uri) =>
        isSameRedirect(uri, request.redirectUri),
      )
    ) {
      throw new OauthError(
        'invalid_redirect_uri',
        'O endereço de volta não é o que o programa registrou.',
      );
    }
    if (!/^[\w-]{43}$/.test(request.codeChallenge ?? '')) {
      throw new OauthError(
        'invalid_request',
        'O programa não mandou a proteção PKCE (S256).',
      );
    }
    this.checkResource(request.resource);
    return client;
  }

  private checkResource(resource?: string) {
    if (resource && resource.replace(/\/+$/, '') !== this.resource) {
      throw new OauthError(
        'invalid_target',
        `O programa pediu acesso a outro endereço. O deste Dogy é ${this.resource}`,
      );
    }
  }

  /** For the screen where the person approves. */
  async describe(dto: SignInRequestDto, user: User) {
    const client = this.check(dto);
    const [own, spaces] = await Promise.all([
      this.agents.listOwn(user),
      this.dogy.listMySpaces(user),
    ]);
    const program = programOf(client.name);
    return {
      programName: client.name,
      program,
      ...redirectPlace(dto.redirectUri),
      suggestedName: await this.agents.freeName(
        {
          'claude-code': 'Claude',
          codex: 'Codex',
          cursor: 'Cursor',
          outro: 'Agente',
        }[program],
        user,
      ),
      agents: own,
      spaces,
    };
  }

  /** The same check, with an error that the screen shows. */
  private check(dto: SignInRequestDto) {
    try {
      return this.checkRequest(dto);
    } catch (err) {
      if (err instanceof OauthError) throw new BadRequestException(err.message);
      throw err;
    }
  }

  async approve(dto: ApproveSignInDto, user: User, sessionId: string) {
    const client = this.check(dto);
    // The access leaves this computer: a click alone is not enough.
    if (redirectPlace(dto.redirectUri).isExternal) {
      await this.tokens.assertPassword(dto.password, user, sessionId);
    }
    let agent: { id: string };
    if (dto.agentId) {
      const own = await this.agents.findOwn(dto.agentId, user);
      if (own.disabledAt) {
        throw new BadRequestException(
          'Este agente está desligado. Religue em Configurações, Agentes, ou crie outro.',
        );
      }
      if (own.canCreate || own.canEdit) {
        await this.tokens.assertPassword(dto.password, user, sessionId);
      }
      agent = own;
    } else {
      if (!dto.name) throw new BadRequestException('Dê um nome ao agente.');
      agent = await this.agents.create(
        {
          name: dto.name,
          program: programOf(client.name),
          canCreate: dto.canCreate ?? false,
          canEdit: dto.canEdit ?? false,
          spaceIds: dto.spaceIds,
          password: dto.password,
        },
        user,
        sessionId,
      );
    }

    const code = newToken('');
    const saved: SavedCode = {
      agentId: agent.id,
      workspaceId: user.workspaceId,
      clientIdHash: hashToken(dto.clientId),
      redirectUri: dto.redirectUri,
      codeChallenge: dto.codeChallenge,
    };
    await this.redis
      .getOrThrow()
      .set(this.codeKey(code), JSON.stringify(saved), 'EX', CODE_SECONDS);
    return { agentId: agent.id, redirectTo: this.answer(dto, { code }) };
  }

  deny(dto: SignInRequestDto) {
    this.check(dto);
    return { redirectTo: this.answer(dto, { error: 'access_denied' }) };
  }

  private answer(dto: SignInRequestDto, values: Record<string, string>) {
    const url = new URL(dto.redirectUri);
    for (const [name, value] of Object.entries({
      ...values,
      ...(dto.state && { state: dto.state }),
      iss: this.issuer,
    })) {
      url.searchParams.set(name, value);
    }
    return url.href;
  }

  private codeKey(code: string) {
    return `dogy:oauth:code:${hashToken(code)}`;
  }

  async token(request: TokenRequest, workspaceId: string) {
    const text = (value: unknown) => (typeof value === 'string' ? value : '');
    if (!readClientId(request.client_id, this.key)) {
      throw new OauthError('invalid_client', 'Unknown client.');
    }
    this.checkResource(text(request.resource));
    const clientIdHash = hashToken(request.client_id);
    if (request.grant_type === 'authorization_code') {
      return this.useCode(
        text(request.code),
        {
          clientIdHash,
          redirectUri: text(request.redirect_uri),
          verifier: text(request.code_verifier),
        },
        workspaceId,
      );
    }
    if (request.grant_type === 'refresh_token') {
      return this.renew(text(request.refresh_token), clientIdHash, workspaceId);
    }
    throw new OauthError('unsupported_grant_type', 'Unknown grant type.');
  }

  private async useCode(
    code: string,
    given: { clientIdHash: string; redirectUri: string; verifier: string },
    workspaceId: string,
  ) {
    const refuse = () =>
      new OauthError('invalid_grant', 'The code is not valid anymore.');
    // Read and deleted together: a code works once.
    const [[, value]] = await this.redis
      .getOrThrow()
      .multi()
      .get(this.codeKey(code))
      .del(this.codeKey(code))
      .exec();
    if (!value) throw refuse();
    const saved: SavedCode = JSON.parse(value as string);
    const challenge = createHash('sha256')
      .update(given.verifier)
      .digest('base64url');
    if (
      saved.workspaceId !== workspaceId ||
      saved.clientIdHash !== given.clientIdHash ||
      saved.redirectUri !== given.redirectUri ||
      saved.codeChallenge !== challenge
    ) {
      throw refuse();
    }
    const agent = await this.agents.findActive(saved.agentId);
    if (!agent || !(await this.isActive(agent.ownerId, workspaceId))) {
      throw refuse();
    }
    const access = newToken('dogy_oat_');
    const refresh = newToken('dogy_ort_');
    await this.agents.replaceConnection(agent, {
      ...this.saved(access, refresh),
      clientIdHash: given.clientIdHash,
    });
    return this.issued(access, refresh, ACCESS_SECONDS);
  }

  private async isActive(userId: string, workspaceId: string) {
    const user = await this.userRepo.findById(userId, workspaceId);
    return !!user && !isUserDisabled(user);
  }

  private saved(access: string, refresh: string) {
    return {
      tokenHash: hashToken(access),
      refreshHash: hashToken(refresh),
      expiresAt: new Date(Date.now() + ACCESS_SECONDS * 1000),
      refreshExpiresAt: new Date(Date.now() + REFRESH_MS),
    };
  }

  private issued(access: string, refresh: string, seconds: number) {
    return {
      access_token: access,
      token_type: 'Bearer',
      expires_in: seconds,
      refresh_token: refresh,
      scope: 'dogy',
    };
  }

  /**
   * The next pair comes from the old token and a key of this server. When two
   * windows renew at once, both get the same pair and neither is cut off.
   */
  private next(prefix: string, refresh: string) {
    return (
      prefix +
      createHmac('sha256', this.key)
        .update(`${prefix}:${refresh}`)
        .digest('base64url')
    );
  }

  private async renew(
    refresh: string,
    clientIdHash: string,
    workspaceId: string,
  ) {
    const refuse = () =>
      new OauthError('invalid_grant', 'Sign in again: the connection ended.');
    const hash = hashToken(refresh);
    const nextAccess = this.next('dogy_oat_', refresh);
    const nextRefresh = this.next('dogy_ort_', refresh);

    const owner = await this.db
      .selectFrom('dogyAccessTokens')
      .select(['userId'])
      .where((eb) =>
        eb.or([
          eb('refreshHash', '=', hash),
          eb('previousRefreshHash', '=', hash),
        ]),
      )
      .where('clientIdHash', '=', clientIdHash)
      .where('workspaceId', '=', workspaceId)
      .where('revokedAt', 'is', null)
      .executeTakeFirst();
    if (!owner || !(await this.isActive(owner.userId, workspaceId))) {
      throw refuse();
    }

    const renewed = await this.db
      .updateTable('dogyAccessTokens')
      .set({
        ...this.saved(nextAccess, nextRefresh),
        previousRefreshHash: hash,
        refreshedAt: new Date(),
      })
      .where('refreshHash', '=', hash)
      .where('clientIdHash', '=', clientIdHash)
      .where('revokedAt', 'is', null)
      .where('refreshExpiresAt', '>', new Date())
      .returning('id')
      .executeTakeFirst();
    if (renewed) return this.issued(nextAccess, nextRefresh, ACCESS_SECONDS);

    const used = await this.db
      .selectFrom('dogyAccessTokens')
      .select(['id', 'refreshedAt', 'expiresAt'])
      .where('previousRefreshHash', '=', hash)
      .where('clientIdHash', '=', clientIdHash)
      .where('revokedAt', 'is', null)
      .executeTakeFirst();
    if (!used) throw refuse();
    if (Date.now() - used.refreshedAt.getTime() < RENEW_AGAIN_MS) {
      const seconds = Math.floor(
        (used.expiresAt.getTime() - Date.now()) / 1000,
      );
      return this.issued(nextAccess, nextRefresh, seconds);
    }
    // An old token that comes back may be a stolen one: the connection ends.
    await this.db
      .updateTable('dogyAccessTokens')
      .set({ revokedAt: new Date() })
      .where('id', '=', used.id)
      .execute();
    throw refuse();
  }
}
