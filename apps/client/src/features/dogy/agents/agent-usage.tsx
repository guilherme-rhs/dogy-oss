import { Skeleton, Text } from "@mantine/core";
import {
  type AgentRuns,
  type RunError,
  type RunState,
  useAgentRuns,
} from "./engine-api";
import { when } from "./engine-panel";
import classes from "./agents.module.css";

const STATES: Record<RunState, string> = {
  fila: "Na fila",
  rodando: "Trabalhando",
  espera: "Esperando o limite voltar",
  feito: "Respondeu",
  erro: "Erro",
  cancelado: "Cancelado",
};

const ERRORS: Record<RunError, string> = {
  limite: "Limite atingido",
  conta: "Conta Claude não funcionou",
  tempo: "Passou de 5 minutos",
  voltas: "Passos demais",
  interrompido: "O Dogy reiniciou",
  falha: "Não terminou",
};

export const duration = (seconds: number) =>
  seconds < 60
    ? `${seconds} s`
    : `${Math.floor(seconds / 60)} min ${seconds % 60} s`;

const resultOf = ({ state, error }: AgentRuns["last"][number]) =>
  state === "erro" && error ? ERRORS[error] : STATES[state];

export function AgentUsage({ id }: { id: string }) {
  const { data: runs, isError } = useAgentRuns(id);
  if (isError) return <Text size="sm">Não foi possível ver o uso.</Text>;
  if (!runs) return <Skeleton height={64} />;
  const totals = [
    ["Execuções", runs.total],
    [
      "Duração média",
      runs.averageSeconds === null
        ? "sem dados"
        : duration(runs.averageSeconds),
    ],
    ["Erros", runs.errors],
  ];
  return (
    <section aria-label="Uso">
      <Text size="sm" fw={500} mb="xs">
        Uso nos últimos {runs.days} dias
      </Text>
      <dl className={classes.usage}>
        {totals.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {runs.last.length > 0 && (
        <details>
          <Text component="summary" size="sm" style={{ cursor: "pointer" }}>
            Últimas execuções
          </Text>
          <ul className={classes.runs}>
            {runs.last.map((run) => (
              <li key={run.id}>
                <span>{when(run.createdAt)}</span>
                <span>{resultOf(run)}</span>
                <span>{run.seconds === null ? "" : duration(run.seconds)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
