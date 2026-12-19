import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectKysely } from 'nestjs-kysely';
import { RawBuilder, SelectQueryBuilder, sql } from 'kysely';
import { KyselyDB } from '@dogy/db/types/kysely.types';
import { User } from '@dogy/db/types/entity.types';
import { SpaceMemberRepo } from '@dogy/db/repos/space/space-member.repo';
import { PagePermissionRepo } from '@dogy/db/repos/page/page-permission.repo';
import { PageRepo } from '@dogy/db/repos/page/page.repo';
import SpaceAbilityFactory from '../casl/abilities/space-ability.factory';
import {
  SpaceCaslAction,
  SpaceCaslSubject,
} from '../casl/interfaces/space-ability.type';
import { PageAccessService } from '../page/page-access/page-access.service';
import { StorageService } from '../../integrations/storage/storage.service';
import {
  CreateContextDto,
  CreateItemDto,
  CreateLinkDto,
  CreateMeetingDto,
  EntityType,
  ImportTranscriptDto,
  MoveItemDto,
  SavePageVersionDto,
  TaskFromExcerptDto,
  UpdateItemDto,
  UpdateMeetingDto,
} from './dto/dogy.dto';
import { parseTranscript } from './transcription/transcript-parser';
import {
  TRANSCRIPTION_PROVIDER,
  TranscriptionProvider,
} from './transcription/transcription.provider';

/** A part of a list, filtered in the database. */
export interface ListPart {
  /** Only these spaces, and only if the user is a member of them. */
  spaceIds: string[];
  status?: string;
  /** The row has all the words of this text, with no regard to accents. */
  text?: string;
  from: number;
  size: number;
}

const contains = (column: RawBuilder<unknown>, text: string) =>
  sql<boolean>`strpos(lower(f_unaccent(${column})), lower(f_unaccent(${text}::text))) > 0`;

/** The columns, as one text, have each word of the text. */
const containsWords = (column: RawBuilder<unknown>, text: string) =>
  sql<boolean>`(${sql.join(
    text
      .trim()
      .split(/\s+/)
      .map((word) => contains(column, word)),
    sql` and `,
  )})`;

interface GraphNodeSpace {
  spaceId: string;
  spaceSlug: string;
  spaceName: string;
}

export interface GraphNode extends GraphNodeSpace {
  id: string;
  type: EntityType;
  label: string;
  url: string | null;
  isExample: boolean;
  /** Only pages have these. */
  createdAt?: Date;
  excerpt?: string | null;
}

@Injectable()
export class DogyService {
  constructor(
    @InjectKysely() private readonly db: KyselyDB,
    private readonly spaceMemberRepo: SpaceMemberRepo,
    private readonly spaceAbility: SpaceAbilityFactory,
    private readonly pagePermissionRepo: PagePermissionRepo,
    private readonly pageRepo: PageRepo,
    private readonly pageAccess: PageAccessService,
    private readonly storage: StorageService,
    @Inject(TRANSCRIPTION_PROVIDER)
    private readonly transcription: TranscriptionProvider,
  ) {}

  // Spaces: every read is limited to the user's spaces, every change needs
  // the same permission as editing a page of that space.

  private async canEditSpace(user: User, spaceId: string) {
    const ability = await this.spaceAbility.createForUser(user, spaceId, {
      skipCache: true, // a lost role counts at once
    });
    return ability.can(SpaceCaslAction.Edit, SpaceCaslSubject.Page);
  }

  private async assertCanEditSpace(user: User, spaceId: string) {
    if (!(await this.canEditSpace(user, spaceId))) {
      throw new ForbiddenException();
    }
  }

  /** Refuses a space the user is not a member of. No space means all of theirs. */
  private async assertMember(user: User, spaceId?: string) {
    if (spaceId) {
      await this.spaceAbility.createForUser(user, spaceId, { skipCache: true });
    }
  }

  // Work items

  private itemQuery(user: User) {
    return this.db
      .selectFrom('dogyWorkItems')
      .innerJoin('spaces', 'spaces.id', 'dogyWorkItems.spaceId')
      .select([
        'dogyWorkItems.id',
        'dogyWorkItems.spaceId',
        'spaces.slug as spaceSlug',
        'spaces.name as spaceName',
        'number',
        'type',
        'title',
        'dogyWorkItems.description',
        'status',
        'priority',
        'assigneeName',
        'position',
        'isExample',
        'dogyWorkItems.createdAt',
        'dogyWorkItems.updatedAt',
      ])
      .select(sql<string | null>`to_char(due_date, 'YYYY-MM-DD')`.as('dueDate'))
      .where('dogyWorkItems.workspaceId', '=', user.workspaceId)
      .where('dogyWorkItems.deletedAt', 'is', null)
      .where(
        'dogyWorkItems.spaceId',
        'in',
        this.spaceMemberRepo.getUserSpaceIdsQuery(user.id),
      );
  }

