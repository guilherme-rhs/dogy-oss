export interface Body {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** The middle of the group. Only bodies that share it push each other. */
  home: { x: number; y: number };
  /** The body in the middle of its group. Forces do not move it. */
  isCentre?: boolean;
  /** True while the user holds the node: forces do not move it. */
  held?: boolean;
}

const REPULSION = 26000;
const SPRING = 0.06;
const SPRING_LENGTH = 120;
const GRAVITY = 0.03;
const FRICTION = 0.6;
const GROUP_GAP = 50;
/** The node in the middle is larger, and its name needs room. */
const CENTRE_PUSH = 2.5;

/** The spiral makes the same graph always open the same way. */
export function spiral(index: number): { x: number; y: number } {
  const angle = index * 2.4;
  const radius = 30 * Math.sqrt(index + 1);
  return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) };
}

/**
 * Start places for a tree: each branch gets its own slice around the root, so
 * a subpage does not settle on the other side of it.
 */
export function branchOut(
  rootId: string,
  childrenOf: Map<string, string[]>,
): Map<string, { x: number; y: number }> {
  const places = new Map<string, { x: number; y: number }>();
  const weigh = (id: string): number =>
    (childrenOf.get(id) ?? []).reduce((sum, child) => sum + weigh(child), 0) ||
    1;
  const place = (id: string, depth: number, from: number, to: number) => {
    const angle = (from + to) / 2;
    const radius = depth * SPRING_LENGTH;
    places.set(id, {
      x: radius * Math.cos(angle),
      y: radius * Math.sin(angle),
    });
    const slice = (to - from) / weigh(id);
    let start = from;
    for (const child of childrenOf.get(id) ?? []) {
      const end = start + slice * weigh(child);
      place(child, depth + 1, start, end);
      start = end;
    }
  };
  place(rootId, 0, 0, 2 * Math.PI);
  return places;
}

/** Moves all nodes one step. `heat` goes from 1 to 0 as the graph settles. */
export function stepLayout(
  bodies: Body[],
  edges: { sourceId: string; targetId: string }[],
  heat: number,
) {
  const byId = new Map(bodies.map((body) => [body.id, body]));

  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    a.vx -= (a.x - a.home.x) * GRAVITY * heat;
    a.vy -= (a.y - a.home.y) * GRAVITY * heat;
    for (let j = i + 1; j < bodies.length; j++) {
      const b = bodies[j];
      if (a.home !== b.home) continue;
      const dx = a.x - b.x || 0.1;
      const dy = a.y - b.y || 0.1;
      const strength =
        a.isCentre || b.isCentre ? REPULSION * CENTRE_PUSH : REPULSION;
      const push = (strength / Math.max(dx * dx + dy * dy, 400)) * heat;
      const distance = Math.hypot(dx, dy);
      a.vx += (dx / distance) * push;
      a.vy += (dy / distance) * push;
      b.vx -= (dx / distance) * push;
      b.vy -= (dy / distance) * push;
    }
  }

  for (const edge of edges) {
    const a = byId.get(edge.sourceId);
    const b = byId.get(edge.targetId);
    if (!a || !b || a.home !== b.home) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.hypot(dx, dy) || 1;
    const pull = ((distance - SPRING_LENGTH) / distance) * SPRING * heat;
    a.vx += dx * pull;
    a.vy += dy * pull;
    b.vx -= dx * pull;
    b.vy -= dy * pull;
  }

  for (const body of bodies) {
    body.vx *= FRICTION;
    body.vy *= FRICTION;
    if (body.held || body.isCentre) continue;
    body.x += body.vx;
    body.y += body.vy;
  }
}

export interface Group {
  id: string;
  x: number;
  y: number;
  radius: number;
}

/** The circle around each group, from the body in its middle. */
export function groupCircles(bodies: Body[]): Group[] {
  return bodies
    .filter((body) => body.isCentre)
    .map(({ id, home }) => {
      const reach = bodies
        .filter((body) => body.home === home)
        .map((body) => Math.hypot(body.x - home.x, body.y - home.y));
      return { id, x: home.x, y: home.y, radius: Math.max(...reach, 45) + 45 };
    });
}

/** The rectangle around all the circles. */
export function boundsOf(circles: { x: number; y: number; radius: number }[]) {
  return {
    left: Math.min(...circles.map(({ x, radius }) => x - radius)),
    right: Math.max(...circles.map(({ x, radius }) => x + radius)),
    top: Math.min(...circles.map(({ y, radius }) => y - radius)),
    bottom: Math.max(...circles.map(({ y, radius }) => y + radius)),
  };
}

/** Places the circles on a spiral that starts at `phase`, with no overlap. */
function spiralOut(groups: Group[], aspect: number, phase: number): Group[] {
  const placed: Group[] = [];
  for (const group of groups) {
    let [x, y] = [0, 0];
    const overlaps = () =>
      placed.some(
        (other) =>
          Math.hypot(other.x - x, other.y - y) <
          other.radius + group.radius + GROUP_GAP,
      );
    for (let turn = 0; overlaps(); turn += 0.15) {
      x = turn * 12 * Math.cos(turn + phase) * aspect;
      y = turn * 12 * Math.sin(turn + phase);
    }
    placed.push({ ...group, x, y });
  }
  return placed;
}

/**
 * Puts the groups side by side with no overlap, the largest first. Of some
 * arrangements, it takes the one that shows largest in the frame. `aspect` is
 * the width of the frame divided by its height.
 */
export function packGroups(bodies: Body[], aspect: number) {
  const groups = groupCircles(bodies).sort((a, b) => b.radius - a.radius);
  const size = (circles: Group[]) => {
    const { left, right, top, bottom } = boundsOf(circles);
    return Math.max((right - left) / aspect, bottom - top);
  };
  const best = Array.from({ length: 12 }, (_, index) =>
    spiralOut(groups, aspect, (index * Math.PI) / 6),
  ).reduce((a, b) => (size(b) < size(a) ? b : a));
  for (const { id, x, y } of best) {
    const { home } = bodies.find((body) => body.id === id);
    moveGroup(bodies, home, x - home.x, y - home.y);
  }
}

export function moveGroup(
  bodies: Body[],
  home: Body["home"],
  dx: number,
  dy: number,
) {
  for (const body of bodies) {
    if (body.home !== home) continue;
    body.x += dx;
    body.y += dy;
  }
  home.x += dx;
  home.y += dy;
}
