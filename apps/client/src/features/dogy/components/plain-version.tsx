import { useState } from "react";
import { Button, Group, Stack, Text, Textarea, Title } from "@mantine/core";
import { usePageVersion, useSavePageVersion } from "../dogy-api";
import { PlainText } from "./plain-text";
import classes from "../dogy.module.css";

interface Props {
  pageId: string;
  title: string;
  canEdit: boolean;
}

/** The non-tech text of a page. The tech text is the page itself. */
export function PlainVersion({ pageId, title, canEdit }: Props) {
  const { data: version, isError } = usePageVersion(pageId);
  const save = useSavePageVersion();
  const [draft, setDraft] = useState<string | null>(null);

  const handleSave = async () => {
    try {
      await save.mutateAsync({ pageId, content: draft });
      setDraft(null);
    } catch {
      // The mutation shows the message. The text stays in the field.
    }
  };

  return (
    <article className={classes.plain}>
      <Group justify="space-between" align="flex-start" mb="lg">
        <Title order={1} className={classes.documentTitle}>
          {title || "Sem título"}
        </Title>
        {canEdit && version && draft === null && (
          <Button variant="default" onClick={() => setDraft(version.content)}>
            {version.content ? "Editar texto" : "Escrever texto"}
          </Button>
        )}
      </Group>

      {isError && <Text c="red">Não foi possível carregar este texto.</Text>}
      {draft !== null ? (
        <Stack gap="sm">
          <Textarea
            label="Versão sem termos técnicos"
            description="Comece a linha com ## para um subtítulo, com - para uma lista ou com 1. para passos."
            autosize
            minRows={12}
            autoFocus
            maxLength={100_000}
            value={draft}
            onChange={(event) => setDraft(event.currentTarget.value)}
          />
          <Group gap="xs">
            <Button loading={save.isPending} onClick={handleSave}>
              Salvar
            </Button>
            <Button variant="default" onClick={() => setDraft(null)}>
              Cancelar
            </Button>
          </Group>
        </Stack>
      ) : version?.content ? (
        <PlainText content={version.content} />
      ) : (
        version && (
          <Text c="dimmed">
            Este documento ainda não tem a versão Não tech.
          </Text>
        )
      )}
    </article>
  );
}