  async listItems(user: User, spaceId?: string) {
    await this.assertMember(user, spaceId);
    return this.itemQuery(user)
      .$if(!!spaceId, (qb) => qb.where('dogyWorkItems.spaceId', '=', spaceId))
      .orderBy('position')
      .orderBy('dogyWorkItems.id')
      .execute();
  }

  /** Like listItems, but one part at a time. */
  findItems(user: User, { status, text, ...part }: ListPart) {
    return this.readPart(
      this.itemQuery(user)
        .where('dogyWorkItems.spaceId', 'in', part.spaceIds)
        .$if(!!status, (qb) => qb.where('status', '=', status))
        .$if(!!text, (qb) =>
          qb.where(
            containsWords(
              sql`concat_ws(' ', 'DOG-' || number, title, dogy_work_items.description)`,
              text,
            ),
          ),
        )
        .orderBy('position')
        .orderBy('dogyWorkItems.id'),
      part,
    );
  }

  private async readPart<DB, TB extends keyof DB, Row>(
    query: SelectQueryBuilder<DB, TB, Row>,
    { from, size }: Pick<ListPart, 'from' | 'size'>,
  ) {
    const [rows, { total }] = await Promise.all([
      query.offset(from).limit(size).execute(),
      query
        .clearSelect()
        .clearOrderBy()
        .select(sql<number>`count(*)::int`.as('total'))
        .executeTakeFirstOrThrow() as Promise<{ total: number }>,
    ]);
    return { rows, total };
  }

  async getItem(id: string, user: User) {
    const item = await this.itemQuery(user)
      .where('dogyWorkItems.id', '=', id)
      .executeTakeFirst();
    if (!item) throw new NotFoundException('Work item not found');
    return item;
  }

