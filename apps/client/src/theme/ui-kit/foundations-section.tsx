import type { CSSProperties } from "react";
import { Stack, Text, Title, type TitleOrder } from "@mantine/core";
import {
  IconChevronDown,
  IconFileText,
  IconLock,
  IconPlus,
  IconSearch,
  IconSettings,
  IconTrash,
  IconUser,
} from "@tabler/icons-react";
import {
  dogyColors,
  dogyFocus,
  dogyFontFamily,
  dogyFontFeatures,
  dogyIcon,
  dogyMantineRemaps,
  dogyMantineShadows,
  dogyRadius,
  dogyRadiusScale,
  dogyShadows,
  dogySpacing,
  dogyStatusColors,
  dogyType,
  type DogyStatusColor,
  type DogyTypeRole,
} from "../tokens";
import { titleLetterSpacing } from "../components/Title";
import { KitGroup, KitSection, StateGrid } from "./kit-primitives";
import { contrastRatio, describeContrast, kebab, dogyVar } from "./kit-utils";
import classes from "./ui-kit.module.css";

const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

function ColorSwatch({ name, value }: { name: string; value: string }) {
  const ratio = contrastRatio(value, dogyColors.panel);
  // A translucent token is shown over the panel color, the way the UI layers it.
  const background =
    ratio === null ? `linear-gradient(${dogyVar(name)}, ${dogyVar(name)}), ${dogyVar("panel")}` : dogyVar(name);
  return (
    <div className={classes.swatch}>
      <div className={classes.chip} style={{ background }} />
      <div>
        <Text size="sm" fw={500}>
          {name}
        </Text>
        <Text size="xs" ff="monospace">
          --dds-{kebab(name)}: {value}
        </Text>
        <Text size="xs" c="dimmed">
          {ratio === null ? "Shown on panel, no ratio for a translucent color" : `${describeContrast(ratio)} on panel`}
        </Text>
      </div>
    </div>
  );
}

function SemanticSwatch({ name, token }: { name: string; token: keyof typeof dogyColors }) {
  const value = dogyColors[token];
  const ratio = contrastRatio(value, dogyColors.panel);
  return (
    <div className={classes.swatch}>
      <div className={classes.chip} style={{ background: `var(${name})` }} />
      <div>
        <Text size="sm" fw={500} ff="monospace">
          {name}
        </Text>
        <Text size="xs" ff="monospace">
          {token}: {value}
        </Text>
        <Text size="xs" c="dimmed">
          {ratio === null ? "Translucent" : `${describeContrast(ratio)} on panel`}
        </Text>
      </div>
    </div>
  );
}

function typeStyle(role: DogyTypeRole): CSSProperties {
  const name = `--dds-${kebab(role)}`;
  return {
    fontSize: `var(${name}-size)`,
    fontWeight: `var(${name}-weight)`,
    lineHeight: `var(${name}-line-height)`,
    letterSpacing: dogyType[role].letterSpacing ? `var(${name}-letter-spacing)` : undefined,
  };
}

const TYPE_ROLES = Object.keys(dogyType) as DogyTypeRole[];
const TITLE_ORDERS: TitleOrder[] = [1, 2, 3, 4, 5, 6];
const titleRole = (order: TitleOrder) =>
  order === 1 ? "display text, Mantine's 34px / 700" : order <= 3 ? "page title" : "section title";
const STATUS_COLORS = Object.keys(dogyStatusColors) as DogyStatusColor[];
const ICONS = [IconSearch, IconPlus, IconSettings, IconTrash, IconLock, IconUser, IconFileText, IconChevronDown];
const ICON_STROKES = [
  { stroke: dogyIcon.strokeEmpty, label: `${dogyIcon.strokeEmpty}: empty states` },
  { stroke: dogyIcon.stroke, label: `${dogyIcon.stroke}: Dogy default` },
  { stroke: 2, label: `2: Tabler's default, drawn at ${dogyIcon.stroke} by the global rule` },
];
const RADIUS_SCALE = Object.entries(dogyRadiusScale) as [keyof typeof dogyRadiusScale, number][];
// Mantine's xl keeps its own shadow in both schemes.
const THEME_SHADOWS = [...Object.entries(dogyMantineShadows), ["xl", "Mantine's"]] as [string, string][];

