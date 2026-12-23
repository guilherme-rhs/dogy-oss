import { ActionIcon, Anchor, Group, Select, Stack, Text } from "@mantine/core";
import { IconX } from "@tabler/icons-react";
import { Link } from "react-router-dom";
import {
  EntityType,
  GraphNode,
  useCreateLink,
  useDeleteLink,
  useGraph,
  useLinks,
} from "../dogy-api";
import { ENTITIES, ENTITY_TYPES } from "../dogy-labels";
import { EntityIcon } from "./small-parts";
import classes from "../dogy.module.css";

interface Props {
  type: EntityType;
  id: string;
  /** New links stay in this space. With no space, they can reach all. */
  spaceId?: string;
  readOnly?: boolean;
  /** Where a link goes. By default, it opens the other item. */
  linkTo?: (node: GraphNode) => string;
}

export function LinksPanel({
  type,
  id,
  spaceId,
  readOnly,
  linkTo = (node) => node.url,
}: Props) {
  const { data: links = [], isPending } = useLinks(type, id);
  const { data: graph } = useGraph(spaceId);
  const createLink = useCreateLink();
  const deleteLink = useDeleteLink();

  // The graph tells apart the pages with no title.
  const nameOf = (node: GraphNode) =>
    graph?.nodes.find((other) => other.id === node.id)?.label ?? node.label;
  const homeId =
    spaceId ?? graph?.nodes.find((node) => node.id === id)?.spaceId;
  const taken = new Set([id, ...links.map((link) => link.node.id)]);
  const free = graph?.nodes.filter((node) => !taken.has(node.id)) ?? [];

  const handlePick = (targetId: string | null) => {
    const target = free.find((node) => node.id === targetId);
    if (!target) return;
    createLink.mutate({
      sourceType: type,
      sourceId: id,
      targetType: target.type,
      targetId: target.id,
    });
  };

  return (
    <Stack gap="xs">
      {links.map(({ linkId, node, excerpt, originalDescription }) => (
        <Group key={linkId} gap="xs" wrap="nowrap" align="flex-start">
          <EntityIcon type={node.type} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <Anchor
              component={Link}
              to={linkTo(node)}
              size="sm"
              c="inherit"
              className={classes.linkName}
            >
              {nameOf(node)}
            </Anchor>
            {node.spaceId !== homeId && (
              <Text size="xs" c="dimmed">
                No espaço {node.spaceName}
              </Text>
            )}
            {excerpt && (
              <Text size="xs" c="dimmed" lineClamp={2}>
                “{excerpt}”
              </Text>
            )}
            {originalDescription && originalDescription !== excerpt && (
              <Text size="xs" c="dimmed" style={{ whiteSpace: "pre-wrap" }}>
                Descrição antiga, só você vê: {originalDescription}
              </Text>
            )}
          </div>
          {!readOnly && (
            <ActionIcon
              variant="subtle"
              color="gray"
              size="sm"
              aria-label={`Remover ligação com ${nameOf(node)}`}
              onClick={() => deleteLink.mutate(linkId)}
            >
              <IconX size={14} />
            </ActionIcon>
          )}
        </Group>
      ))}
      {!isPending && links.length === 0 && (
        <Text size="sm" c="dimmed">
          Nada ligado ainda.
        </Text>
      )}
      {!readOnly && (
        <Select
          // A new key empties the field after each choice.
          key={links.length}
          size="xs"
          searchable
          aria-label="Ligar a"
          placeholder="Ligar a um documento, tarefa, reunião ou contexto"
          nothingFoundMessage="Nada encontrado"
          limit={50}
          value={null}
          onChange={handlePick}
          data={ENTITY_TYPES.map((entity) => ({
            group: ENTITIES[entity].plural,
            items: free
              .filter((node) => node.type === entity)
              .map((node) => ({ value: node.id, label: node.label })),
          }))}
        />
      )}
    </Stack>
  );
}
