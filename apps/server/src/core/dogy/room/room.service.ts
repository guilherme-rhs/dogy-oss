import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Interval } from '@nestjs/schedule';
import { RedisService } from '@nestjs-labs/nestjs-ioredis';
import { randomUUID } from 'crypto';
import { sql } from 'kysely';
import { InjectKysely } from 'nestjs-kysely';
import { DecisionStatus, RoomRef } from '@dogy/db/types/dogy.types';
import { KyselyDB } from '@dogy/db/types/kysely.types';
import { User } from '@dogy/db/types/entity.types';
import { sanitizeFileName } from '../../../common/helpers';
import { StorageService } from '../../../integrations/storage/storage.service';
import { WsService } from '../../../ws/ws.service';
import SpaceAbilityFactory from '../../casl/abilities/space-ability.factory';
import {
  SpaceCaslAction,
  SpaceCaslSubject,
} from '../../casl/interfaces/space-ability.type';
import { isOverLimit } from '../access-token/call-limit';
import { asJson, containsWords, DogyService } from '../dogy.service';
import { AgentWebhookService } from './agent-webhook.service';
import { AgentWorkingService } from './agent-working.service';
import { findMentions } from './mentions';
import { MAX_BODY, MAX_REFS } from './room.dto';

const PAGE = 50;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_UNREAD = 99;

// What one person can send. Enough for a fast conversation.
const PERSON_PER_MINUTE = 30;
const FILES_PER_MINUTE = 20;
const FILE_BYTES_PER_DAY = 1024 * 1024 * 1024;

// What agents can write. A person writing starts the count again.
const AGENT_PER_MINUTE = 10;
const AGENT_PER_HOUR = 100;
const AGENT_TO_AGENT = 6;
const AGENTS_ALONE = 20;

/** Somebody wrote @Agent in a room. */
export const AGENTS_CALLED = 'dogy.agents-called';
export interface AgentsCalled {
  spaceId: string;
  messageId: string;
  agentIds: string[];
  /** Null: another agent wrote it. */
  userId: string | null;
}

export type Author =
  | { user: User; agent?: undefined }
  | { user: User; agent: { id: string; name: string } };

const isExpired = (decision: { status: DecisionStatus; expiresAt: Date }) =>
  decision.status === 'pendente' && decision.expiresAt <= new Date();

