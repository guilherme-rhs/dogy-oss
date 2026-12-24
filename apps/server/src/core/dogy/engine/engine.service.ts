import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { Interval } from '@nestjs/schedule';
import { Selectable, sql } from 'kysely';
import { InjectKysely } from 'nestjs-kysely';
import {
  DogyAgentRuns,
  RefType,
  RoomRef,
  RunError,
} from '@dogy/db/types/dogy.types';
import { User } from '@dogy/db/types/entity.types';
import { KyselyDB } from '@dogy/db/types/kysely.types';
import {
  AccessTokenService,
  AgentOffError,
  TokenAccess,
} from '../access-token/access-token.service';
import { AgentsService } from '../agents/agents.service';
import { DogyTool, McpToolsService } from '../mcp/mcp-tools.service';
import { MAX_BODY, MAX_REFS } from '../room/room.dto';
import { AGENTS_CALLED, AgentsCalled, RoomService } from '../room/room.service';
import { RoomToolsService } from '../room/room-tools.service';
import { runSession } from './claude';
import { EngineSettingsService } from './engine-settings.service';
import { systemPrompt, userPrompt } from './prompt';

const SECOND = 1000;
const DAY_MS = 24 * 60 * 60 * SECOND;
/** Of this server, so that a small computer stays usable. */
const MAX_SESSIONS = 2;
const MAX_WAITING = 10;
const TIMEOUT_MS = 5 * 60 * SECOND;
const BEAT_MS = 30 * SECOND;
const LOST_MS = 90 * SECOND;
/** After the plan opens again. */
const AFTER_LIMIT_MS = 30 * SECOND;
const MESSAGES_BEFORE = 15;
const STATS_DAYS = 30;

// The engine itself shows the sign, waits and writes the answer.
const NOT_FOR_ENGINE = [
  'esperar_mencao',
  'sinalizar_trabalhando',
  'escrever_na_sala',
];
/** What was created is cited in the answer, one click away. */
const CREATED: Record<string, RefType> = {
  criar_tarefa: 'task',
  criar_pagina: 'doc',
  criar_reuniao: 'meeting',
};

type Run = Selectable<DogyAgentRuns>;
type Stop = 'tempo' | 'parado' | 'desligando';

interface Session {
  abort: AbortController;
  ownerId: string | null;
  why: Stop | null;
}

const ANSWERS: Record<Exclude<RunError, 'limite'>, string> = {
  conta:
    'Não consegui usar a conta Claude. O meu dono confere em Configurações, Agentes, e depois me marca de novo.',
  tempo:
    'Parei: o trabalho passou de 5 minutos. Confira o que já foi feito e me marque de novo com um pedido menor.',
  voltas:
    'Parei: o pedido precisou de passos demais. Confira o que já foi feito e me marque de novo com um pedido menor.',
  interrompido:
    'Parei no meio porque o Dogy reiniciou. Confira o que já foi feito e me marque de novo.',
  falha: 'Não consegui terminar agora. Me marque de novo daqui a pouco.',
};

const zoneOf = (user: Pick<User, 'timezone'>) => {
  try {
    new Intl.DateTimeFormat('pt-BR', { timeZone: user.timezone });
    return user.timezone || undefined;
  } catch {
    return undefined;
  }
};

/** "às 18:30", with the day when it is not today. */
export function clock(
  at: Date,
  user: Pick<User, 'timezone'>,
  now = new Date(),
) {
  const timeZone = zoneOf(user);
  const day = (date: Date) =>
    date.toLocaleDateString('pt-BR', {
      timeZone,
      day: '2-digit',
      month: '2-digit',
    });
  const time = at.toLocaleTimeString('pt-BR', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
  });
  return day(at) === day(now) ? `às ${time}` : `em ${day(at)} às ${time}`;
}

/**
 * Runs the agents that live inside Dogy. A mention by the owner becomes a row,
 * the rows are worked on one at a time for each agent, and a session of Claude
 * with nothing but the tools of Dogy writes the answer.
 */
