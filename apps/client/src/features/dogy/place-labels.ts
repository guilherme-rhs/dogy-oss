export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface LabelInput {
  id: string;
  text: string;
  /** The node, in pixels on the screen. */
  x: number;
  y: number;
  radius: number;
  fontSize: number;
  fontWeight: number;
  /** The circle of a space's group. The name of a space always shows. */
  group?: { x: number; y: number; radius: number };
}

export interface Label extends LabelInput {
  /** Which of the places around the node the label took. */
  side: number;
  /** The middle of the text, at its baseline. */
  textX: number;
  textY: number;
  box: Box;
}

const GAP = 5;

const overlap = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

let canvas: CanvasRenderingContext2D;
const widths = new Map<string, number>();

let fontFamily: string;

function measure({ text, fontSize, fontWeight }: LabelInput) {
  canvas ??= document.createElement("canvas").getContext("2d");
  fontFamily ??= getComputedStyle(document.body).fontFamily;
  const font = `${fontWeight} ${fontSize}px ${fontFamily}`;
  const key = `${font}|${text}`;
  if (!widths.has(key)) {
    canvas.font = font;
    widths.set(key, canvas.measureText(text).width);
  }
  return widths.get(key);
}

/** The places a label can take around its node, the best first. */
function options(input: LabelInput): Label[] {
  const { x, y, radius, fontSize } = input;
  const half = measure(input) / 2;
  const side = radius + GAP + half;
  const down = radius + GAP + fontSize;
  return [
    [x, y + down],
    [x, y - radius - GAP - 2],
    [x + side, y + fontSize * 0.35],
    [x - side, y + fontSize * 0.35],
    [x + half, y + down],
    [x - half, y + down],
    [x + half, y - radius - GAP - 2],
    [x - half, y - radius - GAP - 2],
  ].map(([textX, textY], side) => ({
    ...input,
    side,
    textX,
    textY,
    box: {
      left: textX - half - 2,
      right: textX + half + 2,
      top: textY - fontSize,
      bottom: textY + fontSize * 0.3,
    },
  }));
}

/**
 * Gives each label a free place, the first labels first. A label with no free
 * place is left out: its name shows on hover, or after the user zooms in. The
 * name of a space goes to the edge of its group then, or over its pages. No
 * label goes past the sides of the frame, except the name of a space with no
 * other place.
 */
export function placeLabels(
  inputs: LabelInput[],
  frame: { left: number; right: number },
  showAll = false,
): Label[] {
  const nodes = inputs.map(({ x, y, radius }) => ({
    left: x - radius,
    right: x + radius,
    top: y - radius,
    bottom: y + radius,
  }));
  const placed: Label[] = [];
  const isClear = ({ box }: Label) =>
    !placed.some((other) => overlap(box, other.box));
  const isFree = (label: Label) =>
    isClear(label) && !nodes.some((node) => overlap(label.box, node));
  const isInside = ({ box }: Label) =>
    box.left >= frame.left && box.right <= frame.right;
  for (const input of inputs) {
    const near = options(input);
    const atEdge = input.group
      ? options({ ...input, ...input.group }).slice(0, 2)
      : [];
    const all = [...near, ...atEdge];
    const inside = all.filter(isInside);
    const place =
      inside.find(isFree) ??
      (input.group
        ? (inside.find(isClear) ?? all.find(isFree) ?? all.find(isClear))
        : undefined) ??
      (showAll ? (inside[0] ?? near[0]) : undefined);
    if (place) placed.push(place);
  }
  return placed;
}

/**
 * Shows one label in full and inside the frame, and takes out the labels that
 * it would cover.
 */
export function showInFull(
  labels: Label[],
  input: LabelInput,
  frame: { left: number; right: number },
  showAll = false,
): Label[] {
  const old = labels.find(({ id }) => id === input.id);
  const full = options(input)[old?.side ?? 0];
  const { left, right } = full.box;
  const move =
    left < frame.left ? frame.left - left : Math.min(0, frame.right - right);
  full.textX += move;
  full.box = { ...full.box, left: left + move, right: right + move };
  return [
    ...labels.filter(
      (label) =>
        label.id !== input.id && (showAll || !overlap(label.box, full.box)),
    ),
    full,
  ];
}
