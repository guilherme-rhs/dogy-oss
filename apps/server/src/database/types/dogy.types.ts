import { ColumnType } from 'kysely';

// Same helper as in db.d.ts: a column that the database can fill in.
type Generated<T> =
  T extends ColumnType<infer S, infer I, infer U>
    ? ColumnType<S, I | undefined, U>
    : ColumnType<T, T | undefined, T>;

type Timestamp = ColumnType<Date, Date | string, Date | string>;

interface DogyBase {
  id: Generated<string>;
  workspaceId: string;
  creatorId: string | null;
  createdAt: Generated<Timestamp>;
  updatedAt: Generated<Timestamp>;
}

export interface DogyWorkItems extends DogyBase {
  spaceId: string;
  number: number;
  type: Generated<string>;
  title: string;
  description: string | null;
  status: Generated<string>;
  priority: Generated<string>;
  assigneeName: string | null;
  dueDate: ColumnType<Date | null, string | null, string | null>;
  plannedDate: ColumnType<Date | null, string | null, string | null>;
  startDate: ColumnType<Date | null, string | null, string | null>;
  completedAt: Generated<Timestamp | null>;
  projectId: string | null;
  featureId: string | null;
  position: Generated<number>;
  isExample: Generated<boolean>;
  deletedAt: Timestamp | null;
}

/** The task before a change by an agent, so that a person can undo it. */
export interface DogyItemChanges {
  id: Generated<string>;
  workspaceId: string;
  itemId: string;
  agentId: string | null;
  author: string;
  before: Record<string, string | null>;
  after: Record<string, string | null>;
  createdAt: Generated<Timestamp>;
  undoneAt: Timestamp | null;
}

export interface DogyProjects extends DogyBase {
  spaceId: string;
  pageId: string | null;
  name: string;
  ownerName: string | null;
  summary: string | null;
  isExample: Generated<boolean>;
  deletedAt: Timestamp | null;
}

export interface DogyFeatures extends DogyBase {
  projectId: string;
  pageId: string | null;
  name: string;
  position: Generated<number>;
  deletedAt: Timestamp | null;
}

export interface DogyMeetings extends DogyBase {
  spaceId: string;
  title: string;
  startsAt: Timestamp;
  participants: string | null;
  notes: string | null;
  audioPath: string | null;
  audioMime: string | null;
  audioSize: number | null;
  /** The only one who gets the speech and the audio. */
  transcriptOwnerId: string | null;
  topics: Generated<string[]>;
  demands: Generated<string[]>;
  /** Only the owner reads it, until it is confirmed. */
  digestDraft: MeetingDigest | null;
  transcriptionStatus: string | null;
  transcriptionMode: string | null;
  transcriptionProgress: number | null;
  transcriptionSeconds: number | null;
  transcriptionError: string | null;
  isExample: Generated<boolean>;
  deletedAt: Timestamp | null;
}

/** What a meeting was about. The person reviews it before others see it. */
export interface MeetingDigest {
  summary: string;
  topics: string[];
  demands: string[];
  tasks: { title: string; assigneeName: string | null }[];
}

export interface DogyTranscriptionSettings {
  id: Generated<string>;
  workspaceId: string;
  /** Null is the whole company. */
  userId: string | null;
  mode: string | null;
  model: string | null;
  /** Encrypted. No route returns it. */
  apiKey: string | null;
  apiKeySavedAt: Timestamp | null;
  updatedById: string | null;
  updatedAt: Generated<Timestamp>;
}

export interface DogyTranscriptSegments {
  id: Generated<string>;
  meetingId: string;
  idx: number;
  speaker: string | null;
  startMs: number | null;
  endMs: number | null;
  text: string;
}

export interface DogyContexts extends DogyBase {
  spaceId: string;
  name: string;
  description: string | null;
  isExample: Generated<boolean>;
}

export interface DogyLinks extends DogyBase {
  sourceType: string;
  sourceId: string;
  targetType: string;
  targetId: string;
  /** Speech: only for the owner of the meeting's transcript. */
  excerpt: string | null;
  /** The task's text from before it lost the speech. For the same person. */
  originalDescription: string | null;
}

export interface DogyPageVersions {
  pageId: string;
  audience: string;
  content: string;
  updatedById: string | null;
  updatedAt: Generated<Timestamp>;
}

export interface DogyAccessTokens {
  id: Generated<string>;
  workspaceId: string;
  userId: string;
  name: string;
  tokenHash: string;
  canWrite: Generated<boolean>;
  kind: Generated<'mcp' | 'extensao'>;
  spaceIds: string[] | null;
  expiresAt: Timestamp | null;
  lastUsedAt: Timestamp | null;
  revokedAt: Timestamp | null;
  createdAt: Generated<Timestamp>;
  /** With one, the agent's permissions count, not those of this row. */
  agentId: string | null;
  refreshHash: string | null;
  previousRefreshHash: string | null;
  refreshedAt: Timestamp | null;
  refreshExpiresAt: Timestamp | null;
  clientIdHash: string | null;
}

export type RunsIn = 'interno' | 'externo';

