import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { createHash } from 'crypto';
import { sql } from 'kysely';
import { InjectKysely } from 'nestjs-kysely';
import {
  DecisionAction,
  DecisionItem,
  DecisionPayload,
  RefType,
  RoomRef,
} from '@dogy/db/types/dogy.types';
import { KyselyDB } from '@dogy/db/types/kysely.types';
import { User } from '@dogy/db/types/entity.types';
import { PagePermissionRepo } from '@dogy/db/repos/page/page-permission.repo';
import { PageRepo } from '@dogy/db/repos/page/page.repo';
import { SpaceMemberRepo } from '@dogy/db/repos/space/space-member.repo';
import { AuditEvent, AuditResource } from '../../../common/events/audit-events';
import { getPageTitle } from '../../../common/helpers';
import {
  AUDIT_SERVICE,
  IAuditService,
} from '../../../integrations/audit/audit.service';
import { EnvironmentService } from '../../../integrations/environment/environment.service';
import { WsService } from '../../../ws/ws.service';
import { PageAccessService } from '../../page/page-access/page-access.service';
import { PageService } from '../../page/services/page.service';
import { ShareService } from '../../share/share.service';
import { TokenAccess } from '../access-token/access-token.service';
import { asJson, DogyService } from '../dogy.service';
import { DecideDto } from './room.dto';
import { AgentWorkingService } from './agent-working.service';
import { RoomService } from './room.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const VALID_DAYS = 7;
const MAX_WAITING = 20;
const MAX_ITEMS = 50;
const STUCK_MINUTES = 10;

const WORDS: Record<RefType, string> = {
  task: 'tarefa',
  doc: 'página',
  meeting: 'reunião',
};

export interface AskInput {
  spaceId: string;
  action: DecisionAction;
  title: string;
  reason?: string;
  items: RoomRef[];
  withSubpages?: boolean;
}

const quote = (title: string) => `"${title}"`;

/**
 * Deleting and publishing asked by an agent. The agent only asks; what runs is
 * what was saved with the request, once, as the person who owns the agent.
 */
