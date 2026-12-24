import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { notifications } from "@mantine/notifications";
import api from "@/lib/api-client";
import { serverMessage } from "./server-message";

export type EntityType = "doc" | "task" | "meeting" | "context";
export type ItemStatus =
  | "a_fazer"
  /** Shown as "Em andamento". */
  | "fazendo"
  | "revisao"
  | "feito";
export type ItemType = "tarefa" | "historia" | "bug" | "ideia" | "melhoria";
export type ItemPriority = "baixa" | "media" | "alta" | "urgente";

/** Where a row lives. The server fills it in. */
export interface InSpace {
  spaceId: string;
  spaceSlug: string;
  spaceName: string;
}

export interface WorkItem extends InSpace {
  id: string;
  number: number;
  type: ItemType;
  title: string;
  description: string | null;
  status: ItemStatus;
  priority: ItemPriority;
  assigneeName: string | null;
  dueDate: string | null;
  /** With it, a card to do is "Planejado"; without, "Não planejado". */
  plannedDate: string | null;
  /** The day the work is planned to start. Never after the due date. */
  startDate: string | null;
  completedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  projectId: string | null;
  featureId: string | null;
  position: number;
  isExample: boolean;
}

/** What an agent changed in a task, with the values before and after. */
export interface ItemChange {
  id: string;
  author: string;
  before: Record<string, string | null>;
  after: Record<string, string | null>;
  createdAt: string;
  undoneAt: string | null;
}

export interface Progress {
  total: number;
  done: number;
  /** Finished work over all work, from 0 to 100. */
  percent: number;
  /** Work in progress. */
  active: number;
}

export interface Feature extends Progress {
  id: string;
  name: string;
  pageId: string | null;
  pageSlugId: string | null;
  position: number;
}

/** Name, icon and color come from the project's root page. */
export interface Project extends InSpace, Progress {
  id: string;
  name: string;
  pageId: string | null;
  pageSlugId: string | null;
  icon: string | null;
  iconImage: string | null;
  color: string | null;
  ownerName: string | null;
  summary: string | null;
  isExample: boolean;
  createdAt: string;
  currentFeatureId: string | null;
  features: Feature[];
}

export interface ProjectDoc {
  id: string;
  slugId: string;
  title: string | null;
  icon: string | null;
  parentPageId: string | null;
  isRoot: boolean;
}

export type WorkItemInput = Partial<
  Omit<WorkItem, "id" | "number" | "position" | "isExample" | "completedAt" | "createdAt" | "updatedAt" | keyof InSpace>
> & { title: string };

export interface Meeting extends InSpace {
  id: string;
  title: string;
  startsAt: string;
  participants: string | null;
  notes: string | null;
  topics: string[];
  demands: string[];
  /** Null too when the audio belongs to someone else. */
  audioMime: string | null;
  audioSize: number | null;
  /** Only who transcribed a meeting ("dono") reads the speech and the audio. */
  transcriptAccess: "dono" | "restrito" | "nenhum";
  transcriptOwnerName: string | null;
  isExample: boolean;
  updatedAt: string;
  segmentCount: number;
  /**
   * Suggested tasks that wait for the review of who transcribed. Null with
   * nothing to review, and for everyone else. Only the list has it.
   */
  suggestedTasks?: number | null;
}

export interface TranscriptSegment {
  id: string;
  speaker: string | null;
  startMs: number | null;
  endMs: number | null;
  text: string;
}

export interface MeetingDigest {
  summary: string;
  topics: string[];
  demands: string[];
  tasks: { title: string; assigneeName: string | null }[];
}

export type TranscriptionMode = "local" | "paga";

export interface MeetingDetails extends Meeting {
  segments: TranscriptSegment[];
  /** Waits for the review of who transcribed. */
  digestDraft: MeetingDigest | null;
  /** Null for who did not transcribe. */
  transcription: {
    transcriptionStatus: "fila" | "processando" | "pronta" | "erro" | null;
    transcriptionMode: TranscriptionMode | null;
    transcriptionProgress: number | null;
    transcriptionSeconds: number | null;
    transcriptionError: string | null;
  } | null;
}

interface SavedTranscription {
  mode: TranscriptionMode | "desligada" | null;
  model: string | null;
  hasKey: boolean;
  keySavedAt: string | null;
}

