import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import api from "@/lib/api-client";
import { serverMessage } from "../server-message";

/** What Dogy needs to run agents by itself, and the Claude account of the person. */
export interface Engine {
  isInstalled: boolean;
  enabled: boolean;
  /** 'login': the plan, only for the owner of the computer. 'chave': an API key. */
  account: "login" | "chave";
  /** 'pc': the login of Claude Code. 'dogy': the one made with the button here. */
  login: "pc" | "dogy" | "nenhum";
  plan: string | null;
  isConnecting: boolean;
  connectFailed: boolean;
  hasKey: boolean;
  keySavedAt: string | null;
  isConnected: boolean;
  limitedUntil: string | null;
  loginLine: string | null;
}

export type RunState =
  | "fila"
  | "rodando"
  | "espera"
  | "feito"
  | "erro"
  | "cancelado";

export type RunError =
  | "limite"
  | "conta"
  | "tempo"
  | "voltas"
  | "interrompido"
  | "falha";

export interface AgentRuns {
  days: number;
  total: number;
  errors: number;
  averageSeconds: number | null;
  last: {
    id: string;
    state: RunState;
    error: RunError | null;
    seconds: number | null;
    runAfter: string | null;
    createdAt: string;
  }[];
}

const KEY = ["dogy-engine"];
const LOGIN_POLL_MS = 2_000;

const post = <T>(path: string, body: object = {}) =>
  api
    .post<T, { data: T }>(`/dogy/engine${path}`, body)
    .then(({ data }) => data);

export const useEngine = () =>
  useQuery({
    queryKey: KEY,
    queryFn: () => post<Engine>(""),
    // The person signs in on another page.
    refetchInterval: ({ state }) =>
      state.data?.isConnecting ? LOGIN_POLL_MS : false,
    refetchIntervalInBackground: true,
  });

export const useAgentRuns = (id: string) =>
  useQuery({
    queryKey: [...KEY, "runs", id],
    queryFn: () => post<AgentRuns>("/runs", { id }),
    staleTime: 0,
  });

function useEngineMutation<Input>(
  mutationFn: (input: Input) => Promise<unknown>,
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
    onSettled: () => client.invalidateQueries({ queryKey: KEY }),
  });
}

export const useSwitchEngine = () =>
  useEngineMutation(
    (enabled: boolean) => post("/switch", { enabled }),
    "Não foi possível mudar o motor.",
  );

export const useClaudeLogin = () =>
  useEngineMutation(
    (action: "conectar" | "cancelar" | "usar_pc" | "desconectar") =>
      post("/login", { action }),
    "Não foi possível mudar a conta Claude.",
  );

export const useSaveKey = () =>
  useEngineMutation(
    (key: string) => post("/key/save", { key }),
    "Não foi possível guardar a chave.",
  );

export const useRemoveKey = () =>
  useEngineMutation(
    (_: void) => post("/key/remove"),
    "Não foi possível apagar a chave.",
  );

/** The computer may have got a login meanwhile. */
export function useCheckEngine() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => post<Engine>("", { again: true }),
    onSuccess: (engine) => client.setQueryData(KEY, engine),
  });
}
