import { ChildProcess } from 'child_process';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  OnModuleDestroy,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { ClaudeLogin, DogyEngineSettings } from '@dogy/db/types/dogy.types';
import { KyselyDB } from '@dogy/db/types/kysely.types';
import { User } from '@dogy/db/types/entity.types';
import { UserRole } from '../../../common/helpers/types/permission';
import {
  EncryptionPurpose,
  EncryptionService,
} from '../../../integrations/encryption/encryption.service';
import {
  accountDir,
  Credential,
  isInstalled,
  readLogin,
  startLogin,
  startLogout,
} from './claude';

const LOGIN_GOOD_MS = 10 * 60 * 1000;
const LOGIN_BAD_MS = 20 * 1000;
/** For the person to sign in and approve in the browser. */
const CONNECT_MS = 5 * 60 * 1000;

/**
 * Which Claude account pays for the agents of one person. The login of this
 * computer serves only the person named in .env: Anthropic does not let a plan
 * serve other people. Everybody else uses a key of their own.
 */
@Injectable()
export class EngineSettingsService implements OnModuleDestroy {
  private readonly logger = new Logger(EngineSettingsService.name);
  private connecting: ChildProcess | null = null;
  private connectFailed = false;
  private login: {
    from: ClaudeLogin;
    until: number;
    value: ReturnType<typeof readLogin>;
  } | null = null;

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly encryption: EncryptionService,
  ) {}

  onModuleDestroy() {
    this.connecting?.kill();
  }

  private canUseLogin(userId: string) {
    const allowed = process.env.DOGY_MOTOR_LOGIN_LOCAL?.trim().toLowerCase();
    return !!allowed && allowed === userId;
  }

  private find(userId: string) {
    return this.db
      .selectFrom('dogyEngineSettings')
      .selectAll()
      .where('userId', '=', userId)
      .executeTakeFirst();
  }

  /** Asked at most once at a time: each question starts a program. */
  private readLogin(from: ClaudeLogin, again = false) {
    if (from === 'nenhum') return null;
    if (again || this.login?.from !== from || this.login.until < Date.now()) {
      const login = {
        from,
        until: Date.now() + LOGIN_BAD_MS,
        value: readLogin(from === 'dogy' ? accountDir() : undefined).catch(
          (err) => {
            this.logger.warn(`Could not read the Claude login: ${err?.name}`);
            return null;
          },
        ),
      };
      this.login = login;
      void login.value.then((value) => {
        if (value) login.until = Date.now() + LOGIN_GOOD_MS;
      });
    }
    return this.login.value;
  }

  /** For the screen. Never the key, and never the e-mail of the account. */
  async status(user: User, again = false) {
    const row = await this.find(user.id);
    const installed = isInstalled();
    const canUseLogin = this.canUseLogin(user.id);
    const login =
      installed && canUseLogin
        ? await this.readLogin(row?.login ?? 'pc', again)
        : null;
    const limitedUntil =
      row?.limitedUntil > new Date() ? row.limitedUntil : null;
    return {
      isInstalled: installed,
      enabled: row?.enabled ?? true,
      account: canUseLogin ? ('login' as const) : ('chave' as const),
      login: row?.login ?? 'pc',
      plan: login?.plan ?? null,
      isConnecting: canUseLogin && !!this.connecting,
      connectFailed: canUseLogin && this.connectFailed,
      hasKey: !!row?.apiKey,
      keySavedAt: row?.apiKeySavedAt ?? null,
      isConnected: canUseLogin ? !!login : !!row?.apiKey,
      limitedUntil,
      // The owner of the installation can turn on the login of the computer.
      loginLine:
        !canUseLogin && user.role === UserRole.OWNER
          ? `DOGY_MOTOR_LOGIN_LOCAL=${user.id}`
          : null,
    };
  }

  async isEnabled(userId: string) {
    return (await this.find(userId))?.enabled ?? true;
  }

  async limitedUntil(userId: string) {
    const until = (await this.find(userId))?.limitedUntil;
    return until > new Date() ? until : null;
  }

  usesLogin(userId: string) {
    return this.canUseLogin(userId);
  }

  async credentialOf(userId: string): Promise<Credential | null> {
    if (!isInstalled()) return null;
    const row = await this.find(userId);
    if (this.canUseLogin(userId)) {
      const from = row?.login ?? 'pc';
      if (!(await this.readLogin(from))) return null;
      return {
        kind: 'login',
        dir: from === 'dogy' ? accountDir() : undefined,
      };
    }
    return row?.apiKey
      ? {
          kind: 'chave',
          key: this.encryption.decrypt(
            row.apiKey,
            EncryptionPurpose.ANTHROPIC_KEYS,
          ),
        }
      : null;
  }

  /** The login failed in a session: look at it again next time. */
  forgetLogin() {
    this.login = null;
  }

  private async save(
    user: Pick<User, 'id' | 'workspaceId'>,
    values: Partial<
      Pick<DogyEngineSettings, 'apiKey'> & {
        enabled: boolean;
        apiKeySavedAt: Date | null;
        limitedUntil: Date | null;
        login: ClaudeLogin;
      }
    >,
  ) {
    const set = { ...values, updatedAt: new Date() };
    await this.db
      .insertInto('dogyEngineSettings')
      .values({ userId: user.id, workspaceId: user.workspaceId, ...set })
      .onConflict((oc) => oc.column('userId').doUpdateSet(set))
      .execute();
  }

  setEnabled(user: User, enabled: boolean) {
    return this.save(user, { enabled });
  }

  setLimited(user: User, limitedUntil: Date) {
    return this.save(user, { limitedUntil });
  }

  private assertLogin(user: User) {
    if (!this.canUseLogin(user.id)) {
      throw new ForbiddenException(
        'O login do Claude vale só para o dono deste computador. Use a sua chave de API.',
      );
    }
    if (!isInstalled()) {
      throw new BadRequestException('O motor ainda não foi instalado.');
    }
  }

  /**
   * The button "Conectar com Claude": the official program opens the page of
   * Anthropic in the browser of this computer, and keeps the account itself.
   */
  connect(user: User) {
    this.assertLogin(user);
    if (this.connecting) return;
    this.connectFailed = false;
    const program = startLogin();
    this.connecting = program;
    const timer = setTimeout(() => program.kill(), CONNECT_MS);
    const finish = async (isOk: boolean) => {
      clearTimeout(timer);
      // Cancelled, or already finished.
      if (this.connecting !== program) return;
      try {
        if (isOk) await this.useLogin(user, 'dogy');
      } catch (err: any) {
        this.logger.error(`Could not keep the Claude login: ${err?.name}`);
        isOk = false;
      }
      if (this.connecting !== program) return;
      this.connecting = null;
      this.connectFailed = !isOk;
    };
    program.once('error', () => void finish(false));
    program.once('exit', (code) => void finish(code === 0));
  }

  cancelConnect(user: User) {
    this.assertLogin(user);
    const program = this.connecting;
    this.connecting = null;
    this.connectFailed = false;
    program?.kill();
  }

  /** 'pc' is the login that Claude Code already has in this computer. */
  async useLogin(user: User, login: ClaudeLogin) {
    this.assertLogin(user);
    await this.save(user, { login, limitedUntil: null });
    this.login = null;
  }

  /** Dogy stops using the account. The Claude Code of the computer stays. */
  async disconnect(user: User) {
    this.cancelConnect(user);
    // From here on no session starts, even if the program fails to sign out.
    const wasOwn = (await this.find(user.id))?.login === 'dogy';
    await this.useLogin(user, 'nenhum');
    if (!wasOwn) return;
    const isOut = await new Promise<boolean>((done) => {
      const program = startLogout();
      const timer = setTimeout(() => program.kill(), 20_000);
      program.once('error', () => done(false));
      program.once('exit', (code) => {
        clearTimeout(timer);
        done(code === 0);
      });
    });
    if (!isOut) {
      this.logger.warn('The Claude program could not sign out');
      throw new BadRequestException(
        'O Dogy parou de usar a conta, mas o programa da Anthropic não confirmou a saída. Conecte e desconecte de novo.',
      );
    }
  }

  async saveKey(user: User, value: string) {
    const key = value.trim();
    if (!/^sk-ant-[\w-]{20,}$/.test(key)) {
      throw new BadRequestException(
        'Esta chave não parece completa. A da Anthropic começa com sk-ant-.',
      );
    }
    await this.save(user, {
      apiKey: this.encryption.encrypt(key, EncryptionPurpose.ANTHROPIC_KEYS),
      apiKeySavedAt: new Date(),
      limitedUntil: null,
    });
  }

  removeKey(user: User) {
    return this.save(user, { apiKey: null, apiKeySavedAt: null });
  }
}
