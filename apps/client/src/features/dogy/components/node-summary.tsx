import type { ReactNode } from "react";
import { Button, Group, Stack, Text, Title } from "@mantine/core";
import { Link } from "react-router-dom";
import type { GraphNode } from "../dogy-api";
import { ENTITIES, formatMoment } from "../dogy-labels";
import classes from "../dogy.module.css";
import { LinksPanel } from "./links-panel";
import { EntityIcon, ExampleBadge } from "./small-parts";

interface Props {
  node: GraphNode;
  description?: string | null;
  /** New links stay in this space. With no space, they can reach all. */
  spaceId?: string;
  readOnly?: boolean;
  linkTo: (node: GraphNode) => string;
  /** Between the text of the item and its links. */
  children?: ReactNode;
}

/** The item chosen in the map: what it is, and a way to open it. */
export function NodeSummary({
  node,
  description,
  spaceId,
  readOnly,
  linkTo,
  children,
}: Props) {
  return (
    <>
      <Group gap="xs">
        <EntityIcon type={node.type} />
        <Text size="xs" c="dimmed">
          {ENTITIES[node.type].label}
        </Text>
        <ExampleBadge show={node.isExample} />
        {!spaceId && <SpaceName name={node.spaceName} />}
      </Group>
      <div>
        <Title order={2} className={classes.sectionTitle}>
          {node.label}
        </Title>
        {node.createdAt && (
          <Text size="xs" c="dimmed" mt={2}>
            Criada em {formatMoment(node.createdAt)}
          </Text>
        )}
      </div>
      {description && <Text size="sm">{description}</Text>}
      {node.type === "doc" && (
        <Text
          size="sm"
          c={node.excerpt?.trim() ? undefined : "dimmed"}
          lineClamp={4}
        >
          {node.excerpt?.trim() || "Esta página ainda não tem texto."}
        </Text>
      )}
      {node.type !== "context" && (
        <Button component={Link} to={node.url}>
          {node.type === "doc" ? "Abrir página" : "Abrir"}
        </Button>
      )}
      {children}
      <Stack gap="xs">
        <Text size="sm" fw={600}>
          Ligações
        </Text>
        <LinksPanel
          key={node.id}
          type={node.type}
          id={node.id}
          spaceId={spaceId}
          readOnly={readOnly}
          linkTo={linkTo}
        />
      </Stack>
    </>
  );
}

export function SpaceName({ name }: { name: string }) {
  return (
    <Text size="xs" c="dimmed" ml="auto" truncate title={`Espaço: ${name}`}>
      {name}
    </Text>
  );
}
