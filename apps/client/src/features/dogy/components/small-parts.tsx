import type { ReactNode } from "react";
import {
  Button,
  Group,
  Popover,
  Stack,
  ThemeIcon,
  Tooltip,
} from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { IconAdjustmentsHorizontal } from "@tabler/icons-react";
import clsx from "clsx";
import { CopyButton } from "@/components/common/copy-button";
import type { EntityType, ItemType } from "../dogy-api";
import { ENTITIES, TYPES } from "../dogy-labels";
import classes from "../dogy.module.css";

export function EntityIcon({ type }: { type: EntityType }) {
  const { icon: Icon, label } = ENTITIES[type];
  return (
    <span
      className={clsx(classes.entity, classes[type])}
      role="img"
      aria-label={label}
    >
      <Icon size={15} />
    </span>
  );
}

export function CopyValue({ value, label }: { value: string; label: string }) {
  return (
    <CopyButton value={value} timeout={2000}>
      {({ copied, copy }) => (
        <Button variant="default" onClick={copy}>
          {copied ? "Copiado" : label}
        </Button>
      )}
    </CopyButton>
  );
}

/**
 * What shows over a map. On small screens it opens from a button, so the map
 * stays on the first screen.
 */
export function MapOptions({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const isNarrow = useMediaQuery("(max-width: 1000px)");
  if (!isNarrow) {
    return (
      <Group gap="lg" mb="md">
        {children}
      </Group>
    );
  }
  return (
    <Popover width={340} position="bottom-start" shadow="md" trapFocus>
      <Popover.Target>
        <Button
          variant="default"
          mb="sm"
          leftSection={<IconAdjustmentsHorizontal size={16} />}
        >
          {label}
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <Stack gap="md">{children}</Stack>
      </Popover.Dropdown>
    </Popover>
  );
}

export function ItemTypeIcon({ type }: { type: ItemType }) {
  const { icon: Icon, color, label } = TYPES[type];
  return (
    <Tooltip label={label} openDelay={300}>
      <ThemeIcon variant="light" color={color} size={20} aria-label={label}>
        <Icon size={13} />
      </ThemeIcon>
    </Tooltip>
  );
}

export function ExampleBadge({ show }: { show: boolean }) {
  return show ? <span className={classes.example}>exemplo</span> : null;
}