@Injectable()
export class DecisionsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DecisionsService.name);

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly room: RoomService,
    private readonly working: AgentWorkingService,
    private readonly dogy: DogyService,
    private readonly pageRepo: PageRepo,
    private readonly pagePermissionRepo: PagePermissionRepo,
    private readonly pageAccess: PageAccessService,
    private readonly pageService: PageService,
    private readonly shares: ShareService,
    private readonly spaceMemberRepo: SpaceMemberRepo,
    private readonly ws: WsService,
    private readonly environment: EnvironmentService,
    @Inject(AUDIT_SERVICE) private readonly audit: IAuditService,
  ) {}

  // How an item is now. Any edit after the request changes the mark.

  private async pageTree(id: string, withSubpages: boolean) {
    const { rows } = await sql<{ ids: string[] | null; mark: string | null }>`
      with recursive tree as (
        select id, title, content, parent_page_id, space_id
        from pages where id = ${id} and deleted_at is null
        union all
        select page.id, page.title, page.content, page.parent_page_id, page.space_id
        from pages page join tree on page.parent_page_id = tree.id
        where page.deleted_at is null and ${withSubpages}
      )
      select
        array_agg(id::text) as ids,
        md5(string_agg(
          concat_ws('|', id, title, parent_page_id, space_id, md5(coalesce(content::text, ''))),
          ',' order by id
        )) as mark
      from tree
    `.execute(this.db);
    return rows[0]?.mark ? { ids: rows[0].ids, mark: rows[0].mark } : null;
  }

  /** Null when the item no longer exists. */
  private async stateOf(
    { type, id }: RoomRef,
    withSubpages: boolean,
  ): Promise<{ mark: string; below: string[] } | null> {
    if (type === 'doc') {
      const tree = await this.pageTree(id, withSubpages);
      return (
        tree && { mark: tree.mark, below: tree.ids.filter((one) => one !== id) }
      );
    }
    const row =
      type === 'task'
        ? await this.db
            .selectFrom('dogyWorkItems')
            .select([
              'title',
              'description',
              'status',
              'priority',
              'type',
              'assigneeName',
              'dueDate',
              'plannedDate',
              'startDate',
              'projectId',
              'featureId',
              'spaceId',
            ])
            .where('id', '=', id)
            .where('deletedAt', 'is', null)
            .executeTakeFirst()
        : await this.db
            .selectFrom('dogyMeetings')
            .select([
              'title',
              'startsAt',
              'participants',
              'notes',
              'topics',
              'demands',
              'spaceId',
              'transcriptOwnerId',
              'audioPath',
              sql<number>`(
                select count(*)::int from dogy_transcript_segments segment
                where segment.meeting_id = dogy_meetings.id
              )`.as('segments'),
            ])
            .where('id', '=', id)
            .where('deletedAt', 'is', null)
            .executeTakeFirst();
    if (!row) return null;
    // An empty start stays out, so requests from before this field still match.
    const mark = createHash('sha256')
      .update(
        JSON.stringify(row, (key, value) =>
          key === 'startDate' && value === null ? undefined : value,
        ),
      )
      .digest('hex');
    return { mark, below: [] };
  }

  /** The person could do this by hand at this moment. */
  private async assertCan(
    action: DecisionAction,
    { type, id }: RoomRef,
    user: User,
  ) {
    if (type === 'meeting') return this.dogy.assertCanDeleteMeeting(id, user);
    if (type === 'task') return this.dogy.assertCanDeleteItem(id, user);
    const page = await this.pageRepo.findById(id);
    if (!page || page.deletedAt || page.workspaceId !== user.workspaceId) {
      throw new NotFoundException();
    }
    await this.pageAccess.validateCanEdit(page, user, { skipCache: true });
    if (action === 'publicar') {
      if (await this.pagePermissionRepo.hasRestrictedAncestor(id)) {
        throw new BadRequestException(
          'Página com acesso restrito não pode ser publicada.',
        );
      }
      if (
        !(await this.shares.isSharingAllowed(user.workspaceId, page.spaceId))
      ) {
        throw new BadRequestException(
          'Publicar páginas está desligado neste espaço.',
        );
      }
      if (await this.isShared(id)) {
        throw new BadRequestException('Esta página já está publicada.');
      }
    }
    return page;
  }

  private async isShared(pageId: string) {
    const share = await this.db
      .selectFrom('shares')
      .select('id')
      .where('pageId', '=', pageId)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();
    return !!share;
  }

  // The agent asks

  async ask(access: TokenAccess, input: AskInput) {
    const { user, agent } = access;
    const { spaceId, action } = input;
    if (!access.spaceIds.includes(spaceId)) throw new NotFoundException();
    await this.room.assertOpen(user, spaceId);
    if (action !== 'outra' && !agent.canEdit) {
      throw new BadRequestException(
        'Este agente não pode editar, então também não pode pedir para apagar ou publicar.',
      );
    }
    const payload = await this.payloadOf(input, user);

    const waiting = await this.db
      .selectFrom('dogyDecisions')
      .select(['id', 'action', 'title', 'payload', 'spaceId'])
      .where('agentId', '=', agent.id)
      .where('status', '=', 'pendente')
      .where('expiresAt', '>', new Date())
      .execute();
    const same = waiting.find(
      (one) =>
        one.action === action &&
        one.spaceId === spaceId &&
        (action !== 'outra' || one.title === input.title) &&
        this.key(one.payload) === this.key(payload),
    );
    if (same) return this.answer(agent.id, same.id);
    if (waiting.length >= MAX_WAITING) {
      throw new BadRequestException(
        `Já há ${MAX_WAITING} pedidos seus esperando resposta. Espere a pessoa responder.`,
      );
    }

    const id = await this.db.transaction().execute(async (trx) => {
      const decision = await trx
        .insertInto('dogyDecisions')
        .values({
          workspaceId: user.workspaceId,
          spaceId,
          agentId: agent.id,
          ownerId: user.id,
          action,
          title: input.title,
          reason: input.reason ?? null,
          payload: asJson(payload),
          expiresAt: new Date(Date.now() + VALID_DAYS * DAY_MS),
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      const message = await this.room.insert(trx, { user, agent }, spaceId, {
        body: '',
        decisionId: decision.id,
      });
      await trx
        .insertInto('dogyRoomMentions')
        .values({ messageId: message.id, userId: user.id })
        .execute();
      return decision.id;
    });
    // Now it waits for the owner.
    await this.working.stop(spaceId, agent.id);
    this.announce(spaceId, user.id);
    return this.answer(agent.id, id);
  }

  private key({ items, withSubpages }: DecisionPayload) {
    return JSON.stringify([
      !!withSubpages,
      items.map(({ id, mark }) => `${id}:${mark}`).sort(),
    ]);
  }

  private async payloadOf(
    { spaceId, action, items: asked, withSubpages }: AskInput,
    user: User,
  ): Promise<DecisionPayload> {
    const refs = [...new Map(asked.map((ref) => [ref.id, ref])).values()];
    if (
      action === 'publicar' &&
      (refs.length !== 1 || refs[0].type !== 'doc')
    ) {
      throw new BadRequestException('Peça para publicar uma página por vez.');
    }
    if (action === 'apagar' && (!refs.length || refs.length > MAX_ITEMS)) {
      throw new BadRequestException(
        `Informe de 1 a ${MAX_ITEMS} itens para apagar.`,
      );
    }
    if (action === 'outra' && refs.length > 5) {
      throw new BadRequestException('Cite até 5 itens.');
    }
    const found = await this.dogy.describeRefs(refs, user);
    const whole = action === 'apagar' || !!withSubpages;
    const items: (DecisionItem & { under: string[] })[] = [];
    for (const { type, id } of refs) {
      const ref = found.find((one) => one.id === id && one.type === type);
      if (ref?.spaceId !== spaceId) {
        throw new BadRequestException(
          `Não achei esta ${WORDS[type]} neste espaço: ${id}`,
        );
      }
      if (action !== 'outra') {
        try {
          await this.assertCan(action, { type, id }, user);
        } catch (err) {
          if (err instanceof BadRequestException) throw err;
          throw new BadRequestException(
            `O dono deste agente não pode ${action} ${quote(ref.title)}.`,
          );
        }
      }
      const state = await this.stateOf({ type, id }, whole);
      if (!state) throw new NotFoundException();
      items.push({
        type,
        id,
        title: ref.title,
        mark: state.mark,
        below: state.below.length,
        under: state.below,
      });
    }
    // A page inside another one of the list goes with it.
    const inside = new Set(items.flatMap(({ under }) => under));
    return {
      items: items
        .filter(({ id }) => action !== 'apagar' || !inside.has(id))
        .map(({ under: _, ...item }) => item),
      ...(action === 'publicar' && { withSubpages: !!withSubpages }),
    };
  }

  /** For the agent that asked. */
  async answer(agentId: string, id: string) {
    const row = await this.db
      .selectFrom('dogyDecisions')
      .selectAll()
      .where('id', '=', id)
      .where('agentId', '=', agentId)
      .executeTakeFirst();
    if (!row) throw new NotFoundException();
    return {
      ...row,
      isExpired: row.status === 'pendente' && row.expiresAt <= new Date(),
    };
  }

  // The person answers

  /** The requests that wait for this person, the oldest first. */
  async waiting(user: User) {
    const spaceIds = await this.spaceMemberRepo.getUserSpaceIds(user.id);
    if (spaceIds.length === 0) return [];
    const rows = await this.db
      .selectFrom('dogyDecisions')
      .select('id')
      .where('ownerId', '=', user.id)
      .where('workspaceId', '=', user.workspaceId)
      .where('spaceId', 'in', spaceIds)
      .where('status', '=', 'pendente')
      .where('expiresAt', '>', new Date())
      .orderBy('id')
      .limit(100)
      .execute();
    return this.room.decisions(
      rows.map(({ id }) => id),
      user,
    );
  }

  async decide({ id, answer, note }: DecideDto, user: User) {
    const spaceIds = await this.spaceMemberRepo.getUserSpaceIds(user.id);
    const decision = await this.db
      .selectFrom('dogyDecisions as decision')
      .innerJoin('users as owner', 'owner.id', 'decision.ownerId')
      .selectAll('decision')
      .select('owner.name as ownerName')
      .where('decision.id', '=', id)
      .where('decision.workspaceId', '=', user.workspaceId)
      .executeTakeFirst();
    if (!decision || !spaceIds.includes(decision.spaceId)) {
      throw new NotFoundException('Pedido não encontrado.');
    }
    if (decision.ownerId !== user.id) {
      throw new ForbiddenException(
        `Só ${decision.ownerName} decide este pedido.`,
      );
    }
    const text = note?.trim() || null;
    if (answer === 'mudanca' && !text) {
      throw new BadRequestException('Diga o que o agente deve mudar.');
    }

    const runs = answer === 'aprovar' && decision.action !== 'outra';
    // One statement: a second click, or a turned off agent, finds nothing.
    const claimed = await this.db
      .updateTable('dogyDecisions')
      .set({
        status: runs
          ? 'executando'
          : answer === 'aprovar'
            ? 'aprovada'
            : answer === 'recusar'
              ? 'recusada'
              : 'mudanca',
        note: text,
        decidedAt: new Date(),
      })
      .where('id', '=', id)
      .where('ownerId', '=', user.id)
      .where('status', '=', 'pendente')
      .where('expiresAt', '>', new Date())
      .$if(answer === 'aprovar', (qb) =>
        qb.where((eb) =>
          eb.exists(
            eb
              .selectFrom('dogyAgents as agent')
              .select('agent.id')
              .whereRef('agent.id', '=', 'dogyDecisions.agentId')
              .where('agent.ownerId', '=', user.id)
              .where('agent.disabledAt', 'is', null)
              .where('agent.deletedAt', 'is', null)
              .$if(runs, (agent) => agent.where('agent.canEdit', '=', true))
              .where(
                sql<boolean>`(agent.space_ids is null or dogy_decisions.space_id = any(agent.space_ids))`,
              ),
          ),
        ),
      )
      .returning('id')
      .executeTakeFirst();
    if (!claimed) await this.explainRefusal(id);

    if (runs) {
      const outcome = await this.execute(decision, user);
      await this.db
        .updateTable('dogyDecisions')
        .set({ ...outcome, executedAt: new Date() })
        .where('id', '=', id)
        .where('status', '=', 'executando')
        .execute();
    }
    this.announce(decision.spaceId, user.id);
    const [saved] = await this.room.decisions([id], user);
    return saved;
  }

  private async explainRefusal(id: string): Promise<never> {
    const now = await this.db
      .selectFrom('dogyDecisions')
      .select(['status', 'expiresAt'])
      .where('id', '=', id)
      .executeTakeFirst();
    throw new ConflictException(
      now?.status === 'cancelada'
        ? 'Este pedido foi cancelado.'
        : now?.status !== 'pendente'
          ? 'Este pedido já foi respondido.'
          : now.expiresAt <= new Date()
            ? 'Este pedido venceu. O agente precisa pedir de novo.'
            : 'O agente não tem mais permissão para isso. Nada foi feito.',
    );
  }

  /** Runs what was saved, and only if it is still what the person saw. */
  private async execute(
    decision: { action: DecisionAction; payload: DecisionPayload },
    user: User,
  ): Promise<{ status: 'aprovada' | 'falhou'; result: string }> {
    const { action, payload } = decision;
    const whole = action === 'apagar' || !!payload.withSubpages;
    const check = async (item: DecisionItem) => {
      const now = await this.stateOf(item, whole);
      if (!now) return `${quote(item.title)} não existe mais.`;
      if (now.mark !== item.mark) {
        return `${quote(item.title)} mudou depois do pedido.`;
      }
      try {
        await this.assertCan(action, item, user);
        return null;
      } catch (err) {
        return err instanceof BadRequestException
          ? err.message
          : `Você não tem permissão sobre ${quote(item.title)}.`;
      }
    };

    const done: string[] = [];
    try {
      // All of them first: one change stops everything.
      for (const item of payload.items) {
        const problem = await check(item);
        if (problem) {
          return {
            status: 'falhou',
            result: `Nada foi feito. ${problem} O agente precisa pedir de novo.`,
          };
        }
      }
      if (action === 'publicar') {
        const link = await this.publish(payload, user);
        return { status: 'aprovada', result: `Página publicada: ${link}` };
      }
      for (const item of payload.items) {
        const problem = await check(item);
        if (problem) return this.partly(done, problem);
        await this.deleteOne(item, user);
        done.push(item.title);
      }
      return {
        status: 'aprovada',
        result:
          done.length === 1
            ? `Apagado: ${quote(done[0])}.`
            : `${done.length} itens apagados.`,
      };
    } catch (err: any) {
      this.logger.error(`Decision failed: ${err?.name} ${err?.code ?? ''}`);
      return this.partly(
        done,
        err instanceof HttpException
          ? 'O Dogy recusou a ação.'
          : 'O Dogy não conseguiu terminar.',
      );
    }
  }

  private partly(done: string[], problem: string) {
    return {
      status: 'falhou' as const,
      result: done.length
        ? `Parou no meio. ${problem} Já apagados: ${done.map(quote).join(', ')}.`
        : `Nada foi feito. ${problem} O agente precisa pedir de novo.`,
    };
  }

  private async deleteOne({ type, id }: RoomRef, user: User) {
    if (type === 'task') return this.dogy.deleteItem(id, user);
    if (type === 'meeting') return this.dogy.deleteMeeting(id, user);
    const page = await this.pageRepo.findById(id);
    await this.pageService.removePage(page, user.id, user.workspaceId);
    this.audit.log({
      event: AuditEvent.PAGE_TRASHED,
      resourceType: AuditResource.PAGE,
      resourceId: page.id,
      spaceId: page.spaceId,
      changes: {
        before: {
          pageId: page.id,
          slugId: page.slugId,
          title: getPageTitle(page.title),
          spaceId: page.spaceId,
        },
      },
    });
  }

  private async publish({ items, withSubpages }: DecisionPayload, user: User) {
    const page = await this.pageRepo.findById(items[0].id);
    const share = await this.shares.createShare({
      page,
      authUserId: user.id,
      workspaceId: user.workspaceId,
      createShareDto: {
        pageId: page.id,
        includeSubPages: !!withSubpages,
        // Search engines find it only if a person turns that on.
        searchIndexing: false,
      },
    });
    this.audit.log({
      event: AuditEvent.SHARE_CREATED,
      resourceType: AuditResource.SHARE,
      resourceId: share.id,
      spaceId: page.spaceId,
      metadata: { pageId: page.id, spaceId: page.spaceId },
    });
    return `${this.environment.getAppUrl()}/share/${share.key}/p/${page.slugId}`;
  }

  private announce(spaceId: string, ownerId: string) {
    this.room.announce(spaceId);
    // The start page shows the requests of every space.
    this.ws
      .emitToUsers([ownerId], { operation: 'dogyRoom', spaceId })
      .catch((err) => this.logger.warn(`Could not announce: ${err}`));
  }

  async onApplicationBootstrap() {
    await this.closeStuck();
  }

  /** The server stopped while it ran one. It must not run again. */
  @Interval('dogy-decisions-stuck', STUCK_MINUTES * 60 * 1000)
  async closeStuck() {
    try {
      await this.db
        .updateTable('dogyDecisions')
        .set({
          status: 'falhou',
          result:
            'O Dogy parou no meio desta ação. Confira os itens antes de o agente pedir de novo.',
        })
        .where('status', '=', 'executando')
        .where(
          'decidedAt',
          '<',
          new Date(Date.now() - STUCK_MINUTES * 60 * 1000),
        )
        .execute();
    } catch (err) {
      this.logger.error('Could not close stuck decisions', err);
    }
  }
}
