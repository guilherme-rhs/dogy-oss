import {
  Alert, Avatar, Button, Container, Group, NativeSelect, Progress, RingProgress,
  SegmentedControl, SimpleGrid, Skeleton, Stack, Text, Title,
} from "@mantine/core";
import { IconCalendar, IconCheck, IconChevronRight, IconDownload, IconPencil, IconPlus } from "@tabler/icons-react";
import dayjs from "dayjs";
import { useState } from "react";
import { Link } from "react-router-dom";
import { initialsSource } from "@/components/ui/custom-avatar";
import { DocumentTitle } from "@/components/ui/document-title";
import { useItems, useOverviewActivity, useProjects } from "@/features/dogy/dogy-api";
import { countOf } from "@/features/dogy/dogy-labels";
import { spaceModuleUrl, useCurrentSpace } from "@/features/dogy/space-modules";
import { cumulativeSeries, matchesOverviewMetric, periodStart, summarizeOverview } from "@/features/dogy/work/overview";
import { BOARD_COLUMNS, columnOf } from "@/features/dogy/work/board-columns";
import styles from "./overview.module.css";

const METRICS = [
  { id: "completed", one: "finalizada", many: "finalizadas", icon: IconCheck },
  { id: "updated", one: "atualizada", many: "atualizadas", icon: IconPencil },
  { id: "created", one: "criada", many: "criadas", icon: IconPlus },
  { id: "upcoming", one: "vence", many: "vencem", icon: IconCalendar },
];
const plotColors = ["gray", "blue", "orange", "violet", "teal"];
const shade = (color: string) => `var(--mantine-color-${color}-5)`;

function Trend({ days, start, values }: { days: number; start: number; values: number[][] }) {
  const last = values.map((series) => series.at(-1) ?? 0);
  // Tasks are whole, so each of the four steps of the axis is too.
  const step = Math.max(1, Math.ceil(Math.max(...last) / 4));
  const top = step * 4;
  const colors = ["blue", "teal", "gray"];
  const labels = [
    countOf(last[0], "criada", "criadas"),
    countOf(last[1], "finalizada", "finalizadas"),
    `${countOf(last[2], "finalizada", "finalizadas")} no período anterior`,
  ];
  return (
    <section className={styles.card}>
      <Title order={2} size="h4">Criadas × finalizadas</Title>
      <Group gap="lg" my="md">{labels.map((label, i) => (
        <Text key={i} size="sm"><b>{last[i]}</b>{label.slice(String(last[i]).length)}</Text>
      ))}</Group>
      {last.some(Boolean) ? (
        <svg className={styles.trend} viewBox="0 0 540 190" role="img" aria-label={`Total em ${days} dias: ${labels.join(", ")}`}>
          {[0, 1, 2, 3, 4].map((i) => {
            const y = 155 - i * 35;
            return <g key={i}><line x1="32" x2="525" y1={y} y2={y} className={styles.gridline} />
              <text x="26" y={y + 4} textAnchor="end">{i * step}</text></g>;
          })}
          {values.map((series, i) => (
            <polyline key={i} fill="none" stroke={shade(colors[i])} strokeWidth="2.5"
              strokeDasharray={i === 2 ? "5 4" : undefined}
              points={series.map((value, x) => `${32 + 493 * x / Math.max(1, days - 1)},${155 - 140 * value / top}`).join(" ")} />
          ))}
          {[0, Math.floor((days - 1) / 2), days - 1].map((offset, i) => (
            <text key={offset} x={32 + 493 * offset / (days - 1)} y="177"
              textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"}>
              {dayjs(start).add(offset, "day").format("DD/MM")}
            </text>
          ))}
        </svg>
      ) : <Text c="dimmed" size="sm">Nenhuma criação ou finalização registrada no período.</Text>}
      <Text c="dimmed" size="xs" mt="sm">Valores acumulados por dia. Finalizações contam a data registrada no cartão.</Text>
    </section>
  );
}