@Injectable()
export class EngineService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(EngineService.name);
  private readonly sessions = new Map<string, Session>();
  private filling: Promise<void> | null = null;
  private isStopping = false;

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly tokens: AccessTokenService,
    private readonly agents: AgentsService,
    private readonly tools: McpToolsService,
    private readonly room: RoomService,
    private readonly roomTools: RoomToolsService,
    private readonly settings: EngineSettingsService,
  ) {}

  onApplicationBootstrap() {
    void this.tick();
  }

  onModuleDestroy() {
    this.isStopping = true;
    for (const session of this.sessions.values()) {
      this.stop(session, 'desligando');
    }
  }

  private stop(session: Session, why: Stop) {
    session.why ??= why;
    session.abort.abort();
  }

  // Calls

  @OnEvent(AGENTS_CALLED)
  async onCalled({ spaceId, messageId, agentIds, userId }: AgentsCalled) {
    // Another agent never gives orders to this one.
    if (!userId) return;
    try {
      const agents = await this.db
        .selectFrom('dogyAgents')
        .select(['id', 'ownerId'])
        .where('id', 'in', agentIds)
        .where('runsIn', '=', 'interno')
        .execute();
      for (const { id, ownerId } of agents) {
        if (ownerId !== userId) {
          await this.refuse(
            id,
            spaceId,
            'Só atendo pedidos de quem me criou. Peça para essa pessoa me marcar.',
          );
        } else if (await this.isFull(id)) {
          await this.refuse(
            id,
            spaceId,
            `Já tenho ${MAX_WAITING} pedidos na fila. Me marque de novo depois que eu responder.`,
          );
        } else {
          await this.db
            .insertInto('dogyAgentRuns')
            .values({ agentId: id, spaceId, messageId })
            .onConflict((oc) => oc.doNothing())
            .execute();
        }
      }
      if (agents.length) await this.fill();
    } catch (err) {
      this.logger.error(`Could not take the call ${messageId}`, err);
    }
  }

  private async isFull(agentId: string) {
    const { count } = await this.db
      .selectFrom('dogyAgentRuns')
      .select(sql<number>`count(*)::int`.as('count'))
      .where('agentId', '=', agentId)
      .where('state', 'in', ['fila', 'espera'])
      .executeTakeFirstOrThrow();
    return count >= MAX_WAITING;
  }

  /** Says it once: a person who insists does not fill the room. */
  private async refuse(agentId: string, spaceId: string, body: string) {
    const access = await this.accessNow(agentId, spaceId);
    if (!access) return;
    const last = await this.db
      .selectFrom('dogyRoomMessages')
      .select('body')
      .where('spaceId', '=', spaceId)
      .where('agentId', '=', agentId)
      .where('createdAt', '>', new Date(Date.now() - 10 * 60 * SECOND))
      .orderBy('id', 'desc')
      .limit(1)
      .executeTakeFirst();
    if (last?.body !== body) await this.say(access, spaceId, body);
  }

  // The queue

  @Interval('dogy-engine', 15 * SECOND)
  async tick() {
    try {
      await this.answerForLost();
      await this.fill();
    } catch (err) {
      this.logger.error('Could not look at the queue of the agents', err);
    }
  }

  /** The server stopped in the middle of these. They do not run twice. */
  private async answerForLost() {
    const lost = await this.db
      .updateTable('dogyAgentRuns')
      .set({
        state: 'erro',
        error: 'interrompido',
        finishedAt: sql`beat_at`,
      })
      .where('state', '=', 'rodando')
      .where('beatAt', '<', new Date(Date.now() - LOST_MS))
      .returningAll()
      .execute();
    for (const { agentId, spaceId } of lost) {
      const access = await this.accessNow(agentId, spaceId);
      if (access) await this.say(access, spaceId, ANSWERS.interrompido);
    }
  }

  /** Starts sessions until there is no place, or no work. */
  private async fill() {
    // One at a time, and the next one sees what was added meanwhile.
    const before = this.filling;
    const filling = (async () => {
      await before?.catch(() => {});
      while (!this.isStopping && this.sessions.size < MAX_SESSIONS) {
        const run = await this.claim();
        if (!run) return;
        const session: Session = {
          abort: new AbortController(),
          ownerId: null,
          why: null,
        };
        this.sessions.set(run.id, session);
        void this.work(run, session).finally(() => {
          this.sessions.delete(run.id);
          void this.tick();
        });
      }
    })();
    this.filling = filling;
    try {
      await filling;
    } finally {
      if (this.filling === filling) this.filling = null;
    }
  }

  private async claim(): Promise<Run | null> {
    try {
      const { rows } = await sql<Run>`
        update dogy_agent_runs set
          state = 'rodando', error = null, tries = tries + 1, run_after = null,
          started_at = now(), beat_at = now()
        where id = (
          select run.id from dogy_agent_runs run
          where (run.state = 'fila'
              or (run.state = 'espera' and run.run_after <= now()))
            and not exists (
              select 1 from dogy_agent_runs other
              where other.agent_id = run.agent_id and other.state = 'rodando'
            )
          order by run.id limit 1
          for update skip locked
        )
        returning *
      `.execute(this.db);
      return rows[0] ?? null;
    } catch (err: any) {
      // Another server took one of the same agent at the same moment.
      if (err?.code === '23505') return null;
      throw err;
    }
  }

  private async close(
    run: Run,
    state: 'feito' | 'erro' | 'cancelado',
    error: RunError | null = null,
    turns = 0,
  ) {
    await this.db
      .updateTable('dogyAgentRuns')
      .set({ state, error, turns, finishedAt: new Date() })
      .where('id', '=', run.id)
      .where('state', '=', 'rodando')
      .execute();
  }

  // One call

  /** Null when the agent is off or gone, or left the space. */
  private async accessNow(agentId: string, spaceId: string) {
    try {
      const access = await this.tokens.accessOfAgent(agentId);
      return access?.spaceIds.includes(spaceId) ? access : null;
    } catch (err) {
      if (err instanceof AgentOffError) return null;
      throw err;
    }
  }

  private async say(
    access: TokenAccess,
    spaceId: string,
    text: string,
    refs: RoomRef[] = [],
  ) {
    const body =
      text.length > MAX_BODY ? `${text.slice(0, MAX_BODY - 1)}…` : text;
    const send = (cited: RoomRef[]) =>
      this.room.send({ user: access.user, agent: access.agent }, spaceId, {
        body,
        refs: cited,
      });
    try {
      // An item that was removed meanwhile must not stop the answer.
      await (refs.length ? send(refs).catch(() => send([])) : send([]));
      return true;
    } catch (err: any) {
      this.logger.warn(`An agent could not write in the room: ${err?.name}`);
      return false;
    }
  }

  private async work(run: Run, session: Session) {
    const { agentId, spaceId } = run;
    let access: TokenAccess | null = null;
    let timer: NodeJS.Timeout;
    let beat: NodeJS.Timeout;
    try {
      access = await this.accessNow(agentId, spaceId);
      const message = await this.db
        .selectFrom('dogyRoomMessages')
        .select(['userId', 'byAgent', 'deletedAt'])
        .where('id', '=', run.messageId)
        .executeTakeFirst();
      // The agent may have a new place since the call.
      const { runsIn } = await this.db
        .selectFrom('dogyAgents')
        .select('runsIn')
        .where('id', '=', agentId)
        .executeTakeFirstOrThrow();
      if (
        !access ||
        runsIn !== 'interno' ||
        !message ||
        message.deletedAt ||
        message.byAgent ||
        message.userId !== access.user.id
      ) {
        return await this.close(run, 'cancelado');
      }
      const { user } = access;
      session.ownerId = user.id;
      if (!(await this.settings.isEnabled(user.id))) {
        await this.close(run, 'cancelado');
        await this.say(
          access,
          spaceId,
          'O motor dos agentes está desligado. Ligue em Configurações, Agentes, e me marque de novo.',
        );
        return;
      }
      const limitedUntil = await this.settings.limitedUntil(user.id);
      if (limitedUntil) {
        return await this.onLimit(run, access, limitedUntil, false, 0);
      }

      await this.room.markSeen(agentId, { messageIds: [run.messageId] });
      await this.room.setWorking(
        { user, agent: access.agent },
        spaceId,
        true,
        '',
      );
      const credential = await this.settings.credentialOf(user.id);
      if (!credential) return await this.fail(run, access, 'conta', 0);
      const briefing = await this.roomTools.briefing(
        access,
        run.messageId,
        MESSAGES_BEFORE,
      );
      if (!briefing || session.abort.signal.aborted) {
        return await this.onStop(run, access, session, 0);
      }

      timer = setTimeout(() => this.stop(session, 'tempo'), TIMEOUT_MS);
      beat = setInterval(() => void this.beat(run, session), BEAT_MS);
      const { tools, done } = this.toolsFor(run, access, session);
      const end = await runSession({
        credential,
        system: systemPrompt(briefing, user.name ?? 'quem criou você'),
        prompt: userPrompt(
          briefing,
          new Date().toLocaleString('pt-BR', {
            timeZone: zoneOf(user),
            dateStyle: 'full',
            timeStyle: 'short',
          }),
        ),
        tools,
        abortController: session.abort,
      });
      if (session.why) {
        return await this.onStop(run, access, session, end.turns);
      }
      if (end.kind === 'limite') {
        return await this.onLimit(
          run,
          access,
          end.resetsAt,
          done.changed,
          end.turns,
        );
      }
      if (end.kind !== 'feito') {
        this.logger.warn(
          `Run ${run.id} ended: ${end.kind} ${end.reason ?? ''}`,
        );
        if (end.kind === 'conta') this.settings.forgetLogin();
        return await this.fail(run, access, end.kind, end.turns);
      }
      // The owner may have turned it off while it was thinking.
      access = await this.accessNow(agentId, spaceId);
      if (!access) return await this.close(run, 'cancelado', null, end.turns);
      const isSaid = await this.say(
        access,
        spaceId,
        end.text.trim() || 'Pronto.',
        done.refs.slice(0, MAX_REFS),
      );
      await this.close(
        run,
        isSaid ? 'feito' : 'erro',
        isSaid ? null : 'falha',
        end.turns,
      );
    } catch (err: any) {
      if (session.why && access) {
        return await this.onStop(run, access, session, 0);
      }
      // Only the kind of error: the message may quote content.
      this.logger.error(
        `Run ${run.id} failed: ${err?.name} ${err?.code ?? ''}`,
      );
      if (access) await this.fail(run, access, 'falha', 0);
      else await this.close(run, 'erro', 'falha');
    } finally {
      clearTimeout(timer);
      clearInterval(beat);
      if (access) {
        await this.room
          .setWorking(
            { user: access.user, agent: access.agent },
            spaceId,
            false,
          )
          .catch(() => {});
      }
    }
  }

  private async fail(
    run: Run,
    access: TokenAccess,
    error: Exclude<RunError, 'limite'>,
    turns: number,
  ) {
    await this.close(run, 'erro', error, turns);
    await this.say(access, run.spaceId, ANSWERS[error]);
  }

  private async onStop(
    run: Run,
    access: TokenAccess,
    { why }: Session,
    turns: number,
  ) {
    if (why === 'tempo') return this.fail(run, access, 'tempo', turns);
    if (why === 'desligando') {
      return this.fail(run, access, 'interrompido', turns);
    }
    // The owner stopped it, or removed the message: nothing to say.
    return this.close(run, 'cancelado', null, turns);
  }

  /** At most one more try, when the plan opens, and only if nothing changed. */
  private async onLimit(
    run: Run,
    access: TokenAccess,
    until: Date | null,
    hasChanged: boolean,
    turns: number,
  ) {
    const { user } = access;
    const isPlan = this.settings.usesLogin(user.id);
    const isAhead = until && until > new Date();
    if (isAhead) await this.settings.setLimited(user, until);
    const what = isPlan
      ? 'Atingi o limite do plano'
      : 'Atingi o limite da chave de API';
    if (
      isAhead &&
      !hasChanged &&
      run.tries < 2 &&
      until.getTime() - Date.now() < DAY_MS
    ) {
      const runAfter = new Date(until.getTime() + AFTER_LIMIT_MS);
      await this.db
        .updateTable('dogyAgentRuns')
        .set({ state: 'espera', error: 'limite', runAfter, turns })
        .where('id', '=', run.id)
        .where('state', '=', 'rodando')
        .execute();
      await this.say(
        access,
        run.spaceId,
        `${what}, tento de novo ${clock(runAfter, user)}.`,
      );
      return;
    }
    await this.close(run, 'erro', 'limite', turns);
    await this.say(
      access,
      run.spaceId,
      `${what}.${hasChanged ? ' Confira o que já foi feito.' : ''} ${
        isAhead
          ? `Me marque de novo depois: ele volta ${clock(until, user)}.`
          : 'Me marque de novo mais tarde.'
      }`,
    );
  }

  /** Keeps the sign on, and stops at once what the owner turned off. */
  private async beat(run: Run, session: Session) {
    try {
      await this.db
        .updateTable('dogyAgentRuns')
        .set({ beatAt: new Date() })
        .where('id', '=', run.id)
        .where('state', '=', 'rodando')
        .execute();
      const access = await this.accessNow(run.agentId, run.spaceId);
      if (!access || !(await this.settings.isEnabled(access.user.id))) {
        return this.stop(session, 'parado');
      }
      await this.room.setWorking(
        { user: access.user, agent: access.agent },
        run.spaceId,
        true,
      );
    } catch (err: any) {
      this.logger.warn(`Could not renew run ${run.id}: ${err?.name}`);
    }
  }

  /** Each call reads the permissions again: a change is valid at once. */
  private toolsFor(run: Run, access: TokenAccess, session: Session) {
    const done = { changed: false, refs: [] as RoomRef[] };
    const allowed = (one: TokenAccess) =>
      this.tools
        .toolsOf(one, () => session.abort.signal.aborted)
        .filter(({ name }) => !NOT_FOR_ENGINE.includes(name));
    const refused = (text: string) => ({
      isError: true,
      content: [{ type: 'text' as const, text }],
    });
    const tools = allowed(access).map(
      (tool): DogyTool => ({
        ...tool,
        run: async (args) => {
          if (session.abort.signal.aborted)
            return refused('Trabalho encerrado.');
          const now = await this.accessNow(run.agentId, run.spaceId);
          if (!now) {
            this.stop(session, 'parado');
            return refused('Este agente foi desligado.');
          }
          const current = allowed(now).find(({ name }) => name === tool.name);
          if (!current)
            return refused('O dono tirou esta permissão do agente.');
          const answer = await current.run(args);
          if (!answer.isError && !tool.annotations.readOnlyHint) {
            done.changed = true;
            const type = CREATED[tool.name];
            const id = type && JSON.parse(answer.content[0].text)?.id;
            if (id && args.espaco === run.spaceId) done.refs.push({ type, id });
          }
          return answer;
        },
      }),
    );
    return { tools, done };
  }

  // The screen

  /** On and off for all the agents of one person that run here. */
  async setEnabled(user: User, enabled: boolean) {
    await this.settings.setEnabled(user, enabled);
    if (enabled) return;
    await this.db
      .updateTable('dogyAgentRuns')
      .set({ state: 'cancelado', finishedAt: new Date() })
      .where('state', 'in', ['fila', 'espera'])
      .where('agentId', 'in', (eb) =>
        eb.selectFrom('dogyAgents').select('id').where('ownerId', '=', user.id),
      )
      .execute();
    this.stopAllOf(user);
  }

  private stopAllOf(user: User) {
    for (const session of this.sessions.values()) {
      if (session.ownerId === user.id) this.stop(session, 'parado');
    }
  }

  /** Nothing goes on with an account that the person took away. */
  async disconnect(user: User) {
    this.stopAllOf(user);
    await this.settings.disconnect(user);
  }

  /** How much the agent worked in the last days. */
  async runsOf(agentId: string, user: User) {
    await this.agents.findOwn(agentId, user);
    const seconds = sql<number>`round(extract(epoch from finished_at - started_at))::int`;
    const [totals, last] = await Promise.all([
      this.db
        .selectFrom('dogyAgentRuns')
        .select([
          sql<number>`count(*) filter (where state in ('feito', 'erro'))::int`.as(
            'total',
          ),
          sql<number>`count(*) filter (where state = 'erro')::int`.as('errors'),
          sql<
            number | null
          >`round(avg(extract(epoch from finished_at - started_at)) filter (where state = 'feito'))::int`.as(
            'averageSeconds',
          ),
        ])
        .where('agentId', '=', agentId)
        .where('createdAt', '>', new Date(Date.now() - STATS_DAYS * DAY_MS))
        .executeTakeFirstOrThrow(),
      this.db
        .selectFrom('dogyAgentRuns')
        .select([
          'id',
          'state',
          'error',
          'turns',
          'runAfter',
          'createdAt',
          seconds.as('seconds'),
        ])
        .where('agentId', '=', agentId)
        .orderBy('id', 'desc')
        .limit(10)
        .execute(),
    ]);
    return { days: STATS_DAYS, ...totals, last };
  }
}
