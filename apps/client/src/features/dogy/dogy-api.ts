import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { isAxiosError } from "axios";
import { notifications } from "@mantine/notifications";
import api from "@/lib/api-client";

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
  completedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  projectId: string | null;
  featureId: string | null;
  position: number;
  isExample: boolean;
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
  audioMime: string | null;
  audioSize: number | null;
  isExample: boolean;
  updatedAt: string;
  segmentCount: number;
}

export interface TranscriptSegment {
  id: string;
  speaker: string | null;
  startMs: number | null;
  endMs: number | null;
  text: string;
}

export interface MeetingDetails extends Meeting {
  segments: TranscriptSegment[];
  transcriptionConfigured: boolean;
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
  excerpt: string | null;
  node: GraphNode;
}

export interface Context extends InSpace {
  id: string;
  name: string;
  description: string | null;
  isExample: boolean;
}

export interface AccessToken {
  id: string;
  name: string;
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

// The lists below take a space. With no space, they join all of the user's.

export const useItems = (spaceId?: string) =>
  useQuery({
    queryKey: ["dogy", "items", spaceId],
    queryFn: () => post<WorkItem[]>("items", { spaceId }),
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

function useDogyMutation<Input, Output>(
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
    "Não foi possível criar a feature.",
  );

export const useDeleteFeature = () =>
  useDogyMutation(
    (id: string) => post<void>("features/delete", { id }),
    "Não foi possível excluir a feature.",
  );

type MeetingInput = {
  title: string;
  startsAt: string;
  participants?: string | null;
  notes?: string | null;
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
    "Não foi possível excluir a reunião.",
  );

export const useUploadAudio = (meetingId: string) =>
  useDogyMutation((audio: Blob) => {
    const form = new FormData();
    form.append("file", audio, "audio");
    return post<MeetingDetails>(`meetings/${meetingId}/audio`, form);
  }, "Não foi possível guardar o áudio. Use um arquivo de áudio de até 100 MB.");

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

export const useAccessTokens = () =>
  useQuery({
    queryKey: ["dogy", "access-tokens"],
    queryFn: () => post<AccessToken[]>("access-tokens"),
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