export interface DogyAgents {
  id: Generated<string>;
  workspaceId: string;
  ownerId: string;
  name: string;
  program: Generated<string>;
  canCreate: Generated<boolean>;
  canEdit: Generated<boolean>;
  spaceIds: string[] | null;
  wakeHash: string | null;
  purpose: string | null;
  instructions: string | null;
  autoReply: Generated<boolean>;
  webhookUrl: string | null;
  /** Encrypted. */
  webhookSecret: string | null;
  webhookSavedAt: Timestamp | null;
  /** Why the last notice did not arrive. */
  webhookError: 'assinatura' | 'recusado' | 'sem_resposta' | null;
  /** 'interno': Dogy runs it. 'externo': a program of the person does. */
  runsIn: ColumnType<RunsIn, RunsIn | undefined, RunsIn>;
  lastSeenAt: Timestamp | null;
  disabledAt: Timestamp | null;
  disabledById: string | null;
  deletedAt: Timestamp | null;
  createdAt: Generated<Timestamp>;
}

/**
 * Which Claude login the engine uses: the one that Claude Code already has in
 * this computer, the one made with the button of Dogy, or none.
 */
export type ClaudeLogin = 'pc' | 'dogy' | 'nenhum';

export interface DogyEngineSettings {
  userId: string;
  workspaceId: string;
  enabled: Generated<boolean>;
  login: ColumnType<ClaudeLogin, ClaudeLogin | undefined, ClaudeLogin>;
  /** Encrypted. */
  apiKey: string | null;
  apiKeySavedAt: Timestamp | null;
  /** The plan has no more use until then. */
  limitedUntil: Timestamp | null;
  updatedAt: Generated<Timestamp>;
}

export type RunError =
  | 'limite'
  | 'conta'
  | 'tempo'
  | 'voltas'
  | 'interrompido'
  | 'falha';

/** One call of an agent that Dogy runs. The open ones are the queue. */
export interface DogyAgentRuns {
  id: Generated<string>;
  agentId: string;
  spaceId: string;
  messageId: string;
  state: Generated<
    'fila' | 'rodando' | 'espera' | 'feito' | 'erro' | 'cancelado'
  >;
  error: RunError | null;
  tries: Generated<number>;
  /** Only for 'espera'. */
  runAfter: Timestamp | null;
  startedAt: Timestamp | null;
  beatAt: Timestamp | null;
  finishedAt: Timestamp | null;
  turns: number | null;
  createdAt: Generated<Timestamp>;
}

export interface DogyRooms {
  spaceId: string;
  workspaceId: string;
  enabled: Generated<boolean>;
  updatedById: string | null;
  updatedAt: Generated<Timestamp>;
}

export type RefType = 'task' | 'doc' | 'meeting';
export interface RoomRef {
  type: RefType;
  id: string;
}

export interface DogyRoomMessages {
  id: Generated<string>;
  workspaceId: string;
  spaceId: string;
  userId: string | null;
  agentId: string | null;
  authorName: string;
  byAgent: Generated<boolean>;
  body: string;
  refs: Generated<RoomRef[]>;
  decisionId: string | null;
  createdAt: Generated<Timestamp>;
  deletedAt: Timestamp | null;
}

export interface DogyRoomMentions {
  id: Generated<string>;
  messageId: string;
  agentId: string | null;
  userId: string | null;
  seenAt: Timestamp | null;
}

export interface DogyRoomFiles {
  id: Generated<string>;
  workspaceId: string;
  spaceId: string;
  messageId: string | null;
  userId: string | null;
  name: string;
  mime: string;
  size: number;
  path: string;
  createdAt: Generated<Timestamp>;
}

export interface DogyRoomReads {
  userId: string;
  spaceId: string;
  readAt: Generated<Timestamp>;
}

/** An item of a decision, as it was when the agent asked. */
export interface DecisionItem extends RoomRef {
  title: string;
  /** Changes with any edit of the item, or of the pages under it. */
  mark: string;
  /** Pages under this one, which go with it. */
  below: number;
}

export interface DecisionPayload {
  items: DecisionItem[];
  /** Only for publishing. */
  withSubpages?: boolean;
}

export type DecisionAction = 'apagar' | 'publicar' | 'outra';
export type DecisionStatus =
  | 'pendente'
  | 'executando'
  | 'aprovada'
  | 'recusada'
  | 'mudanca'
  | 'cancelada'
  | 'falhou';

export interface DogyDecisions {
  id: Generated<string>;
  workspaceId: string;
  spaceId: string;
  agentId: string;
  ownerId: string;
  action: DecisionAction;
  title: string;
  reason: string | null;
  payload: DecisionPayload;
  status: Generated<DecisionStatus>;
  note: string | null;
  result: string | null;
  decidedAt: Timestamp | null;
  executedAt: Timestamp | null;
  answerSeenAt: Timestamp | null;
  expiresAt: Timestamp;
  createdAt: Generated<Timestamp>;
}

export interface DogyAccessTokenUses {
  id: Generated<string>;
  /** One of the two: the agents that Dogy runs have no token. */
  tokenId: string | null;
  agentId: string | null;
  action: string;
  outcome: string;
  createdAt: Generated<Timestamp>;
}