export default function Overview() {
  const { space } = useCurrentSpace();
  const [days, setDays] = useState(30);
  const [selected, setSelected] = useState("");
  const projects = useProjects(space.id);
  const items = useItems(space.id);
  const projectId = projects.data?.some(({ id }) => id === selected) ? selected : "";
  const activity = useOverviewActivity(space.id, days, projectId || undefined);
  const start = periodStart(days);
  const today = dayjs().format("YYYY-MM-DD");
  const scoped = (items.data ?? []).filter((item) => !projectId || item.projectId === projectId);
  const summary = summarizeOverview(scoped, projects.data ?? [], activity.data ?? [], "", start, today);
  const management = (params: Record<string, string> = {}) =>
    spaceModuleUrl(space.slug, "gestao") + "?" + new URLSearchParams({ painel: "1", ...(projectId ? { projeto: projectId } : {}), ...params });
  const pastDue = scoped.filter((item) => matchesOverviewMetric(item, "overdue", start, today))
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
  const recent = scoped.flatMap((item) => {
    const last = item.completedAt && item.completedAt >= (item.updatedAt ?? "") ? item.completedAt : item.updatedAt ?? item.createdAt;
    if (!last || Date.parse(last) < start) return [];
    const label = last === item.completedAt ? "Finalização registrada" : last === item.createdAt ? "Criada" : "Atualizada";
    return [{ item, last, label }];
  }).sort((a, b) => b.last.localeCompare(a.last)).slice(0, 5);
  const maxLoad = Math.max(1, ...summary.people.map(({ count }) => count));
  const exportCsv = () => {
    const escape = (value: string | number) => {
      const text = String(value);
      return '"' + (/^\s*[=+@-]/.test(text) ? "'" : "") + text.replaceAll('"', '""') + '"';
    };
    const rows = [["Nº", "Tarefa", "Responsável", "Status", "Início planejado", "Prazo"], ...scoped.map((item) =>
      [item.number, item.title, item.assigneeName ?? "", BOARD_COLUMNS.find(({ value }) => value === columnOf(item))?.label ?? "", item.startDate ?? "", item.dueDate ?? ""])];
    const url = URL.createObjectURL(new Blob(["\ufeff" + rows.map((row) => row.map(escape).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "dogy-visao-geral.csv";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const failed = items.isError || projects.isError;

  return (
    <Container size="xl" className={styles.page}>
      <DocumentTitle title="Visão geral" />
      <Stack gap="md">
        <Group justify="space-between" align="end">
          <div>
            <Title order={1}>Visão geral</Title>
            <Text c="dimmed" size="sm" mt={4}>Abra um indicador para ver o recorte na Gestão.</Text>
          </div>
          <Group className={styles.filters} gap="xs">
            <SegmentedControl aria-label="Período" value={String(days)} onChange={(value) => setDays(Number(value))}
              data={[7, 30, 90].map((value) => ({ value: String(value), label: `${value} dias` }))} />
            <NativeSelect aria-label="Projeto" value={projectId} onChange={(e) => setSelected(e.currentTarget.value)}
              disabled={!projects.data} data={[{ value: "", label: "Todos os projetos" }, ...(projects.data ?? []).map(({ id, name }) => ({ value: id, label: name }))]} />
            <Button variant="default" disabled={!scoped.length} leftSection={<IconDownload size={16} />} onClick={exportCsv}>Exportar</Button>
          </Group>
        </Group>
        {failed ? <Alert color="gray" title="Não foi possível carregar o painel">
          <Button variant="default" onClick={() => { void items.refetch(); void projects.refetch(); }}>Tentar novamente</Button>
        </Alert> : items.isPending || projects.isPending ? <Skeleton height={180} aria-label="Carregando painel" /> :
        !scoped.length && !activity.data?.length ? <section className={styles.card}>
          <Title order={2} size="h4">Nenhuma tarefa neste recorte</Title>
          <Text size="sm" c="dimmed">A Visão geral é preenchida à medida que as tarefas e a atividade são registradas.</Text>
          <Button mt="sm" component={Link} to={management()} variant="default">Abrir Gestão</Button>
        </section> : <>
          <SimpleGrid cols={{ base: 2, lg: 4 }}>
            {METRICS.map(({ id, one, many, icon: Icon }) => (
              <Link className={styles.tile} key={id} to={management({ metrica: id, desde: String(start) })}>
                <span className={styles.icon}><Icon size={20} /></span>
                <div><Text fw={700} size="xl">{countOf(scoped.filter((item) => matchesOverviewMetric(item, id, start, today)).length, one, many)}</Text>
                  <Text size="xs" c="dimmed">{id === "upcoming" ? "Nos próximos 7 dias" : `Nos últimos ${days} dias`}</Text></div>
                <IconChevronRight size={16} className={styles.arrow} />
              </Link>
            ))}
          </SimpleGrid>
          <div className={styles.columns}>
            {summary.totals.map(({ value, label, count }) => (
              <Link className={styles.tile} key={value} to={management({ coluna: value })}>
                <div><Text size="sm" c="dimmed">{label}</Text><Text fw={700} size="xl">{count}</Text></div>
                <IconChevronRight size={16} className={styles.arrow} />
              </Link>
            ))}
          </div>
          <div className={styles.charts}>
            <section className={styles.card}>
              <Title order={2} size="h4">Situação das tarefas</Title>
              <div className={styles.situation}>
                <RingProgress size={150} thickness={18}
                  sections={summary.totals.filter(({ count }) => count > 0).map(({ value, count }) => ({
                    value: count / scoped.length * 100, color: plotColors[summary.totals.findIndex((row) => row.value === value)],
                  }))}
                  label={<Text ta="center" fw={700} size="xl">{scoped.length}<Text size="xs" c="dimmed">{scoped.length === 1 ? "tarefa" : "tarefas"}</Text></Text>} />
                <Stack gap={2}>{summary.totals.map(({ value, label, count }, index) => (
                  <Link className={styles.row} key={value} to={management({ coluna: value })}>
                    <span className={styles.dot} style={{ background: shade(plotColors[index]) }} />
                    <span>{label}</span><b>{count}</b><IconChevronRight size={14} />
                  </Link>
                ))}</Stack>
              </div>
            </section>
            <Trend days={days} start={start} values={[
              cumulativeSeries(scoped, "createdAt", start, days),
              cumulativeSeries(scoped, "completedAt", start, days),
              cumulativeSeries(scoped, "completedAt", dayjs(start).subtract(days, "day").valueOf(), days),
            ]} />
          </div>
          <div className={styles.detail}>
            <section className={styles.card}>
              <Title order={2} size="h4" mb="sm">Carga por pessoa</Title>
              {activity.isError && <Button variant="default" size="xs" onClick={() => void activity.refetch()}>Recarregar atividade</Button>}
              {!summary.people.length && <Text size="sm" c="dimmed">Nenhuma atividade ou tarefa no recorte.</Text>}
              {summary.people.map((row) => (
                <Link className={styles.person} key={row.name} to={management({ pessoa: row.name === "Sem responsável" ? "" : row.name.trim().toLocaleLowerCase("pt-BR") })}>
                  <Avatar size="sm" color="gray" name={initialsSource(row.name)} alt={row.name} />
                  <div><Text fw={600} size="sm">{row.name}</Text><Text size="xs" c="dimmed">{countOf(row.open, "aberta", "abertas")} · {row.active} em andamento · {countOf(row.done, "finalizada", "finalizadas")}{activity.data ? ` · ${countOf(row.activity, "versão", "versões")}` : ""}</Text></div>
                  <Progress.Root aria-label={countOf(row.count, "tarefa", "tarefas")}>
                    {[[row.active, "orange"], [row.open - row.active, "blue"], [row.done, "teal"]].map(([value, color]) =>
                      <Progress.Section key={color} value={Number(value) / maxLoad * 100} color={String(color)} />)}
                  </Progress.Root>
                  <b>{row.count}</b>
                </Link>
              ))}
              <Text size="xs" c="dimmed" mt="sm">Tarefas abertas hoje, finalizadas no período e versões de páginas acessíveis.</Text>
            </section>
            <section className={styles.card}>
              <Title order={2} size="h4" mb="sm">Projetos</Title>
              {(projects.data ?? []).filter((project) => !projectId || project.id === projectId).map((project) => (
                <Link className={styles.project} key={project.id} to={management({ projeto: project.id })}>
                  <RingProgress size={48} thickness={5} sections={[{ value: project.percent, color: "teal" }]} />
                  <div><Text fw={600} size="sm">{project.name}</Text><Text size="xs" c="dimmed">{countOf(project.total, "tarefa", "tarefas")} · {project.percent}% finalizado</Text></div>
                  <IconChevronRight size={16} className={styles.arrow} />
                </Link>
              ))}
              {!projects.data?.length && <Text size="sm" c="dimmed">Nenhum projeto neste espaço.</Text>}
            </section>
            <section className={styles.card}>
              <Group justify="space-between" mb="sm">
                <Title order={2} size="h4">Precisa de atenção</Title>
                <Link className={styles.inline} to={management({ metrica: "overdue" })}>{countOf(pastDue.length, "atrasada", "atrasadas")}</Link>
              </Group>
              {!pastDue.length && <Text size="sm" c="dimmed">Nenhuma tarefa atrasada.</Text>}
              {pastDue.slice(0, 5).map((item) => (
                <Link className={styles.row} key={item.id} to={management({ item: item.id, metrica: "overdue" })}>
                  <span>{item.title}<Text size="xs" c="dimmed">DOG-{item.number} · {item.assigneeName || "Sem responsável"}</Text></span>
                  <Text size="xs" c="dimmed">{dayjs(item.dueDate).format("DD/MM")}</Text>
                </Link>
              ))}
            </section>
            <section className={styles.card}>
              <Title order={2} size="h4" mb="sm">Atividade recente</Title>
              {!recent.length && <Text size="sm" c="dimmed">Nenhuma alteração de tarefa no período.</Text>}
              {recent.map(({ item, last, label }) => (
                <Link className={styles.row} key={item.id} to={management({ item: item.id })}>
                  <span>{item.title}<Text size="xs" c="dimmed">{label} · DOG-{item.number}</Text></span>
                  <Text size="xs" c="dimmed">{dayjs(last).format("DD/MM HH:mm")}</Text>
                </Link>
              ))}
            </section>
          </div>
        </>}
      </Stack>
    </Container>
  );
}
