import { DB } from '@dogy/db/types/db';
import { PageEmbeddings } from '@dogy/db/types/embeddings.types';
import {
  DogyAccessTokens,
  DogyAccessTokenUses,
  DogyAgents,
  DogyContexts,
  DogyDecisions,
  DogyFeatures,
  DogyLinks,
  DogyMeetings,
  DogyPageVersions,
  DogyProjects,
  DogyRoomFiles,
  DogyRoomMentions,
  DogyRoomMessages,
  DogyRoomReads,
  DogyRooms,
  DogyTranscriptionSettings,
  DogyTranscriptSegments,
  DogyWorkItems,
} from '@dogy/db/types/dogy.types';

export interface DbInterface extends DB {
  pageEmbeddings: PageEmbeddings;
  dogyWorkItems: DogyWorkItems;
  dogyProjects: DogyProjects;
  dogyFeatures: DogyFeatures;
  dogyMeetings: DogyMeetings;
  dogyTranscriptSegments: DogyTranscriptSegments;
  dogyTranscriptionSettings: DogyTranscriptionSettings;
  dogyContexts: DogyContexts;
  dogyLinks: DogyLinks;
  dogyPageVersions: DogyPageVersions;
  dogyAccessTokens: DogyAccessTokens;
  dogyAccessTokenUses: DogyAccessTokenUses;
  dogyAgents: DogyAgents;
  dogyRooms: DogyRooms;
  dogyRoomMessages: DogyRoomMessages;
  dogyRoomMentions: DogyRoomMentions;
  dogyRoomFiles: DogyRoomFiles;
  dogyRoomReads: DogyRoomReads;
  dogyDecisions: DogyDecisions;
}
