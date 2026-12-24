import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import api from "@/lib/api-client";
import type { AgentProgram } from "../agents/agents-api";
import type { ItemStatus } from "../dogy-api";
import { serverMessage } from "../server-message";

export interface Room {
  spaceId: string;
  spaceName: string;
  spaceSlug: string;
  enabled: boolean;
  canManage: boolean;
  unread: number;
  mentions: number;
}

export interface RoomPerson {
  id: string;
  name: string;
  avatarUrl: string | null;
}

export interface RoomAgent {
  id: string;
  name: string;
  program: AgentProgram;
  canCreate: boolean;
  canEdit: boolean;
  lastSeenAt: string | null;
  isOff: boolean;
  /** At work now, for this long unless it says so again. */
  working: { text: string; leftMs: number } | null;
  ownerName: string;
  isMine: boolean;
}

export interface RoomMembers {
  people: RoomPerson[];
  agents: RoomAgent[];
}

export type RefType = "task" | "doc" | "meeting";

export interface RoomRef {
  type: RefType;
  id: string;
  title: string;
  spaceId: string;
  spaceSlug: string;
  spaceName: string;
  number?: number;
  status?: ItemStatus;
  assigneeName?: string | null;
  dueDate?: string | null;
  projectName?: string | null;
  slugId?: string;
  startsAt?: string;
}

export interface RoomFile {
  id: string;
  name: string;
  mime: string;
  size: number;
}

export type DecisionAnswer = "aprovar" | "recusar" | "mudanca";

export interface Decision {
  id: string;
  action: "apagar" | "publicar" | "outra";
  title: string;
  reason: string | null;
  status:
    | "pendente"
    | "executando"
    | "aprovada"
    | "recusada"
    | "mudanca"
    | "cancelada"
    | "falhou"
    | "vencida";
  note: string | null;
  result: string | null;
  isMine: boolean;
  ownerName: string;
  agentName: string;
  spaceId: string;
  spaceName: string;
  spaceSlug: string;
  withSubpages: boolean;
  items: {
    type: RefType;
    id: string;
    /** Pages inside this one, which go with it. */
    below: number;
    /** Null for a page that this person cannot open. */
    title: string | null;
    slugId: string | null;
  }[];
  createdAt: string;
  decidedAt: string | null;
  expiresAt: string;
}

export interface RoomMessage {
  id: string;
  spaceId: string;
  author: {
    kind: "agent" | "person";
    id: string;
    name: string;
    program: AgentProgram | null;
    ownerName: string | null;
    avatarUrl: string | null;
  };
  isMine: boolean;
  body: string;
  refs: RoomRef[];
  hiddenRefs: number;
  files: RoomFile[];
  callsMe: boolean;
  /** The agents that it calls, and when each one read it. */
  calls: { name: string; seenAt: string | null }[];
  decision: Decision | null;
  createdAt: string;
  isDeleted: boolean;
}

interface MessagePage {
  items: RoomMessage[];
  hasMore: boolean;
}

export const ROOM_KEY = ["dogy-room"];

const post = <T>(path: string, body: object = {}) =>
  api.post<T, { data: T }>(`/dogy/room/${path}`, body).then(({ data }) => data);

export const roomFileUrl = (id: string) => `/api/dogy/room/files/${id}`;

export const useRooms = () =>
  useQuery({
    queryKey: [...ROOM_KEY, "list"],
    queryFn: () => post<Room[]>("list"),
  });

export const useRoomMembers = (spaceId: string, enabled: boolean) =>
  useQuery({
    queryKey: [...ROOM_KEY, "members", spaceId],
    queryFn: () => post<RoomMembers>("members", { spaceId }),
    enabled,
  });

/** The newest page comes first; each page has its oldest message first. */
export const useRoomMessages = (
  spaceId: string,
  search: string,
  enabled: boolean,
) =>
  useInfiniteQuery({
    queryKey: [...ROOM_KEY, "messages", spaceId, search],
    queryFn: ({ pageParam }) =>
      post<MessagePage>("messages", {
        spaceId,
        before: pageParam || undefined,
        search: search || undefined,
      }),
    initialPageParam: "",
    getNextPageParam: ({ items, hasMore }) =>
      hasMore ? items[0]?.id : undefined,
    enabled,
    staleTime: 0,
  });

export const useWaitingDecisions = () =>
  useQuery({
    queryKey: [...ROOM_KEY, "decisions"],
    queryFn: () => post<Decision[]>("decisions/waiting"),
    staleTime: 0,
  });

function useRoomMutation<Input, Output>(
  mutationFn: (input: Input) => Promise<Output>,
  errorMessage: string,
  changesContent = false,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onError: (err) => {
      notifications.show({
        color: "red",
        message: serverMessage(err) ?? errorMessage,
      });
    },
    onSettled: () => {
      if (changesContent) {
        // An approved request deletes or publishes tasks, meetings and pages.
        void client.invalidateQueries({ queryKey: ["dogy"] });
      }
      return client.invalidateQueries({ queryKey: ROOM_KEY });
    },
  });
}

export const useToggleRoom = () =>
  useRoomMutation(
    (input: { spaceId: string; enabled: boolean }) =>
      post<void>("toggle", input),
    "Não foi possível mudar a Sala.",
  );

export const useSendMessage = () =>
  useRoomMutation(
    (input: {
      spaceId: string;
      body: string;
      refs: { type: RefType; id: string }[];
      fileIds: string[];
    }) => post<{ id: string; called: string[] }>("send", input),
    "Não foi possível enviar. O texto continua aqui.",
  );

export const useDeleteMessage = () =>
  useRoomMutation(
    (id: string) => post<void>("delete", { id }),
    "Não foi possível apagar a mensagem.",
  );

export const useDecide = () =>
  useRoomMutation(
    (input: { id: string; answer: DecisionAnswer; note?: string }) =>
      post<Decision>("decisions/decide", input),
    "Não foi possível responder. Tente de novo.",
    true,
  );

export const useMarkRead = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (spaceId: string) => post<void>("read", { spaceId }),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: [...ROOM_KEY, "list"] }),
  });
};

export const uploadRoomFile = (spaceId: string, file: File) => {
  const form = new FormData();
  form.append("file", file);
  return api
    .post<RoomFile, { data: RoomFile }>(`/dogy/room/${spaceId}/files`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    })
    .then(({ data }) => data);
};