export interface EffectiveTranscription {
  mode: TranscriptionMode | "desligada";
  model: string;
  problem: string | null;
  keyFrom: "pessoa" | "empresa" | null;
}

export interface TranscriptionSettings {
  canManageCompany: boolean;
  machine: {
    ramGb: number;
    cpu: string;
    threads: number;
    gpu: { name: string; memoryGb: number } | null;
  } | null;
  recommendation: { model: string; weak: boolean; reason: string };
  engine: { ready: boolean; usesGpu: boolean };
  models: {
    id: string;
    label: string;
    quality: string;
    bytes: number;
    installed: boolean;
    tooHeavy: boolean;
  }[];
  download: {
    model: string;
    percent: number;
    error: string | null;
    running: boolean;
  } | null;
  person: SavedTranscription;
  company: SavedTranscription;
  effective: EffectiveTranscription;
}

export interface GraphNode extends InSpace {
  id: string;
  type: EntityType;
  label: string;
  url: string;
  isExample: boolean;
  /** Only pages have these. */
  createdAt?: string;
  excerpt?: string | null;
  projectId?: string | null;
  /** The color picked on the project's root page, if any. */
  projectColor?: string | null;
}

export interface GraphEdge {
  sourceId: string;
  targetId: string;
  kind: "ligacao" | "mencao" | "subpagina";
}