/** The conversation of the people and the agents of one space. */
@Injectable()
export class RoomService {
  private readonly logger = new Logger(RoomService.name);

  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly dogy: DogyService,
    private readonly spaceAbility: SpaceAbilityFactory,
    private readonly storage: StorageService,
    private readonly ws: WsService,
    private readonly working: AgentWorkingService,
    private readonly webhook: AgentWebhookService,
    private readonly events: EventEmitter2,
    private readonly redis: RedisService,
  ) {}

  // Access

  private ability(user: User, spaceId: string) {
    return this.spaceAbility.createForUser(user, spaceId, { skipCache: true });
  }

  private async canManage(user: User, spaceId: string) {
    return (await this.ability(user, spaceId)).can(
      SpaceCaslAction.Manage,
      SpaceCaslSubject.Settings,
    );
  }

  /** A member of the space, and the room is on. */
  async assertOpen(user: User, spaceId: string) {
    await this.ability(user, spaceId);
    const room = await this.db
      .selectFrom('dogyRooms')
      .select('enabled')
      .where('spaceId', '=', spaceId)
      .executeTakeFirst();
    if (!room?.enabled) {
      throw new BadRequestException(
        'A Sala deste espaço está desligada. Quem administra o espaço liga.',
      );
    }
  }

  /** Of these spaces, the ones with a room turned on. */
  async withRoom(spaceIds: string[]) {
    if (spaceIds.length === 0) return [];
    const rooms = await this.db
      .selectFrom('dogyRooms')
      .select('spaceId')
      .where('spaceId', 'in', spaceIds)
      .where('enabled', '=', true)
      .execute();
    return rooms.map(({ spaceId }) => spaceId);
  }

  // Rooms

  async list(user: User) {
    const spaces = await this.dogy.listMySpaces(user);
    if (spaces.length === 0) return [];
    const ids = spaces.map(({ id }) => id);
    const enabled = new Set(await this.withRoom(ids));
    const unread = enabled.size
      ? await this.db
          .selectFrom('dogyRoomMessages as message')
          .leftJoin('dogyRoomReads as read', (join) =>
            join
              .onRef('read.spaceId', '=', 'message.spaceId')
              .on('read.userId', '=', user.id),
          )
          .select([
            'message.spaceId',
            sql<number>`count(*)::int`.as('unread'),
            sql<number>`count(*) filter (where exists (
              select 1 from dogy_room_mentions mention
              where mention.message_id = message.id and mention.user_id = ${user.id}
            ))::int`.as('mentions'),
          ])
          .where('message.spaceId', 'in', [...enabled])
          .where('message.deletedAt', 'is', null)
          .where(
            sql<boolean>`message.created_at > coalesce(read.read_at, '-infinity')`,
          )
          .where(
            sql<boolean>`(message.by_agent or message.user_id is distinct from ${user.id})`,
          )
          .groupBy('message.spaceId')
          .execute()
      : [];
    return Promise.all(
      spaces.map(async ({ id, name, slug }) => {
        const row = unread.find(({ spaceId }) => spaceId === id);
        return {
          spaceId: id,
          spaceName: name,
          spaceSlug: slug,
          enabled: enabled.has(id),
          canManage: await this.canManage(user, id),
          unread: Math.min(row?.unread ?? 0, MAX_UNREAD),
          mentions: Math.min(row?.mentions ?? 0, MAX_UNREAD),
        };
      }),
    );
  }

  async setEnabled(spaceId: string, enabled: boolean, user: User) {
    if (!(await this.canManage(user, spaceId))) {
      throw new ForbiddenException(
        'Só quem administra o espaço liga ou desliga a Sala.',
      );
    }
    const values = { enabled, updatedById: user.id, updatedAt: new Date() };
    await this.db
      .insertInto('dogyRooms')
      .values({ spaceId, workspaceId: user.workspaceId, ...values })
      .onConflict((oc) => oc.column('spaceId').doUpdateSet(values))
      .execute();
    this.announce(spaceId);
  }

  /** Who is in the room: the people of the space, and their agents. */
  async members(user: User, spaceId: string) {
    const people = await this.dogy.listMembers(user, spaceId);
    const agents = people.length
      ? await this.db
          .selectFrom('dogyAgents')
          .select([
            'id',
            'name',
            'program',
            'canCreate',
            'canEdit',
            'ownerId',
            'lastSeenAt',
            sql<boolean>`disabled_at is not null`.as('isOff'),
          ])
          .where('workspaceId', '=', user.workspaceId)
          .where('deletedAt', 'is', null)
          // Created, but its program never got here: nobody would answer.
          .where((eb) =>
            eb.or([
              eb('lastSeenAt', 'is not', null),
              eb('runsIn', '=', 'interno'),
            ]),
          )
          .where(
            'ownerId',
            'in',
            people.map(({ id }) => id),
          )
          .where(
            sql<boolean>`(space_ids is null or ${spaceId}::uuid = any(space_ids))`,
          )
          .orderBy('name')
          .execute()
      : [];
    const working = await this.working.list(
      spaceId,
      agents.filter(({ isOff }) => !isOff).map(({ id }) => id),
    );
    return {
      people,
      agents: agents.map(({ ownerId, ...agent }) => ({
        ...agent,
        working: working.get(agent.id) ?? null,
        ownerName: people.find(({ id }) => id === ownerId)?.name ?? null,
        isMine: ownerId === user.id,
      })),
    };
  }

  async markRead(user: User, spaceId: string) {
    await this.ability(user, spaceId);
    const readAt = new Date();
    await this.db
      .insertInto('dogyRoomReads')
      .values({ userId: user.id, spaceId, readAt })
      .onConflict((oc) =>
        oc.columns(['userId', 'spaceId']).doUpdateSet({ readAt }),
      )
      .execute();
  }

  // Messages

  private messageQuery() {
    return this.db
      .selectFrom('dogyRoomMessages as message')
      .leftJoin('users', 'users.id', 'message.userId')
      .leftJoin('dogyAgents as agent', 'agent.id', 'message.agentId')
      .leftJoin('users as owner', 'owner.id', 'agent.ownerId')
      .select([
        'message.id',
        'message.spaceId',
        'message.userId',
        'message.agentId',
        'message.byAgent',
        'message.authorName',
        'message.body',
        'message.refs',
        'message.decisionId',
        'message.createdAt',
        'message.deletedAt',
        'users.name as userName',
        'users.avatarUrl',
        'agent.name as agentName',
        'agent.program',
        'agent.ownerId',
        'owner.name as ownerName',
      ]);
  }

  async messages(
    user: User,
    spaceId: string,
    {
      before,
      search,
      size = PAGE,
    }: {
      before?: string;
      search?: string;
      size?: number;
    } = {},
  ) {
    await this.assertOpen(user, spaceId);
    const rows = await this.messageQuery()
      .where('message.spaceId', '=', spaceId)
      .$if(!!before, (qb) => qb.where('message.id', '<', before))
      .$if(!!search?.trim(), (qb) =>
        qb
          .leftJoin('dogyDecisions as decision', 'decision.id', 'decisionId')
          .where('message.deletedAt', 'is', null)
          .where(
            containsWords(
              sql`concat_ws(' ', message.body, message.author_name, decision.title, decision.reason)`,
              search,
            ),
          ),
      )
      .orderBy('message.id', 'desc')
      .limit(size + 1)
      .execute();
    return {
      items: (await this.complete(rows.slice(0, size), user)).reverse(),
      hasMore: rows.length > size,
    };
  }

  async messagesByIds(ids: string[], user: User) {
    if (ids.length === 0) return [];
    const rows = await this.messageQuery()
      .where('message.id', 'in', ids)
      .orderBy('message.id')
      .execute();
    return this.complete(rows, user);
  }

  /** The rows with what each one cites, limited to what this person can open. */
  private async complete(
    rows: Awaited<
      ReturnType<ReturnType<RoomService['messageQuery']>['execute']>
    >,
    user: User,
  ) {
    if (rows.length === 0) return [];
    const ids = rows.map(({ id }) => id);
    const [refs, files, mentions, calls, decisions] = await Promise.all([
      this.dogy.describeRefs(
        rows.flatMap((row) => row.refs),
        user,
      ),
      this.db
        .selectFrom('dogyRoomFiles')
        .select(['id', 'messageId', 'name', 'mime', 'size'])
        .where('messageId', 'in', ids)
        .orderBy('id')
        .execute(),
      this.db
        .selectFrom('dogyRoomMentions')
        .select('messageId')
        .where('messageId', 'in', ids)
        .where('userId', '=', user.id)
        .execute(),
      this.db
        .selectFrom('dogyRoomMentions as mention')
        .innerJoin('dogyAgents as agent', 'agent.id', 'mention.agentId')
        .select(['mention.messageId', 'agent.name', 'mention.seenAt'])
        .where('mention.messageId', 'in', ids)
        .orderBy('agent.name')
        .execute(),
      this.decisions(
        rows.map(({ decisionId }) => decisionId).filter(Boolean),
        user,
      ),
    ]);
    return rows.map((row) => {
      const shown = row.refs
        .map((ref) => refs.find(({ id }) => id === ref.id))
        // One that moved to another space leaves the conversation.
        .filter((ref) => ref?.spaceId === row.spaceId);
      return {
        id: row.id,
        spaceId: row.spaceId,
        author: row.byAgent
          ? {
              kind: 'agent' as const,
              id: row.agentId,
              name: row.agentName ?? row.authorName,
              program: row.program,
              ownerName: row.ownerName,
              avatarUrl: null,
            }
          : {
              kind: 'person' as const,
              id: row.userId,
              name: row.userName ?? row.authorName,
              program: null,
              ownerName: null,
              avatarUrl: row.avatarUrl,
            },
        // For an agent: it belongs to who is reading.
        isMine: (row.byAgent ? row.ownerId : row.userId) === user.id,
        body: row.body,
        refs: shown,
        hiddenRefs: row.refs.length - shown.length,
        files: files
          .filter(({ messageId }) => messageId === row.id)
          .map(({ messageId: _, ...file }) => file),
        callsMe: mentions.some(({ messageId }) => messageId === row.id),
        // The agents that it calls, and when each one read it.
        calls: calls
          .filter(({ messageId }) => messageId === row.id)
          .map(({ name, seenAt }) => ({ name, seenAt })),
        decision: decisions.find(({ id }) => id === row.decisionId) ?? null,
        createdAt: row.createdAt,
        isDeleted: row.deletedAt !== null,
      };
    });
  }

  async decisions(ids: string[], user: User) {
    if (ids.length === 0) return [];
    const rows = await this.db
      .selectFrom('dogyDecisions as decision')
      .innerJoin('dogyAgents as agent', 'agent.id', 'decision.agentId')
      .innerJoin('users as owner', 'owner.id', 'decision.ownerId')
      .innerJoin('spaces', 'spaces.id', 'decision.spaceId')
      .selectAll('decision')
      .select([
        'agent.name as agentName',
        'owner.name as ownerName',
        'spaces.name as spaceName',
        'spaces.slug as spaceSlug',
      ])
      .where('decision.id', 'in', ids)
      .orderBy('decision.id')
      .execute();
    const refs = await this.dogy.describeRefs(
      rows.flatMap((row) => row.payload.items),
      user,
    );
    return rows.map((row) => {
      const isMine = row.ownerId === user.id;
      return {
        id: row.id,
        action: row.action,
        title: row.title,
        reason: row.reason,
        status: isExpired(row) ? ('vencida' as const) : row.status,
        note: row.note,
        result: row.result,
        isMine,
        ownerName: row.ownerName,
        agentName: row.agentName,
        spaceId: row.spaceId,
        spaceName: row.spaceName,
        spaceSlug: row.spaceSlug,
        withSubpages: !!row.payload.withSubpages,
        items: row.payload.items.map(({ type, id, title, below }) => {
          const ref = refs.find((one) => one.id === id);
          return {
            type,
            id,
            below,
            // A page can be closed to other people of the space.
            title: isMine || type !== 'doc' ? title : (ref?.title ?? null),
            slugId: ref?.type === 'doc' ? ref.slugId : null,
          };
        }),
        createdAt: row.createdAt,
        decidedAt: row.decidedAt,
        expiresAt: row.expiresAt,
      };
    });
  }

  private async checkRefs(refs: RoomRef[], spaceId: string, user: User) {
    const unique = [...new Map(refs.map((ref) => [ref.id, ref])).values()];
    if (unique.length > MAX_REFS) {
      throw new BadRequestException(`Cite até ${MAX_REFS} itens.`);
    }
    const found = await this.dogy.describeRefs(unique, user);
    if (
      !unique.every(({ id }) =>
        found.some((ref) => ref.id === id && ref.spaceId === spaceId),
      )
    ) {
      throw new BadRequestException(
        'Só dá para citar tarefa, página ou reunião deste espaço.',
      );
    }
    return unique.map(({ type, id }) => ({ type, id }));
  }

  async send(
    author: Author,
    spaceId: string,
    input: { body: string; refs?: RoomRef[]; fileIds?: string[] },
  ) {
    const { user } = author;
    await this.assertOpen(user, spaceId);
    const body = input.body.trim();
    const fileIds = [...new Set(input.fileIds ?? [])];
    if (body.length > MAX_BODY || body.includes('\0')) {
      throw new BadRequestException('Mensagem grande demais ou inválida.');
    }
    if (!body && !input.refs?.length && !fileIds.length) {
      throw new BadRequestException('Escreva alguma coisa.');
    }
    if (!author.agent) {
      await this.limitPerson('room-message', user, PERSON_PER_MINUTE);
    }
    const refs = await this.checkRefs(input.refs ?? [], spaceId, user);
    const { people, agents } = await this.members(user, spaceId);
    const called = findMentions(body, [
      ...people.map(({ id, name }) => ({ id, name, isAgent: false })),
      ...agents
        .filter(({ isOff }) => !isOff)
        .map(({ id, name }) => ({ id, name, isAgent: true })),
    ]).filter(({ id }) => id !== (author.agent?.id ?? user.id));

    const id = await this.db.transaction().execute(async (trx) => {
      if (author.agent) {
        await this.limitAgent(
          trx,
          author.agent.id,
          spaceId,
          called.some(({ isAgent }) => isAgent),
        );
      }
      const message = await this.insert(trx, author, spaceId, { body, refs });
      if (called.length > 0) {
        await trx
          .insertInto('dogyRoomMentions')
          .values(
            called.map((one) => ({
              messageId: message.id,
              agentId: one.isAgent ? one.id : null,
              userId: one.isAgent ? null : one.id,
            })),
          )
          .execute();
      }
      if (fileIds.length > 0) {
        const files = await trx
          .updateTable('dogyRoomFiles')
          .set({ messageId: message.id })
          .where('id', 'in', fileIds)
          .where('spaceId', '=', spaceId)
          .where('userId', '=', user.id)
          .where('messageId', 'is', null)
          .returning('id')
          .execute();
        if (files.length !== fileIds.length) {
          throw new BadRequestException('Anexo não encontrado. Envie de novo.');
        }
      }
      return message.id;
    });
    if (author.agent) await this.working.stop(spaceId, author.agent.id);
    this.announce(spaceId);
    const agentIds = called
      .filter(({ isAgent }) => isAgent)
      .map((agent) => agent.id);
    if (agentIds.length > 0) {
      this.webhook.call(spaceId, id, agentIds);
      this.events.emit(AGENTS_CALLED, {
        spaceId,
        messageId: id,
        agentIds,
        userId: author.agent ? null : user.id,
      } satisfies AgentsCalled);
    }
    return {
      id,
      called: called.map(({ name }) => name),
    };
  }

  insert(
    db: KyselyDB,
    { user, agent }: Author,
    spaceId: string,
    values: { body: string; refs?: RoomRef[]; decisionId?: string },
  ) {
    return db
      .insertInto('dogyRoomMessages')
      .values({
        workspaceId: user.workspaceId,
        spaceId,
        userId: agent ? null : user.id,
        agentId: agent?.id ?? null,
        byAgent: !!agent,
        authorName: agent?.name ?? user.name ?? '',
        body: values.body,
        refs: asJson(values.refs ?? []),
        decisionId: values.decisionId ?? null,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
  }

  /** Stops a flood, and two agents that answer each other without an end. */
  private async limitPerson(kind: string, user: User, perMinute: number) {
    if (await isOverLimit(this.redis, kind, user.id, perMinute)) {
      throw new HttpException(
        `Você passou de ${perMinute} por minuto. Espere um pouco e tente de novo.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async assertRoomForFile(user: User, bytes: number) {
    const { used } = await this.db
      .selectFrom('dogyRoomFiles')
      .select(sql<string>`coalesce(sum(size), 0)`.as('used'))
      .where('userId', '=', user.id)
      .where('createdAt', '>', new Date(Date.now() - DAY_MS))
      .executeTakeFirstOrThrow();
    if (Number(used) + bytes > FILE_BYTES_PER_DAY) {
      throw new HttpException(
        'Você passou de 1 GB de anexos em 24 horas. Tente de novo mais tarde.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async limitAgent(
    trx: KyselyDB,
    agentId: string,
    spaceId: string,
    callsAgent: boolean,
  ) {
    // One agent at a time in a room, so that each one counts the others.
    await sql`select pg_advisory_xact_lock(hashtextextended(${`dogy-room:${spaceId}`}, 0))`.execute(
      trx,
    );
    const { minute, hour } = await trx
      .selectFrom('dogyRoomMessages')
      .select([
        sql<number>`count(*) filter (where created_at > now() - interval '1 minute')::int`.as(
          'minute',
        ),
        sql<number>`count(*)::int`.as('hour'),
      ])
      .where('agentId', '=', agentId)
      .where(sql<boolean>`created_at > now() - interval '1 hour'`)
      .executeTakeFirstOrThrow();
    if (minute >= AGENT_PER_MINUTE || hour >= AGENT_PER_HOUR) {
      throw new BadRequestException(
        `Limite de mensagens: ${AGENT_PER_MINUTE} por minuto e ${AGENT_PER_HOUR} por hora. Espere antes de escrever de novo.`,
      );
    }
    const { alone, toAgents } = await trx
      .selectFrom('dogyRoomMessages as message')
      .select([
        sql<number>`count(*)::int`.as('alone'),
        sql<number>`count(*) filter (where exists (
          select 1 from dogy_room_mentions mention
          where mention.message_id = message.id and mention.agent_id is not null
        ))::int`.as('toAgents'),
      ])
      .where('message.spaceId', '=', spaceId)
      .where('message.byAgent', '=', true)
      .where('message.decisionId', 'is', null)
      .where(
        sql<boolean>`message.id > coalesce((
          select person.id from dogy_room_messages person
          where person.space_id = ${spaceId} and not person.by_agent
          order by person.id desc limit 1
        ), '00000000-0000-0000-0000-000000000000')`,
      )
      .executeTakeFirstOrThrow();
    if (alone >= AGENTS_ALONE || (callsAgent && toAgents >= AGENT_TO_AGENT)) {
      throw new BadRequestException(
        'Os agentes já conversaram bastante sem uma pessoa. Pare aqui e espere uma pessoa escrever na Sala.',
      );
    }
  }

  /** The author, the owner of the agent, or who manages the space. */
  async remove(id: string, user: User) {
    const message = await this.db
      .selectFrom('dogyRoomMessages as message')
      .leftJoin('dogyAgents as agent', 'agent.id', 'message.agentId')
      .select([
        'message.spaceId',
        'message.userId',
        'message.decisionId',
        'agent.ownerId',
      ])
      .where('message.id', '=', id)
      .where('message.workspaceId', '=', user.workspaceId)
      .where('message.deletedAt', 'is', null)
      .executeTakeFirst();
    if (!message) throw new NotFoundException('Mensagem não encontrada.');
    const canManage = await this.canManage(user, message.spaceId);
    if (message.decisionId) {
      throw new BadRequestException('Um pedido de decisão fica no histórico.');
    }
    if (
      !canManage &&
      message.userId !== user.id &&
      message.ownerId !== user.id
    ) {
      throw new ForbiddenException('Você só apaga as suas mensagens.');
    }
    const files = await this.db.transaction().execute(async (trx) => {
      await trx
        .updateTable('dogyRoomMessages')
        .set({ body: '', refs: asJson([]), deletedAt: new Date() })
        .where('id', '=', id)
        .execute();
      await trx
        .deleteFrom('dogyRoomMentions')
        .where('messageId', '=', id)
        .execute();
      return trx
        .deleteFrom('dogyRoomFiles')
        .where('messageId', '=', id)
        .returning('path')
        .execute();
    });
    this.announce(message.spaceId);
    await this.deleteStored(files);
  }

  // Files

  async saveFile(req: any, spaceId: string, user: User) {
    await this.assertOpen(user, spaceId);
    await this.limitPerson('room-file', user, FILES_PER_MINUTE);
    await this.assertRoomForFile(user, 1);
    let data: Buffer;
    let file: any;
    try {
      file = await req.file({ limits: { fileSize: MAX_FILE_BYTES, files: 1 } });
      data = await file?.toBuffer();
    } catch (err: any) {
      if (err?.statusCode === 413) {
        throw new PayloadTooLargeException('O anexo passa de 25 MB.');
      }
      throw err;
    }
    if (!data?.length) throw new BadRequestException('Envie um arquivo.');
    await this.assertRoomForFile(user, data.length);
    const mime = String(file.mimetype ?? '').split(';')[0];
    const path = `${user.workspaceId}/dogy/rooms/${spaceId}/${randomUUID()}`;
    await this.storage.upload(path, data);
    return this.db
      .insertInto('dogyRoomFiles')
      .values({
        workspaceId: user.workspaceId,
        spaceId,
        userId: user.id,
        name:
          sanitizeFileName(file.filename ?? '', { preserveSpaces: true })
            .replace(/[\p{Cc}\p{Cf}]/gu, '')
            .slice(-200) || 'arquivo',
        mime: /^[\w.+-]+\/[\w.+-]+$/.test(mime)
          ? mime
          : 'application/octet-stream',
        size: data.length,
        path,
      })
      .returning(['id', 'name', 'mime', 'size'])
      .executeTakeFirstOrThrow();
  }

  /** Before it is sent, only who uploaded the file sees it. */
  async findFile(id: string, user: User) {
    const file = await this.db
      .selectFrom('dogyRoomFiles')
      .selectAll()
      .where('id', '=', id)
      .where('workspaceId', '=', user.workspaceId)
      .where((eb) =>
        eb.or([eb('messageId', 'is not', null), eb('userId', '=', user.id)]),
      )
      .executeTakeFirst();
    if (!file) throw new NotFoundException('Anexo não encontrado.');
    await this.assertOpen(user, file.spaceId);
    return file;
  }

  readFile(file: { path: string }) {
    return this.storage.read(file.path);
  }

  private async deleteStored(files: { path: string }[]) {
    for (const { path } of files) {
      try {
        await this.storage.delete(path);
      } catch (err) {
        this.logger.error('Could not delete a file of a room', err);
      }
    }
  }

  /** Files that were chosen, but whose message was never sent. */
  @Interval('dogy-room-files-cleanup', DAY_MS)
  async deleteUnsentFiles() {
    try {
      await this.deleteStored(
        await this.db
          .deleteFrom('dogyRoomFiles')
          .where('messageId', 'is', null)
          .where('createdAt', '<', new Date(Date.now() - DAY_MS))
          .returning('path')
          .execute(),
      );
    } catch (err) {
      this.logger.error('Could not delete unsent files of rooms', err);
    }
  }

  // What waits for an agent

  private waitingMentions(agentId: string, spaceIds: string[]) {
    return this.db
      .selectFrom('dogyRoomMentions as mention')
      .innerJoin('dogyRoomMessages as message', 'message.id', 'messageId')
      .innerJoin('dogyRooms as room', 'room.spaceId', 'message.spaceId')
      .where('mention.agentId', '=', agentId)
      .where('mention.seenAt', 'is', null)
      .where('message.deletedAt', 'is', null)
      .where('room.enabled', '=', true)
      .where('message.spaceId', 'in', spaceIds);
  }

  private waitingAnswers(agentId: string, spaceIds: string[]) {
    return this.db
      .selectFrom('dogyDecisions')
      .where('agentId', '=', agentId)
      .where('spaceId', 'in', spaceIds)
      .where('answerSeenAt', 'is', null)
      .where('status', 'in', ['aprovada', 'recusada', 'mudanca', 'falhou']);
  }

  /** Ids of the oldest calls and answers that the agent did not see yet. */
  async waitingFor(agentId: string, spaceIds: string[], max = 20) {
    if (spaceIds.length === 0) return { messageIds: [], decisionIds: [] };
    const [messages, decisions] = await Promise.all([
      this.waitingMentions(agentId, spaceIds)
        .select('message.id')
        .orderBy('message.id')
        .limit(max)
        .execute(),
      this.waitingAnswers(agentId, spaceIds)
        .select('id')
        .orderBy('id')
        .limit(max)
        .execute(),
    ]);
    return {
      messageIds: messages.map(({ id }) => id),
      decisionIds: decisions.map(({ id }) => id),
    };
  }

  /** Shows in the room that the agent is at work, or takes the sign away. */
  async setWorking(
    { user, agent }: Author,
    spaceId: string,
    isOn: boolean,
    text?: string,
  ) {
    await this.assertOpen(user, spaceId);
    if (isOn) await this.working.start(spaceId, agent.id, text);
    else await this.working.stop(spaceId, agent.id);
    this.announce(spaceId);
  }

  /** An agent that gets a call for the first time shows as working on it. */
  async markSeen(
    agentId: string,
    seen: { messageIds?: string[]; decisionIds?: string[] },
  ) {
    if (seen.messageIds?.length) {
      const calls = await this.db
        .updateTable('dogyRoomMentions as mention')
        .from('dogyRoomMessages as message')
        .set({ seenAt: new Date() })
        .whereRef('message.id', '=', 'mention.messageId')
        .where('mention.agentId', '=', agentId)
        .where('mention.messageId', 'in', seen.messageIds)
        .where('mention.seenAt', 'is', null)
        .returning('message.spaceId')
        .execute();
      for (const id of new Set(calls.map(({ spaceId }) => spaceId))) {
        await this.working.start(id, agentId);
        this.announce(id);
      }
    }
    if (seen.decisionIds?.length) {
      await this.db
        .updateTable('dogyDecisions')
        .set({ answerSeenAt: new Date() })
        .where('agentId', '=', agentId)
        .where('id', 'in', seen.decisionIds)
        .where('answerSeenAt', 'is', null)
        .where('decidedAt', 'is not', null)
        .execute();
    }
  }

  /** The screens read again, each one with its own access. */
  announce(spaceId: string) {
    try {
      this.ws.emitToSpace(spaceId, { operation: 'dogyRoom', spaceId });
    } catch (err) {
      this.logger.warn(`Could not announce a change of a room: ${err}`);
    }
  }
}
