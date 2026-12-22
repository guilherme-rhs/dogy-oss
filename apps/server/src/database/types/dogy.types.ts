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
  completedAt: Generated<Timestamp | null>;
  projectId: string | null;
  featureId: string | null;
  position: Generated<number>;
  isExample: Generated<boolean>;
  deletedAt: Timestamp | null;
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
  isExample: Generated<boolean>;
  deletedAt: Timestamp | null;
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
  excerpt: string | null;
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
  spaceIds: string[] | null;
  expiresAt: Timestamp | null;
  lastUsedAt: Timestamp | null;
  revokedAt: Timestamp | null;
  createdAt: Generated<Timestamp>;
}

export interface DogyAccessTokenUses {
  id: Generated<string>;
  tokenId: string;
  action: string;
  outcome: string;
  createdAt: Generated<Timestamp>;
}
