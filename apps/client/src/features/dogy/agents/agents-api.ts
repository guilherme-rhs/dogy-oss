import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import api from "@/lib/api-client";
import type { AccessTokenUse } from "../dogy-api";
import { serverMessage } from "../server-message";

export type AgentProgram = "claude-code" | "codex" | "cursor" | "outro";

export type WebhookError = "assinatura" | "recusado" | "sem_resposta";

export interface Agent {
  id: string;
  name: string;
  program: AgentProgram;
  canCreate: boolean;
  canEdit: boolean;
  /** Null: every space of the owner. */
  spaceIds: string[] | null;
  ownerName: string;
  isMine: boolean;
  canTurnOn: boolean;
  lastSeenAt: string | null;
  disabledAt: string | null;
  hasConnection: boolean;
  connectedAt: string | null;
  hasWakeKey: boolean;
  /** What the owner wrote. Null for the agent of another person. */
  purpose: string | null;
  instructions: string | null;
  /** 'interno': Dogy runs it. 'externo': a program of the person does. */
  runsIn: "interno" | "externo";
  /** A mention in the room starts the agent by itself. */
  repliesAtOnce: boolean;
  hasWebhook: boolean;
  webhookHost?: string | null;
  webhookSavedAt: string | null;
  webhookError: WebhookError | null;
  createdAt: string;
}

export interface AgentSpace {
  id: string;
  name: string;
}

export interface AgentList {
  agents: Agent[];
  spaces: AgentSpace[];
  /** The address of this installation, as the server knows it. */
  mcpUrl: string;
  isMcpEnabled: boolean;
  /** The clock of the server, to compare the times above with. */
  now: string;
}

export interface AgentPermissions {
  name: string;
  canCreate: boolean;
  canEdit: boolean;
  /** Null: every space of the owner. */
  spaceIds?: string[] | null;
  password?: string;
}

export interface SignInRequest {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  state?: string;
  resource?: string;
}

export interface SignIn {
  programName: string;
  program: AgentProgram;
  /** The answer goes to a program on the person's own computer. */
  isLocal: boolean;
  /** It goes to a site that the administrator allowed: always asks for the password. */
  isExternal: boolean;
  place: string;
  suggestedName: string;
  agents: Pick<Agent, "id" | "name" | "canCreate" | "canEdit" | "spaceIds">[];
  spaces: AgentSpace[];
}

const post = <T>(path: string, body: object = {}) =>
  api
    .post<T, { data: T }>(`/dogy/agents${path}`, body)
    .then(({ data }) => data);

const KEY = ["dogy-agents"];

export const useAgents = (pollEveryMs?: number) =>
  useQuery({
    queryKey: KEY,
    queryFn: () => post<AgentList>(""),
    staleTime: 0,
    refetchInterval: pollEveryMs ?? false,
    // The person is in the terminal, not in this window.
    refetchIntervalInBackground: true,
  });

export const useAgentUses = (id: string) =>
  useQuery({
    queryKey: [...KEY, "uses", id],
    queryFn: () => post<AccessTokenUse[]>("/uses", { id }),
    staleTime: 0,
  });

function useAgentMutation<Input, Output>(
  mutationFn: (input: Input) => Promise<Output>,
  errorMessage: string,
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
      void client.invalidateQueries({ queryKey: KEY });
      void client.invalidateQueries({ queryKey: ["dogy-room"] });
    },
  });
}

export const useCreateAgentWithToken = () =>
  useAgentMutation(
    (input: AgentPermissions & { program: AgentProgram }) =>
      post<{ id: string; token: string; days: number }>(
        "/create-with-token",
        input,
      ),
    "Não foi possível criar o agente.",
  );

export const useCreateInternalAgent = () =>
  useAgentMutation(
    (input: AgentPermissions) =>
      post<{ id: string }>("/create-internal", input),
    "Não foi possível criar o agente.",
  );

export const useNewAgentToken = () =>
  useAgentMutation(
    (input: { id: string; password?: string }) =>
      post<{ id: string; token: string; days: number }>("/new-token", input),
    "Não foi possível criar o token.",
  );

export const useUpdateAgent = () =>
  useAgentMutation(
    (
      input: AgentPermissions & {
        id: string;
        purpose?: string;
        instructions?: string;
        autoReply?: boolean;
        runsIn?: Agent["runsIn"];
      },
    ) => post<void>("/update", input),
    "Não foi possível salvar o agente.",
  );

export const useSwitchAgent = () =>
  useAgentMutation(
    ({ id, on }: { id: string; on: boolean }) =>
      post<void>(on ? "/turn-on" : "/turn-off", { id }),
    "Não foi possível mudar o agente.",
  );

export const useRemoveAgent = () =>
  useAgentMutation(
    (id: string) => post<void>("/remove", { id }),
    "Não foi possível remover o agente.",
  );

export const useCreateWakeKey = () =>
  useAgentMutation(
    (id: string) => post<{ key: string }>("/wake-key/create", { id }),
    "Não foi possível criar a chave.",
  );

export const useRemoveWakeKey = () =>
  useAgentMutation(
    (id: string) => post<void>("/wake-key/remove", { id }),
    "Não foi possível apagar a chave.",
  );

export const useSaveWebhook = () =>
  useAgentMutation(
    (input: { id: string; url: string; secret: string }) =>
      post<void>("/webhook/save", input),
    "Não foi possível ativar a resposta automática.",
  );

export const useRemoveWebhook = () =>
  useAgentMutation(
    (id: string) => post<void>("/webhook/remove", { id }),
    "Não foi possível desativar a resposta automática.",
  );

export const useSignIn = (request: SignInRequest) =>
  useQuery({
    queryKey: [...KEY, "sign-in", request],
    queryFn: () => post<SignIn>("/sign-in/describe", request),
    retry: false,
    staleTime: Infinity,
  });

export const useAnswerSignIn = () =>
  useAgentMutation(
    ({
      approve,
      ...input
    }: SignInRequest &
      Partial<AgentPermissions> & { agentId?: string; approve: boolean }) =>
      post<{ redirectTo: string }>(
        approve ? "/sign-in/approve" : "/sign-in/deny",
        input,
      ),
    "Não foi possível responder ao programa. Tente de novo.",
  );