  async createItem(
    dto: CreateItemDto,
    user: User,
    origin?: { meetingId: string; excerpt: string },
  ) {
    await this.assertCanEditSpace(user, dto.spaceId);
    const status = dto.status ?? 'a_fazer';
    const id = await this.db.transaction().execute(async (trx) => {
      // One creation at a time per workspace, so numbers do not repeat.
      await sql`select pg_advisory_xact_lock(hashtext(${'dogy:' + user.workspaceId}))`.execute(
        trx,
      );
      const { next, last } = await trx
        .selectFrom('dogyWorkItems')
        .select([
          sql<number>`coalesce(max(number), 0) + 1`.as('next'),
          sql<number>`coalesce(max(position) filter (where status = ${status}), 0)`.as(
            'last',
          ),
        ])
        .where('workspaceId', '=', user.workspaceId)
        .executeTakeFirstOrThrow();
      const row = await trx
        .insertInto('dogyWorkItems')
        .values({
          workspaceId: user.workspaceId,
          spaceId: dto.spaceId,
          creatorId: user.id,
          number: next,
          position: last + 1000,
          status,
          title: dto.title.trim(),
          description: dto.description || null,
          type: dto.type ?? 'tarefa',
          priority: dto.priority ?? 'media',
          assigneeName: dto.assigneeName?.trim() || null,
          dueDate: dto.dueDate || null,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      if (origin) {
        await trx
          .insertInto('dogyLinks')
          .values({
            workspaceId: user.workspaceId,
            creatorId: user.id,
            sourceType: 'meeting',
            sourceId: origin.meetingId,
            targetType: 'task',
            targetId: row.id,
            excerpt: origin.excerpt,
          })
          .execute();
      }
      return row.id;
    });
    return this.getItem(id, user);
  }

  async updateItem(dto: UpdateItemDto, user: User) {
    const { id, ...changes } = dto;
    await this.assertCanEditSpace(user, (await this.getItem(id, user)).spaceId);
    await this.db
      .updateTable('dogyWorkItems')
      .set({ ...changes, updatedAt: new Date() })
      .where('id', '=', id)
      .where('workspaceId', '=', user.workspaceId)
      .execute();
    return this.getItem(id, user);
  }

  moveItem(dto: MoveItemDto, user: User) {
    return this.updateItem(dto, user);
  }

  async deleteItem(id: string, user: User) {
    await this.assertCanEditSpace(user, (await this.getItem(id, user)).spaceId);
    await this.db
      .updateTable('dogyWorkItems')
      .set({ deletedAt: new Date() })
      .where('id', '=', id)
      .where('workspaceId', '=', user.workspaceId)
      .execute();
  }

  // Meetings

  private meetingQuery(user: User) {
    return this.db
      .selectFrom('dogyMeetings')
      .innerJoin('spaces', 'spaces.id', 'dogyMeetings.spaceId')
      .select((eb) => [
        'dogyMeetings.id',
        'dogyMeetings.spaceId',
        'spaces.slug as spaceSlug',
        'spaces.name as spaceName',
        'title',
        'startsAt',
        'participants',
        'notes',
        'audioMime',
        'audioSize',
        'isExample',
        'dogyMeetings.updatedAt',
        eb
          .selectFrom('dogyTranscriptSegments')
          .whereRef('meetingId', '=', 'dogyMeetings.id')
          .select(sql<number>`count(*)::int`.as('count'))
          .as('segmentCount'),
      ])
      .where('dogyMeetings.workspaceId', '=', user.workspaceId)
      .where('dogyMeetings.deletedAt', 'is', null)
      .where(
        'dogyMeetings.spaceId',
        'in',
        this.spaceMemberRepo.getUserSpaceIdsQuery(user.id),
      );
  }

  async listMeetings(user: User, spaceId?: string) {
    await this.assertMember(user, spaceId);
    return this.meetingQuery(user)
      .$if(!!spaceId, (qb) => qb.where('dogyMeetings.spaceId', '=', spaceId))
      .orderBy('startsAt', 'desc')
      .execute();
  }

  /**
   * Like listMeetings, but one part at a time. A text also finds the meetings
   * where someone said it, and then "spoken" is the first line with it.
   */
  findMeetings(user: User, { text, ...part }: ListPart) {
    const spoken = sql`(
      select left(segment.text, 200)
      from dogy_transcript_segments segment
      where segment.meeting_id = dogy_meetings.id
        and ${contains(sql`segment.text`, text ?? '')}
      order by segment.idx
      limit 1
    )`;
    return this.readPart(
      this.meetingQuery(user)
        .where('dogyMeetings.spaceId', 'in', part.spaceIds)
        .select((text ? spoken : sql`null`).$castTo<string | null>().as('spoken'))
        .$if(!!text, (qb) =>
          qb.where((eb) =>
            eb.or([
              sql<boolean>`${spoken} is not null`,
              containsWords(
                sql`concat_ws(' ', title, participants, notes)`,
                text,
              ),
            ]),
          ),
        )
        .orderBy('startsAt', 'desc')
        .orderBy('dogyMeetings.id'),
      part,
    );
  }

  private async findMeeting(id: string, user: User) {
    const meeting = await this.meetingQuery(user)
      .where('dogyMeetings.id', '=', id)
      .executeTakeFirst();
    if (!meeting) throw new NotFoundException('Meeting not found');
    return meeting;
  }

  private async assertCanEditMeeting(id: string, user: User) {
    const meeting = await this.findMeeting(id, user);
    await this.assertCanEditSpace(user, meeting.spaceId);
  }

  async getMeeting(id: string, user: User) {
    const meeting = await this.findMeeting(id, user);
    const segments = await this.db
      .selectFrom('dogyTranscriptSegments')
      .select(['id', 'speaker', 'startMs', 'endMs', 'text'])
      .where('meetingId', '=', id)
      .orderBy('idx')
      .execute();
    return {
      ...meeting,
      segments,
      transcriptionConfigured: this.transcription.configured,
    };
  }

  async createMeeting(dto: CreateMeetingDto, user: User) {
    await this.assertCanEditSpace(user, dto.spaceId);
    const { id } = await this.db
      .insertInto('dogyMeetings')
      .values({
        workspaceId: user.workspaceId,
        spaceId: dto.spaceId,
        creatorId: user.id,
        title: dto.title.trim(),
        startsAt: dto.startsAt,
        participants: dto.participants || null,
        notes: dto.notes || null,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    return this.getMeeting(id, user);
  }

  async updateMeeting(dto: UpdateMeetingDto, user: User) {
    const { id, ...changes } = dto;
    await this.assertCanEditMeeting(id, user);
    await this.db
      .updateTable('dogyMeetings')
      .set({ ...changes, updatedAt: new Date() })
      .where('id', '=', id)
      .where('workspaceId', '=', user.workspaceId)
      .execute();
    return this.getMeeting(id, user);
  }

  async deleteMeeting(id: string, user: User) {
    await this.assertCanEditMeeting(id, user);
    await this.db
      .updateTable('dogyMeetings')
      .set({ deletedAt: new Date() })
      .where('id', '=', id)
      .where('workspaceId', '=', user.workspaceId)
      .execute();
  }

  async saveAudio(id: string, user: User, audio: Buffer, mime: string) {
    await this.assertCanEditMeeting(id, user);
    const path = `${user.workspaceId}/dogy/meetings/${id}`;
    await this.storage.upload(path, audio);
    await this.db
      .updateTable('dogyMeetings')
      .set({
        audioPath: path,
        audioMime: mime,
        audioSize: audio.length,
        updatedAt: new Date(),
      })
      .where('id', '=', id)
      .where('workspaceId', '=', user.workspaceId)
      .execute();
    return this.getMeeting(id, user);
  }

  async readAudio(id: string, user: User) {
    await this.findMeeting(id, user);
    const row = await this.db
      .selectFrom('dogyMeetings')
      .select(['audioPath', 'audioMime'])
      .where('id', '=', id)
      .where('workspaceId', '=', user.workspaceId)
      .where('deletedAt', 'is', null)
      .executeTakeFirst();
    if (!row?.audioPath) throw new NotFoundException('Audio not found');
    return {
      mime: row.audioMime,
      data: await this.storage.read(row.audioPath),
    };
  }

  async importTranscript(dto: ImportTranscriptDto, user: User) {
    await this.assertCanEditMeeting(dto.meetingId, user);
    const segments = parseTranscript(dto.content);
    if (segments.length === 0) {
      throw new BadRequestException('No speech was found in this transcript');
    }
    await this.db.transaction().execute(async (trx) => {
      await trx
        .deleteFrom('dogyTranscriptSegments')
        .where('meetingId', '=', dto.meetingId)
        .execute();
      const rows = segments.map((segment, idx) => ({
        ...segment,
        idx,
        meetingId: dto.meetingId,
      }));
      // Postgres takes at most 65,535 parameters in one statement.
      for (let i = 0; i < rows.length; i += 1000) {
        await trx
          .insertInto('dogyTranscriptSegments')
          .values(rows.slice(i, i + 1000))
          .execute();
      }
    });
    return this.getMeeting(dto.meetingId, user);
  }

  async taskFromExcerpt(dto: TaskFromExcerptDto, user: User) {
    const { meetingId, segmentIds, ...item } = dto;
    const meeting = await this.getMeeting(meetingId, user);
    const picked = meeting.segments.filter((segment) =>
      segmentIds.includes(segment.id),
    );
    if (picked.length === 0) {
      throw new BadRequestException('Pick at least one excerpt');
    }
    const excerpt = picked
      .map((s) => (s.speaker ? `${s.speaker}: ${s.text}` : s.text))
      .join('\n');
    return this.createItem(
      {
        ...item,
        spaceId: meeting.spaceId,
        description: item.description || excerpt,
      },
      user,
      { meetingId, excerpt },
    );
  }

  // Contexts and links

  async listContexts(user: User, spaceId?: string) {
    await this.assertMember(user, spaceId);
    return this.db
      .selectFrom('dogyContexts')
      .innerJoin('spaces', 'spaces.id', 'dogyContexts.spaceId')
      .select([
        'dogyContexts.id',
        'dogyContexts.name',
        'dogyContexts.description',
        'isExample',
        'dogyContexts.spaceId',
        'spaces.slug as spaceSlug',
        'spaces.name as spaceName',
      ])
      .where('dogyContexts.workspaceId', '=', user.workspaceId)
      .where(
        'dogyContexts.spaceId',
        'in',
        this.spaceMemberRepo.getUserSpaceIdsQuery(user.id),
      )
      .$if(!!spaceId, (qb) => qb.where('dogyContexts.spaceId', '=', spaceId))
      .orderBy('dogyContexts.name')
      .execute();
  }

  async createContext(dto: CreateContextDto, user: User) {
    await this.assertCanEditSpace(user, dto.spaceId);
    const row = await this.db
      .insertInto('dogyContexts')
      .values({
        workspaceId: user.workspaceId,
        spaceId: dto.spaceId,
        creatorId: user.id,
        name: dto.name.trim(),
        description: dto.description || null,
      })
      .onConflict((oc) => oc.columns(['spaceId', 'name']).doNothing())
      .returning(['id', 'name', 'description', 'isExample'])
      .executeTakeFirst();
    if (!row) throw new BadRequestException('This context already exists');
    return row;
  }

  async visibleDocs(user: User, spaceId?: string) {
    const docs = await this.db
      .selectFrom('pages')
      .innerJoin('spaces', 'spaces.id', 'pages.spaceId')
      .select([
        'pages.id',
        'pages.slugId',
        'pages.title',
        'pages.parentPageId',
        'pages.spaceId',
        'pages.createdAt',
        'pages.updatedAt',
        'spaces.slug as spaceSlug',
        'spaces.name as spaceName',
      ])
      .select(sql<string | null>`left(pages.text_content, 280)`.as('excerpt'))
      .where('pages.workspaceId', '=', user.workspaceId)
      .where(
        'pages.spaceId',
        'in',
        this.spaceMemberRepo.getUserSpaceIdsQuery(user.id),
      )
      .$if(!!spaceId, (qb) => qb.where('pages.spaceId', '=', spaceId))
      .where('pages.deletedAt', 'is', null)
      .where('pages.isBase', '=', false)
      .execute();
    const allowed = new Set(
      await this.pagePermissionRepo.filterAccessiblePageIds({
        pageIds: docs.map((doc) => doc.id),
        userId: user.id,
      }),
    );
    return docs.filter((doc) => allowed.has(doc.id));
  }

  /** Everything the user can see, as nodes keyed by id. */
  private async visibleNodes(user: User, spaceId?: string) {
    const [docs, items, meetings, contexts] = await Promise.all([
      this.visibleDocs(user, spaceId),
      this.listItems(user, spaceId),
      this.listMeetings(user, spaceId),
      this.listContexts(user, spaceId),
    ]);
    const space = (row: GraphNodeSpace): GraphNodeSpace => ({
      spaceId: row.spaceId,
      spaceSlug: row.spaceSlug,
      spaceName: row.spaceName,
    });
    const nodes: GraphNode[] = [
      ...docs.map((doc) => ({
        id: doc.id,
        type: 'doc' as const,
        label: doc.title || 'Sem título',
        url: `/s/${doc.spaceSlug}/p/${doc.slugId}`,
        isExample: false,
        createdAt: doc.createdAt,
        excerpt: doc.excerpt,
        ...space(doc),
      })),
      ...items.map((item) => ({
        id: item.id,
        type: 'task' as const,
        label: `DOG-${item.number} ${item.title}`,
        url: `/s/${item.spaceSlug}/gestao?item=${item.id}`,
        isExample: item.isExample,
        ...space(item),
      })),
      ...meetings.map((meeting) => ({
        id: meeting.id,
        type: 'meeting' as const,
        label: meeting.title,
        url: `/s/${meeting.spaceSlug}/reunioes/${meeting.id}`,
        isExample: meeting.isExample,
        ...space(meeting),
      })),
      ...contexts.map((context) => ({
        id: context.id,
        type: 'context' as const,
        label: context.name,
        url: `/s/${context.spaceSlug}/cerebro?foco=${context.id}`,
        isExample: context.isExample,
        ...space(context),
      })),
    ];
    return { docs, nodes: new Map(nodes.map((node) => [node.id, node])) };
  }

  async graph(user: User, spaceId?: string) {
    const { docs, nodes } = await this.visibleNodes(user, spaceId);
    const [spaces, links, backlinks] = await Promise.all([
      this.db
        .selectFrom('spaces')
        .select(['id', 'slug', 'name'])
        .where(
          'id',
          'in',
          this.spaceMemberRepo.getUserSpaceIdsQuery(user.id, {
            excludeArchived: true,
          }),
        )
        .orderBy('name')
        .orderBy('id')
        .execute(),
      this.db
        .selectFrom('dogyLinks')
        .select(['sourceId', 'targetId'])
        .where('workspaceId', '=', user.workspaceId)
        .execute(),
      this.db
        .selectFrom('backlinks')
        .select(['sourcePageId as sourceId', 'targetPageId as targetId'])
        .where('workspaceId', '=', user.workspaceId)
        .execute(),
    ]);
    const edges = [
      ...links.map((link) => ({ ...link, kind: 'ligacao' })),
      ...backlinks.map((link) => ({ ...link, kind: 'mencao' })),
      ...docs.map((doc) => ({
        sourceId: doc.parentPageId,
        targetId: doc.id,
        kind: 'subpagina',
      })),
    ].filter(
      (edge) =>
        edge.sourceId !== edge.targetId &&
        nodes.has(edge.sourceId) &&
        nodes.has(edge.targetId),
    );
    // The spaces come apart from the nodes, so that empty ones are here too.
    return { spaces, nodes: [...nodes.values()], edges };
  }

  async listLinks(type: EntityType, id: string, user: User) {
    const { nodes } = await this.visibleNodes(user);
    if (nodes.get(id)?.type !== type) {
      throw new NotFoundException('Item not found');
    }
    const links = await this.db
      .selectFrom('dogyLinks')
      .select(['id', 'sourceId', 'targetId', 'excerpt'])
      .where('workspaceId', '=', user.workspaceId)
      .where((eb) => eb.or([eb('sourceId', '=', id), eb('targetId', '=', id)]))
      .orderBy('id')
      .execute();
    return links.flatMap((link) => {
      const node = nodes.get(
        link.sourceId === id ? link.targetId : link.sourceId,
      );
      return node ? [{ linkId: link.id, excerpt: link.excerpt, node }] : [];
    });
  }

  /** A link can join two spaces: the user sees both ends and edits one. */
  private async assertCanEditLink(user: User, ends: GraphNode[]) {
    for (const spaceId of new Set(ends.map((node) => node.spaceId))) {
      if (await this.canEditSpace(user, spaceId)) return;
    }
    throw new ForbiddenException();
  }

  async createLink(dto: CreateLinkDto, user: User) {
    const { nodes } = await this.visibleNodes(user);
    if (
      dto.sourceId === dto.targetId ||
      nodes.get(dto.sourceId)?.type !== dto.sourceType ||
      nodes.get(dto.targetId)?.type !== dto.targetType
    ) {
      throw new BadRequestException('These items cannot be linked');
    }
    const pair = [dto.sourceId, dto.targetId];
    await this.assertCanEditLink(
      user,
      pair.map((id) => nodes.get(id)),
    );
    const existing = await this.db
      .selectFrom('dogyLinks')
      .select('id')
      .where('workspaceId', '=', user.workspaceId)
      .where('sourceId', 'in', pair)
      .where('targetId', 'in', pair)
      .executeTakeFirst();
    if (existing) return existing;
    return this.db
      .insertInto('dogyLinks')
      .values({ ...dto, workspaceId: user.workspaceId, creatorId: user.id })
      .returning('id')
      .executeTakeFirstOrThrow();
  }

  async deleteLink(id: string, user: User) {
    const link = await this.db
      .selectFrom('dogyLinks')
      .select(['sourceId', 'targetId'])
      .where('id', '=', id)
      .where('workspaceId', '=', user.workspaceId)
      .executeTakeFirst();
    const { nodes } = await this.visibleNodes(user);
    if (!link || !nodes.has(link.sourceId) || !nodes.has(link.targetId)) {
      throw new NotFoundException('Link not found');
    }
    await this.assertCanEditLink(user, [
      nodes.get(link.sourceId),
      nodes.get(link.targetId),
    ]);
    await this.db.deleteFrom('dogyLinks').where('id', '=', id).execute();
  }

  // Non-tech version of a page

  private async findPage(pageId: string, user: User) {
    const page = await this.pageRepo.findById(pageId);
    if (!page || page.deletedAt || page.workspaceId !== user.workspaceId) {
      throw new NotFoundException('Page not found');
    }
    return page;
  }

  async getPageVersion(pageId: string, user: User) {
    const page = await this.findPage(pageId, user);
    await this.pageAccess.validateCanView(page, user);
    const version = await this.db
      .selectFrom('dogyPageVersions')
      .select(['content', 'updatedAt'])
      .where('pageId', '=', pageId)
      .where('audience', '=', 'nao_tech')
      .executeTakeFirst();
    return version ?? { content: '', updatedAt: null };
  }

  async savePageVersion(dto: SavePageVersionDto, user: User) {
    const page = await this.findPage(dto.pageId, user);
    await this.pageAccess.validateCanEdit(page, user);
    const values = {
      content: dto.content,
      updatedById: user.id,
      updatedAt: new Date(),
    };
    await this.db
      .insertInto('dogyPageVersions')
      .values({ pageId: dto.pageId, audience: 'nao_tech', ...values })
      .onConflict((oc) =>
        oc.columns(['pageId', 'audience']).doUpdateSet(values),
      )
      .execute();
    return this.getPageVersion(dto.pageId, user);
  }
}