export interface Graph {
  /** The user's spaces, also the ones with nothing in them. */
  spaces: { id: string; slug: string; name: string }[];
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface EntityLink {
  linkId: string;
  /** Speech, so only for who transcribed the meeting. */
  excerpt: string | null;
  originalDescription: string | null;
  node: GraphNode;
}

export interface Context extends InSpace {
  id: string;
  name: string;
  description: string | null;
  isExample: boolean;
}

/** A token opens only its own door: /mcp or the browser extension. */
export type TokenKind = "mcp" | "extensao";

export interface AccessToken {
  id: string;
  name: string;
  kind: TokenKind;
  canWrite: boolean;
  /** Null means every space of the owner. */
  spaceIds: string[] | null;
  expiresAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
}

export interface AccessTokenUse {
  id: string;
  action: string;
  outcome: "ok" | "erro" | "recusado";
  createdAt: string;
}

async function post<T>(path: string, body: unknown = {}): Promise<T> {
  const response = await api.post<T>(`/dogy/${path}`, body);
  return response.data;
}

export interface SpacePerson {
  spaceId: string;
  name: string;
}

// The lists below take a space. With no space, they join all of the user's.

export const useItems = (spaceId?: string) =>
  useQuery({
    queryKey: ["dogy", "items", spaceId],
    queryFn: () => post<WorkItem[]>("items", { spaceId }),
  });

/** The tasks with all the words, for the search box. */
export const useSearchItems = (
  params: { query: string; spaceId?: string; titleOnly?: boolean; includeArchived?: boolean },
  enabled: boolean,
) =>
  useQuery({
    queryKey: ["dogy", "items-search", params],
    queryFn: () => post<WorkItem[]>("items/search", params),
    enabled: enabled && !!params.query.trim(),
  });

/** The active spaces where the user can create and change things. */
export const useEditableSpaces = () =>
  useQuery({
    queryKey: ["dogy", "editable-spaces"],
    queryFn: () => post<{ id: string; name: string }[]>("spaces/editable"),
  });

/** Who has access to each of the user's spaces. */
export const usePeople = () =>
  useQuery({
    queryKey: ["dogy", "people"],
    queryFn: () => post<SpacePerson[]>("people"),
  });

export const useProjects = (spaceId?: string) =>
  useQuery({
    queryKey: ["dogy", "projects", spaceId],
    queryFn: () => post<Project[]>("projects", { spaceId }),
  });

export const useOverviewActivity = (spaceId: string, days: number, projectId?: string) =>
  useQuery({
    queryKey: ["dogy", "overview-activity", spaceId, days, projectId],
    queryFn: () => post<{ name: string; count: number }[]>("overview/activity", {
      spaceId, days, projectId,
    }),
  });

export const useProjectDocs = (id: string | undefined) =>
  useQuery({
    queryKey: ["dogy", "project-docs", id],
    queryFn: () => post<ProjectDoc[]>("projects/docs", { id }),
    enabled: !!id,
    // Pages change outside the Dogy queries.
    staleTime: 0,
  });

export const useProjectOfPage = (pageId: string | undefined) =>
  useQuery({
    queryKey: ["dogy", "project-of-page", pageId],
    queryFn: () =>
      post<{ project: Project; feature: Feature | null } | null>(
        "projects/of-page",
        { pageId },
      ),
    enabled: !!pageId,
  });

export const useMeetings = (spaceId?: string) =>
  useQuery({
    queryKey: ["dogy", "meetings", spaceId],
    queryFn: () => post<Meeting[]>("meetings", { spaceId }),
  });

export const useMeeting = (id: string) =>
  useQuery({
    queryKey: ["dogy", "meeting", id],
    queryFn: () => post<MeetingDetails>("meetings/info", { id }),
    // A transcription runs on the server, so look again until it ends.
    refetchInterval: ({ state }) =>
      isTranscribing(state.data) ? 2000 : false,
  });

export const isTranscribing = (meeting?: MeetingDetails) =>
  ["fila", "processando"].includes(meeting?.transcription?.transcriptionStatus);

export const useTranscriptionSettings = () =>
  useQuery({
    queryKey: ["dogy", "transcription-settings"],
    queryFn: () => post<TranscriptionSettings>("transcription/settings"),
    refetchInterval: ({ state }) =>
      state.data?.download?.running ? 1500 : false,
  });

export const useEffectiveTranscription = () =>
  useQuery({
    queryKey: ["dogy", "transcription-effective"],
    queryFn: () => post<EffectiveTranscription>("transcription/effective"),
  });

const UNTITLED = "Sem título";

/**
 * Tells pages with no title apart: "Sem título 1", "Sem título 2", from the
 * oldest, in each space. Only on the screen: the pages do not change.
 */
function numberUntitled(graph: Graph): Graph {
  const untitled = graph.nodes
    .filter(({ type, label }) => type === "doc" && label === UNTITLED)
    .sort((a, b) =>
      `${a.createdAt}${a.id}`.localeCompare(`${b.createdAt}${b.id}`),
    );
  const nodes = graph.nodes.map((node) => {
    const same = untitled.filter(({ spaceId }) => spaceId === node.spaceId);
    const index = same.indexOf(node);
    return index >= 0 && same.length > 1
      ? { ...node, label: `${UNTITLED} ${index + 1}` }
      : node;
  });
  return { ...graph, nodes };
}

export const isUntitled = (node: { type: string; label: string }) =>
  node.type === "doc" && /^Sem título( \d+)?$/.test(node.label);

export const useGraph = (spaceId?: string) =>
  useQuery({
    queryKey: ["dogy", "graph", spaceId],
    queryFn: () => post<Graph>("graph", { spaceId }),
    select: numberUntitled,
    // Pages change outside the Dogy queries, so always read the graph again.
    staleTime: 0,
  });

export const useContexts = (spaceId?: string) =>
  useQuery({
    queryKey: ["dogy", "contexts", spaceId],
    queryFn: () => post<Context[]>("contexts", { spaceId }),
  });

export const useLinks = (type: EntityType, id: string) =>
  useQuery({
    queryKey: ["dogy", "links", id],
    queryFn: () => post<EntityLink[]>("links", { type, id }),
  });

export const usePageVersion = (pageId: string | undefined) =>
  useQuery({
    queryKey: ["dogy", "page-version", pageId],
    queryFn: () =>
      post<{ content: string; updatedAt: string | null }>("page-version", {
        pageId,
      }),
    enabled: !!pageId,
  });

export function useDogyMutation<Input, Output>(
  mutationFn: (input: Input) => Promise<Output>,
  errorMessage: string,
  options: {
    onMutate?: (client: QueryClient, input: Input) => void;
    /** A better message than the general one, for an error that has it. */
    getMessage?: (err: Error) => string | undefined;
  } = {},
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onMutate: async (input) => {
      if (!options.onMutate) return;
      await client.cancelQueries({ queryKey: ["dogy"] });
      options.onMutate(client, input);
    },
    onError: (err) => {
      notifications.show({
        color: "red",
        message: options.getMessage?.(err) ?? errorMessage,
      });
    },
    onSettled: () => client.invalidateQueries({ queryKey: ["dogy"] }),
  });
}

export const useCreateItem = () =>
  useDogyMutation(
    (input: WorkItemInput & { spaceId: string }) =>
      post<WorkItem>("items/create", input),
    "Não foi possível criar a tarefa.",
  );