export function FoundationsSection() {
  return (
    <KitSection id="foundations" title="Foundations">
      <KitGroup title="Colors" description={`Contrast is measured against panel (${dogyColors.panel}).`}>
        <div className={classes.swatchGrid}>
          {Object.entries(dogyColors).map(([name, value]) => (
            <ColorSwatch key={name} name={name} value={value} />
          ))}
        </div>
      </KitGroup>

      <KitGroup
        title="Mantine semantic colors"
        description="Remapped to Dogy colors in both schemes."
      >
        <div className={classes.swatchGrid}>
          {Object.entries(dogyMantineRemaps).map(([name, token]) => (
            <SemanticSwatch key={name} name={name} token={token} />
          ))}
        </div>
      </KitGroup>

      <KitGroup title="Status colors" description="Text color on its own background.">
        <StateGrid
          cells={STATUS_COLORS.map((color) => {
            const { bg, text } = dogyStatusColors[color];
            const ratio = contrastRatio(text, bg);
            return {
              label: `${capitalize(color)}: ${ratio === null ? "no ratio for a translucent background" : describeContrast(ratio)}`,
              node: (
                <span
                  className={classes.statusPill}
                  style={{ backgroundColor: `var(--dds-status-${color}-bg)`, color: `var(--dds-status-${color}-text)` }}
                >
                  <span className={classes.statusDot} aria-hidden />
                  {capitalize(color)}
                </span>
              ),
            };
          })}
        />
      </KitGroup>

      <KitGroup title="Type scale" description={`${dogyFontFamily} with font-feature-settings ${dogyFontFeatures}.`}>
        <Stack gap="md">
          {TYPE_ROLES.map((role) => {
            const spec = dogyType[role];
            return (
              <div key={role}>
                <Text size="xs" c="dimmed">
                  {role}: {spec.size}px / {spec.weight} / {spec.lineHeight}
                  {spec.letterSpacing ? ` / ${spec.letterSpacing}` : ""}
                </Text>
                <p className={classes.typeSample} style={typeStyle(role)}>
                  Quarterly planning notes for the design team
                </p>
              </div>
            );
          })}
        </Stack>
      </KitGroup>

      <KitGroup
        title="Titles"
        description="Mantine Title by order, drawn as divs so the samples stay out of the page outline."
      >
        <Stack gap="md">
          {TITLE_ORDERS.map((order) => (
            <div key={order}>
              <Text size="xs" c="dimmed">
                Order {order}: {titleRole(order)}
                {titleLetterSpacing({ order }) ? ` / ${titleLetterSpacing({ order })}` : ""}
              </Text>
              <Title order={order} component="div">
                Quarterly planning notes
              </Title>
            </div>
          ))}
        </Stack>
      </KitGroup>

      <KitGroup title="Radius">
        <StateGrid
          cells={Object.entries(dogyRadius).map(([key, px]) => ({
            label: `${key}: ${px}px`,
            node: <div className={classes.radiusBox} style={{ borderRadius: `var(--dds-radius-${kebab(key)})` }} />,
          }))}
        />
      </KitGroup>

      <KitGroup
        title="Radius scale"
        description="Mantine's radius scale; sm is the default radius, so components without a radius prop are 8px."
      >
        <StateGrid
          cells={RADIUS_SCALE.map(([size, px]) => ({
            label: `${size}: ${px}px${size === "sm" ? ", the default" : ""}`,
            node: <div className={classes.radiusBox} style={{ borderRadius: `var(--mantine-radius-${size})` }} />,
          }))}
        />
      </KitGroup>

      <KitGroup title="Shadows" description="On the canvas color, the background panels sit on.">
        <div className={classes.shadowStage}>
          <StateGrid
            cells={Object.keys(dogyShadows).map((key) => ({
              label: key,
              node: <div className={classes.shadowCard} style={{ boxShadow: `var(--dds-shadow-${kebab(key)})` }} />,
            }))}
          />
        </div>
      </KitGroup>

      <KitGroup
        title="Theme shadows"
        description="Mantine's shadow scale: the four Dogy shadows at xs to lg, Mantine's own at xl."
      >
        <div className={classes.shadowStage}>
          <StateGrid
            cells={THEME_SHADOWS.map(([size, token]) => ({
              label: `${size}: ${token}`,
              node: <div className={classes.shadowCard} style={{ boxShadow: `var(--mantine-shadow-${size})` }} />,
            }))}
          />
        </div>
      </KitGroup>

      <KitGroup title="Spacing">
        <Stack gap="xs">
          {Object.entries(dogySpacing).map(([key, px]) => (
            <div key={key} className={classes.spaceRow}>
              <div className={classes.spaceBar} style={{ width: `var(--dds-space-${kebab(key)})` }} />
              <Text size="xs">
                {key}: {px}px
              </Text>
            </div>
          ))}
        </Stack>
      </KitGroup>

      <KitGroup title="Focus" description="Static samples of the Dogy focus treatments.">
        <StateGrid
          cells={[
            {
              label: `Field: accent border and ${dogyFocus.ring}px accent ring`,
              node: <div className={classes.focusField}>Focused field</div>,
            },
            {
              label: `Everything else: ${dogyFocus.outline}px accent outline, ${dogyFocus.offset}px offset`,
              node: <div className={classes.focusButton}>Focused button</div>,
            },
          ]}
        />
      </KitGroup>

      <KitGroup title="Icons" description={`Tabler icons at ${dogyIcon.size}px.`}>
        <Stack gap="sm">
          {ICON_STROKES.map(({ stroke, label }) => (
            <div key={stroke} className={classes.iconRow}>
              {ICONS.map((Icon, index) => (
                <Icon key={index} size={dogyIcon.size} stroke={stroke} aria-hidden />
              ))}
              <Text size="xs" c="dimmed">
                Stroke {label}
              </Text>
            </div>
          ))}
        </Stack>
      </KitGroup>
    </KitSection>
  );
}
