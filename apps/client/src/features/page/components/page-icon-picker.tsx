import {
  ActionIcon,
  Button,
  Group,
  Popover,
  SimpleGrid,
  Stack,
} from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { useTranslation } from "react-i18next";
import type { ReactNode } from "react";
import { pageSymbols, pageSymbolValue } from "@/components/common/page-symbol";

export function PageIconPicker({
  icon,
  value,
  onChange,
  readOnly,
  imageActions,
}: {
  icon: ReactNode;
  value?: string | null;
  onChange: (value: string | null) => void;
  readOnly: boolean;
  imageActions?: {
    onUpload: () => void;
    onRemove?: () => void;
    busy?: boolean;
  };
}) {
  const { t } = useTranslation();
  const [opened, { toggle, close }] = useDisclosure();
  if (readOnly) return <span>{icon}</span>;

  const select = (next: string | null) => {
    onChange(next);
    close();
  };

  return (
    <Popover
      opened={opened}
      onClose={close}
      width={260}
      position="bottom"
      trapFocus
      returnFocus
    >
      <Popover.Target>
        <ActionIcon
          variant="transparent"
          c="gray"
          tabIndex={-1}
          aria-label="Escolher ícone da página"
          aria-haspopup="dialog"
          aria-expanded={opened}
          onClick={toggle}
        >
          {icon}
        </ActionIcon>
      </Popover.Target>
      <Popover.Dropdown aria-label="Ícones da página">
        <Stack gap="sm">
          <SimpleGrid cols={5} spacing={4}>
            {pageSymbols.map(([name, label, Icon]) => {
              const next = pageSymbolValue(name);
              return (
                <ActionIcon
                  key={name}
                  size={40}
                  color="gray"
                  variant={value === next ? "light" : "subtle"}
                  aria-pressed={value === next}
                  aria-label={label}
                  title={label}
                  onClick={() => select(next)}
                >
                  <Icon size={20} aria-hidden />
                </ActionIcon>
              );
            })}
          </SimpleGrid>
          <Group gap="xs">
            {imageActions && (
              <Button
                variant="default"
                size="xs"
                loading={imageActions.busy}
                onClick={() => {
                  close();
                  imageActions.onUpload();
                }}
              >
                {t("Upload image")}
              </Button>
            )}
            {imageActions?.onRemove && (
              <Button
                variant="default"
                size="xs"
                disabled={imageActions.busy}
                onClick={() => {
                  close();
                  imageActions.onRemove?.();
                }}
              >
                {t("Remove image")}
              </Button>
            )}
            {value && (
              <Button
                variant="subtle"
                color="gray"
                size="xs"
                onClick={() => select(null)}
              >
                Remover ícone
              </Button>
            )}
          </Group>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}