export const useUpdateItem = () =>
  useDogyMutation(
    (input: Partial<WorkItemInput> & { id: string }) =>
      post<WorkItem>("items/update", input),
    "Não foi possível salvar a tarefa.",
  );

export const useAgentChanges = (itemId: string) =>
  useQuery({
    queryKey: ["dogy", "agent-changes", itemId],
    queryFn: () => post<ItemChange[]>("items/agent-changes", { id: itemId }),
  });

export const useUndoAgentChange = () =>
  useDogyMutation(
    (id: string) => post<WorkItem>("items/undo-agent-change", { id }),
    "Não foi possível desfazer.",
    { getMessage: serverMessage },
  );

export const useDeleteItem = () =>
  useDogyMutation(
    (id: string) => post<void>("items/delete", { id }),
    "Não foi possível excluir a tarefa.",
  );

export const useMoveItem = () =>
  useDogyMutation(
    (input: {
      id: string;
      status: ItemStatus;
      position: number;
      plannedDate?: string | null;
    }) => post<WorkItem>("items/move", input),
    "Não foi possível mover. O cartão voltou ao lugar.",
    {
      // Show the card in its new place before the server answers.
      onMutate: (client, { id, ...place }) =>
        client.setQueriesData<WorkItem[]>(
          { queryKey: ["dogy", "items"] },
          (items) =>
            items
              ?.map((item) => (item.id === id ? { ...item, ...place } : item))
              .sort((a, b) => a.position - b.position),
        ),
    },
  );

export const useCreateProject = () =>
  useDogyMutation(
    (input: {
      spaceId: string;
      name?: string;
      pageId?: string;
      ownerName?: string | null;
      summary?: string | null;
    }) => post<Project>("projects/create", input),
    "Não foi possível criar o projeto.",
    {
      getMessage: (err) =>
        isAxiosError(err) && err.response?.status === 400
          ? "Essa página já tem um projeto, ou não é uma página do primeiro nível."
          : undefined,
    },
  );

export const useUpdateProject = () =>
  useDogyMutation(
    (input: { id: string; ownerName?: string | null; summary?: string | null }) =>
      post<Project>("projects/update", input),
    "Não foi possível salvar o projeto.",
  );

export const useDeleteProject = () =>
  useDogyMutation(
    (id: string) => post<void>("projects/delete", { id }),
    "Não foi possível excluir o projeto.",
  );

export const useCreateFeature = () =>
  useDogyMutation(
    (input: { projectId: string; name: string }) =>
      post<Project>("features/create", input),
    "Não foi possível criar a funcionalidade.",
  );

export const useDeleteFeature = () =>
  useDogyMutation(
    (id: string) => post<void>("features/delete", { id }),
    "Não foi possível excluir a funcionalidade.",
  );

type MeetingInput = {
  title: string;
  startsAt: string;
  participants?: string | null;
  notes?: string | null;
  topics?: string[];
  demands?: string[];
};

export const useCreateMeeting = () =>
  useDogyMutation(
    (input: MeetingInput & { spaceId: string }) =>
      post<MeetingDetails>("meetings/create", input),
    "Não foi possível criar a reunião.",
  );

export const useUpdateMeeting = () =>
  useDogyMutation(
    (input: Partial<MeetingInput> & { id: string }) =>
      post<MeetingDetails>("meetings/update", input),
    "Não foi possível salvar a reunião.",
  );

export const useDeleteMeeting = () =>
  useDogyMutation(
    (id: string) => post<void>("meetings/delete", { id }),
    "Não foi possível excluir a reunião. Quando ela tem falas ou áudio, só quem transcreveu exclui.",
  );

export const useUploadAudio = (meetingId: string) =>
  useDogyMutation((audio: Blob) => {
    const form = new FormData();
    form.append("file", audio, "audio");
    return post<MeetingDetails>(`meetings/${meetingId}/audio`, form);
  }, "Não foi possível guardar o áudio. Use um arquivo de áudio de até 100 MB.");

/** These routes explain the problem in words for the person. */
const explained = {
  getMessage: (err: Error) => {
    const message = isAxiosError(err) ? err.response?.data?.message : null;
    return [400, 409].includes((err as any).response?.status) &&
      typeof message === "string"
      ? message
      : undefined;
  },
};

type StartInput = { id: string; mode: TranscriptionMode; consentPaid?: boolean };

