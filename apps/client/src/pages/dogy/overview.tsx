import {
  Alert, Button, Container, Group, NativeSelect, Progress, SimpleGrid, Skeleton,
  Stack, Table, Text, Title,
} from "@mantine/core";
import { IconAlertCircle, IconChartBar } from "@tabler/icons-react";
import dayjs from "dayjs";
import { useState } from "react";
import { DocumentTitle } from "@/components/ui/document-title";
import { useItems, useOverviewActivity, useProjects } from "@/features/dogy/dogy-api";
import { useCurrentSpace } from "@/features/dogy/space-modules";
import { summarizeOverview } from "@/features/dogy/work/overview";
import styles from "./overview.module.css";

function Distribution({ title, rows, color }: {
  title: string; rows: { name: string; count: number }[]; color: string;
}) {
  const total = rows.reduce((sum, row) => sum + row.count, 0);
  return (
    <section className={styles.card}>
      <Title order={2} size="h4" mb="sm">{title}</Title>
      {total === 0 && <Text size="sm" c="dimmed">Nenhum trabalho no recorte.</Text>}
      <Stack gap="sm">
        {rows.map(({ name, count }, index) => count > 0 && (
          <div key={index}>
            <Group justify="space-between" gap="xs" wrap="nowrap">
              <Text size="sm" className={styles.name}>{name}</Text>
              <Text size="sm" fw={600}>{count}</Text>
            </Group>
            <Progress value={count / total * 100} color={color} aria-label={name} mt={4} />
          </div>
        ))}
      </Stack>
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
  const summary = items.data && projects.data && summarizeOverview(
    items.data, projects.data, activity.data ?? [], projectId,
    Date.now() - days * 86_400_000, dayjs().format("YYYY-MM-DD"),
  );

  return (
    <Container size="xl" className={styles.page}>
      <DocumentTitle title="Visão geral" />
      <Stack gap="md">
        <div>
          <Group gap="xs"><IconChartBar size={24} /><Title order={1}>Visão geral</Title></Group>
          <Text c="dimmed" size="sm" mt={4}>Acompanhe o trabalho e a atividade do espaço.</Text>
        </div>
        <Group className={styles.filters} align="end">
          <NativeSelect label="Período" value={days} onChange={(e) => setDays(Number(e.currentTarget.value))}
            data={[7, 30, 90].map((value) => ({ value: String(value), label: `Últimos ${value} dias` }))} />
          <NativeSelect label="Projeto" value={projectId} onChange={(e) => setSelected(e.currentTarget.value)}
            disabled={!projects.data}
            data={[{ value: "", label: "Todos os projetos" }, ...(projects.data ?? []).map(({ id, name }) => ({ value: id, label: name }))]} />
        </Group>
        {(items.isError || projects.isError) && (
          <Alert icon={<IconAlertCircle size={18} />} color="gray" title="Não foi possível carregar o painel">
            <Button variant="default" size="xs" onClick={() => { void items.refetch(); void projects.refetch(); }}>Tentar novamente</Button>
          </Alert>
        )}
        {!summary && (items.isPending || projects.isPending) && <Skeleton height={112} aria-label="Carregando painel" />}
        {summary && (
          <>
            <SimpleGrid cols={{ base: 2, xs: 3, md: 6 }}>
              {[...summary.totals, { label: "Atrasadas", count: summary.late }].map(({ label, count }) => (
                <div className={styles.card} key={label}>
                  <Text size="sm" c="dimmed">{label}</Text>
                  <Text size="xl" fw={700}>{count}</Text>
                </div>
              ))}
            </SimpleGrid>
            <section className={styles.card}>
              <Title order={2} size="h4">Por pessoa</Title>
              <Text size="sm" c="dimmed" mb="sm">
                Abertas e em andamento mostram a situação atual. Finalizadas e atividade seguem o período.
              </Text>
              {activity.isPending && <Text size="sm" c="dimmed" role="status">Carregando atividade…</Text>}
              {activity.isError && <Button variant="default" size="xs" onClick={() => void activity.refetch()}>Tentar carregar atividade novamente</Button>}
              {summary.people.length ? (
                <Table.ScrollContainer minWidth={560}>
                  <Table>
                    <Table.Thead><Table.Tr>{["Pessoa", "Abertas", "Em andamento", "Finalizadas", "Atividade"]
                      .map((label) => <Table.Th scope="col" key={label}>{label}</Table.Th>)}</Table.Tr></Table.Thead>
                    <Table.Tbody>{summary.people.map((row) => (
                      <Table.Tr key={row.name}>
                        <Table.Th scope="row">{row.name}</Table.Th><Table.Td>{row.open}</Table.Td>
                        <Table.Td>{row.active}</Table.Td><Table.Td>{row.done}</Table.Td>
                        <Table.Td>{activity.data ? row.activity : "—"}</Table.Td>
                      </Table.Tr>
                    ))}</Table.Tbody>
                  </Table>
                </Table.ScrollContainer>
              ) : (
                <Text size="sm" c="dimmed">{activity.data ? "Nenhuma atividade ou trabalho no recorte." : "Nenhum trabalho no recorte."}</Text>
              )}
              <Text size="xs" c="dimmed" mt="sm">Atividade conta versões registradas no histórico de páginas.</Text>
            </section>
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <Distribution title="Trabalhos por pessoa" rows={summary.people} color="blue" />
              <Distribution title="Trabalhos por projeto" rows={summary.projects} color="violet" />
            </SimpleGrid>
            <Text size="xs" c="dimmed">Os gráficos incluem o trabalho aberto e o que foi finalizado no período. As finalizações anteriores ao registro da data entram apenas no total do Kanban.</Text>
          </>
        )}
      </Stack>
    </Container>
  );
}