export const useStartTranscription = () =>
  useDogyMutation(
    (input: StartInput) => post<MeetingDetails>("transcription/start", input),
    "Não foi possível transcrever.",
    explained,
  );

export const useCancelTranscription = () =>
  useDogyMutation(
    (id: string) => post<MeetingDetails>("transcription/cancel", { id }),
    "Não foi possível parar.",
  );

export const useSuggestDigest = () =>
  useDogyMutation(
    (input: StartInput) => post<MeetingDetails>("transcription/digest", input),
    "Não foi possível sugerir o resumo.",
    explained,
  );

export const useConfirmDigest = () =>
  useDogyMutation(
    (input: {
      id: string;
      notes: string;
      topics: string[];
      demands: string[];
      tasks: MeetingDigest["tasks"];
    }) => post<MeetingDetails>("transcription/digest/confirm", input),
    "Não foi possível publicar o resumo.",
    explained,
  );

export const useDiscardDigest = () =>
  useDogyMutation(
    (id: string) =>
      post<MeetingDetails>("transcription/digest/discard", { id }),
    "Não foi possível descartar o resumo.",
  );

export const useSaveTranscriptionSettings = () =>
  useDogyMutation(
    (input: {
      scope: "pessoa" | "empresa";
      mode: SavedTranscription["mode"];
      model?: string | null;
      key?: string;
      removeKey?: boolean;
    }) => post<TranscriptionSettings>("transcription/settings/save", input),
    "Não foi possível salvar. Confira a chave.",
  );

export const useDownloadModel = () =>
  useDogyMutation(
    (model: string) =>
      post<TranscriptionSettings>("transcription/models/download", { model }),
    "Não foi possível baixar o modelo.",
    explained,
  );

export const useImportTranscript = () =>
  useDogyMutation(
    (input: { meetingId: string; content: string }) =>
      post<MeetingDetails>("transcripts/import", input),
    "Não encontrei falas nesse texto. Confira o arquivo.",
  );

export const useTaskFromExcerpt = () =>
  useDogyMutation(
    (input: WorkItemInput & { meetingId: string; segmentIds: string[] }) =>
      post<WorkItem>("transcripts/create-task", input),
    "Não foi possível criar a tarefa.",
  );

export const useCreateContext = () =>
  useDogyMutation(
    (input: { spaceId: string; name: string; description?: string }) =>
      post<Context>("contexts/create", input),
    "Não foi possível criar. Já existe um contexto com esse nome?",
  );

export const useCreateLink = () =>
  useDogyMutation(
    (input: {
      sourceType: EntityType;
      sourceId: string;
      targetType: EntityType;
      targetId: string;
    }) => post<{ id: string }>("links/create", input),
    "Não foi possível ligar os itens.",
  );

export const useDeleteLink = () =>
  useDogyMutation(
    (id: string) => post<void>("links/delete", { id }),
    "Não foi possível remover a ligação.",
  );

export const useSavePageVersion = () =>
  useDogyMutation(
    (input: { pageId: string; content: string }) =>
      post<{ content: string }>("page-version/save", input),
    "Não foi possível salvar o texto.",
  );

export const useAccessTokens = (kind: TokenKind) =>
  useQuery({
    queryKey: ["dogy", "access-tokens"],
    queryFn: () => post<AccessToken[]>("access-tokens"),
    select: (tokens) => tokens.filter((token) => token.kind === kind),
    // The last use changes outside this screen.
    staleTime: 0,
  });

export const useAccessTokenUses = (id: string) =>
  useQuery({
    queryKey: ["dogy", "access-token-uses", id],
    queryFn: () => post<AccessTokenUse[]>("access-tokens/uses", { id }),
    staleTime: 0,
  });

export const useCreateAccessToken = () =>
  useDogyMutation(
    (input: {
      name: string;
      kind: TokenKind;
      canWrite: boolean;
      spaceIds?: string[];
      expiresInDays: number | null;
      password?: string;
    }) => post<AccessToken & { token: string }>("access-tokens/create", input),
    "Não foi possível criar o token.",
    {
      // A wrong password, or too many of them.
      getMessage: (err) =>
        isAxiosError(err) && [403, 429].includes(err.response?.status)
          ? err.response.data.message
          : undefined,
    },
  );

export const useRevokeAccessToken = () =>
  useDogyMutation(
    (id: string) => post<void>("access-tokens/revoke", { id }),
    "Não foi possível revogar o token.",
  );
