import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { ActionIcon, Button, Tooltip } from "@mantine/core";
import { IconFocusCentered, IconMinus, IconPlus } from "@tabler/icons-react";
import clsx from "clsx";
import type { GraphEdge, GraphNode } from "../dogy-api";
import { ENTITIES, fullName } from "../dogy-labels";
import {
  Body,
  boundsOf,
  branchOut,
  groupCircles,
  moveGroup,
  packGroups,
  spiral,
  stepLayout,
} from "../force-layout";
import { LabelInput, placeLabels, showInFull } from "../place-labels";
import { projectColor } from "./project-icon";
import classes from "../dogy.module.css";

/** A space in the general map: the middle of the group with its content. */
export interface SpaceNode {
  id: string;
  type: "space";
  label: string;
  url: string;
  spaceId: string;
  color: string;
}

export type MapNode = GraphNode | SpaceNode;

export interface MapEdge {
  sourceId: string;
  targetId: string;
  kind: GraphEdge["kind"] | "espaco";
}

interface Props {
  /** With space nodes, each space is a group apart from the others. */
  graph: { nodes: MapNode[]; edges: MapEdge[] };
  selectedId?: string;
  onSelect: (node: MapNode) => void;
  onOpen: (node: MapNode) => void;
}

interface View {
  x: number;
  y: number;
  scale: number;
}

const shorten = (label: string) =>
  label.length > 24 ? `${label.slice(0, 23)}…` : label;

/** How far from a point a finger can land and still mean it, in pixels. */
const FINGER = 24;

const clampScale = (scale: number) => Math.min(3, Math.max(0.1, scale));

/** Which labels take their place first. Inside a type, the most linked. */
const LABEL_RANK = { space: 300, context: 200, doc: 100, meeting: 0, task: 0 };

const TEXT_STYLES = {
  space: { fontSize: 15, fontWeight: 700 },
  context: { fontSize: 14, fontWeight: 700 },
  other: { fontSize: 12, fontWeight: 500 },
};

export function GraphView({ graph, selectedId, onSelect, onOpen }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const bodiesRef = useRef<Body[]>([]);
  const heatRef = useRef(0);
  const frameRef = useRef(0);
  const dragRef = useRef<{
    node?: MapNode;
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);
  /** The fingers on the map. With two, they move and zoom it. */
  const fingersRef = useRef(new Map<number, { x: number; y: number }>());
  const movedByHandRef = useRef(false);
  const [tick, redraw] = useReducer((count: number) => count + 1, 0);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [showAllNames, setShowAllNames] = useState(false);
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 });
  const [fittedScale, setFittedScale] = useState(1);

  /** The sides of the map after the last fit, at scale 1. */
  const [sides, setSides] = useState({ left: -Infinity, right: Infinity });

  const neighbours = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const node of graph.nodes) map.set(node.id, new Set([node.id]));
    for (const { sourceId, targetId } of graph.edges) {
      if (!map.has(sourceId) || !map.has(targetId)) continue;
      map.get(sourceId).add(targetId);
      map.get(targetId).add(sourceId);
    }
    return map;
  }, [graph]);

  const radii = useMemo(
    () =>
      new Map(
        graph.nodes.map((node) => {
          const links = neighbours.get(node.id).size - 1;
          const base = node.type === "space" ? 10 : 5;
          const radius = base + Math.min(14, 2.4 * Math.sqrt(links));
          return [node.id, radius];
        }),
      ),
    [graph, neighbours],
  );
  const isGrouped = graph.nodes.some(({ type }) => type === "space");

  const fit = () => {
    const box = svgRef.current?.getBoundingClientRect();
    const bodies = bodiesRef.current;
    if (!box?.width || bodies.length === 0) return;
    const circles = isGrouped
      ? groupCircles(bodies)
      : bodies.map(({ x, y }) => ({ x, y, radius: 0 }));
    const { left, right, top, bottom } = boundsOf(circles);
    // The margin leaves room for the labels, which keep their size in a group
    // map of any size.
    const scale = Math.min(
      1.6,
      clampScale(
        isGrouped
          ? Math.min(
              (box.width - Math.max(150, box.width * 0.28)) / (right - left),
              (box.height - 40) / (bottom - top),
            )
          : Math.min(
              box.width / (right - left + 220),
              box.height / (bottom - top + 110),
            ),
      ),
    );
    movedByHandRef.current = false;
    const middle = (left + right) / 2;
    const half = box.width / 2 / scale;
    setFittedScale(scale);
    setSides({ left: middle - half, right: middle + half });
    setView({
      x: -middle * scale,
      y: (-(top + bottom) / 2) * scale,
      scale,
    });
  };

  const run = (heat: number) => {
    heatRef.current = Math.max(heatRef.current, heat);
    cancelAnimationFrame(frameRef.current);
    const tick = () => {
      stepLayout(bodiesRef.current, graph.edges, heatRef.current);
      heatRef.current *= 0.97;
      redraw();
      if (heatRef.current > 0.02) {
        frameRef.current = requestAnimationFrame(tick);
      }
    };
    frameRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    // Nodes that were on screen keep their place when the graph changes.
    const known = new Map(bodiesRef.current.map((body) => [body.id, body]));
    const isFirst = known.size === 0;
    const centre = { x: 0, y: 0 };
    const homes = new Map(
      graph.nodes
        .filter(({ type }) => type === "space")
        .map(({ spaceId }) => [spaceId, { x: 0, y: 0 }]),
    );
    const childrenOf = new Map<string, string[]>();
    for (const { sourceId, targetId, kind } of graph.edges) {
      if (kind !== "espaco" && kind !== "subpagina") continue;
      childrenOf.set(sourceId, [...(childrenOf.get(sourceId) ?? []), targetId]);
    }
    const branches = new Map(
      [...homes.keys()].flatMap((id) => [...branchOut(id, childrenOf)]),
    );
    bodiesRef.current = graph.nodes.map((node, index) => {
      const old = isGrouped ? undefined : known.get(node.id);
      const isCentre = node.type === "space";
      const start = branches.get(node.id) ?? old ?? spiral(index);
      return {
        id: node.id,
        x: start.x,
        y: start.y,
        vx: 0,
        vy: 0,
        home: homes.get(node.spaceId) ?? centre,
        isCentre,
      };
    });
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Groups change size with their content, so they settle before they show.
    const settles = isFirst || still || isGrouped;
    for (let i = 0; settles && i < 300; i++) {
      stepLayout(bodiesRef.current, graph.edges, 1 - i / 330);
    }
    if (isGrouped) {
      const box = svgRef.current.getBoundingClientRect();
      packGroups(bodiesRef.current, box.width / box.height);
    }
    if (isFirst || isGrouped) fit();
    redraw();
    if (!still && !isGrouped) run(isFirst ? 0.05 : 0.5);
    return () => cancelAnimationFrame(frameRef.current);
  }, [graph]);

  useEffect(() => {
    // The choice can come from a list or the search, with the node off screen.
    const box = svgRef.current.getBoundingClientRect();
    const body = bodiesRef.current.find(({ id }) => id === selectedId);
    if (!body) return;
    setView((old) => {
      const isOutside =
        Math.abs(body.x * old.scale + old.x) > box.width / 2 - 30 ||
        Math.abs(body.y * old.scale + old.y) > box.height / 2 - 30;
      return isOutside
        ? { ...old, x: -body.x * old.scale, y: -body.y * old.scale }
        : old;
    });
  }, [selectedId]);

  // A turned phone or a closed menu changes the width of the map.
  useEffect(() => {
    let { width } = svgRef.current.getBoundingClientRect();
    const observer = new ResizeObserver(([{ contentRect }]) => {
      if (contentRect.width === width) return;
      width = contentRect.width;
      if (!movedByHandRef.current) fit();
    });
    observer.observe(svgRef.current);
    return () => observer.disconnect();
  }, [isGrouped]);

  const zoom = (factor: number, atX = 0, atY = 0) => {
    movedByHandRef.current = true;
    setView((old) => {
      const scale = clampScale(old.scale * factor);
      const ratio = scale / old.scale;
      return {
        scale,
        x: atX - (atX - old.x) * ratio,
        y: atY - (atY - old.y) * ratio,
      };
    });
  };

  useEffect(() => {
    const svg = svgRef.current;
    // React's onWheel is passive and cannot stop the page from scrolling.
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const box = svg.getBoundingClientRect();
      zoom(
        Math.exp(-event.deltaY * 0.0015),
        event.clientX - box.left - box.width / 2,
        event.clientY - box.top - box.height / 2,
      );
    };
    svg.addEventListener("wheel", handleWheel, { passive: false });
    return () => svg.removeEventListener("wheel", handleWheel);
  }, []);

  const handlePointerDown = (event: React.PointerEvent) => {
    if (event.pointerType !== "mouse") setHoveredId(null);
    const fingers = fingersRef.current;
    if (event.isPrimary) fingers.clear();
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    svgRef.current.setPointerCapture(event.pointerId);
    if (fingers.size > 1) {
      endDrag(false);
      return;
    }
    const id = (event.target as Element).closest("[data-node]")?.id;
    const node = graph.nodes.find((other) => other.id === id);
    dragRef.current = {
      node,
      x: event.clientX,
      y: event.clientY,
      moved: false,
    };
  };

  /** Two fingers: the point between them stays under them. */
  const pinch = (event: React.PointerEvent) => {
    const fingers = fingersRef.current;
    const measure = () => {
      const [a, b] = [...fingers.values()];
      return {
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
        distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      };
    };
    const before = measure();
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const after = measure();
    const box = svgRef.current.getBoundingClientRect();
    setView((old) => ({
      ...old,
      x: old.x + after.x - before.x,
      y: old.y + after.y - before.y,
    }));
    zoom(
      after.distance / before.distance,
      after.x - box.left - box.width / 2,
      after.y - box.top - box.height / 2,
    );
  };

  /** A small point is hard to hit with a finger, so the nearest one counts. */
  const nodeNear = (event: React.PointerEvent) => {
    const box = svgRef.current.getBoundingClientRect();
    const x = (event.clientX - box.left - box.width / 2 - view.x) / view.scale;
    const y = (event.clientY - box.top - box.height / 2 - view.y) / view.scale;
    let best = { id: "", distance: FINGER / view.scale };
    for (const body of bodiesRef.current) {
      const distance = Math.hypot(body.x - x, body.y - y) - radii.get(body.id);
      if (distance < best.distance) best = { id: body.id, distance };
    }
    return graph.nodes.find(({ id }) => id === best.id);
  };

  const handlePointerMove = (event: React.PointerEvent) => {
    const fingers = fingersRef.current;
    if (fingers.size === 2 && fingers.has(event.pointerId)) {
      pinch(event);
      return;
    }
    const drag = dragRef.current;
    if (!drag) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (
      !drag.moved &&
      Math.hypot(dx, dy) < (event.pointerType === "touch" ? 8 : 4)
    )
      return;
    Object.assign(drag, { x: event.clientX, y: event.clientY, moved: true });
    const body = bodiesRef.current.find((other) => other.id === drag.node?.id);
    if (body?.isCentre) {
      moveGroup(bodiesRef.current, body.home, dx / view.scale, dy / view.scale);
      redraw();
    } else if (body) {
      body.held = true;
      body.x += dx / view.scale;
      body.y += dy / view.scale;
      run(0.3);
    } else {
      movedByHandRef.current = true;
      setView((old) => ({ ...old, x: old.x + dx, y: old.y + dy }));
    }
  };

  const endDrag = (isClick: boolean) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag?.node) return;
    const body = bodiesRef.current.find((other) => other.id === drag.node.id);
    if (body) body.held = false;
    if (!isClick || drag.moved) return;
    if (drag.node.id === selectedId) onOpen(drag.node);
    else onSelect(drag.node);
  };

  const handlePointerEnd = (event: React.PointerEvent, isClick: boolean) => {
    fingersRef.current.delete(event.pointerId);
    const drag = dragRef.current;
    if (isClick && event.pointerType === "touch" && drag && !drag.node) {
      drag.node = nodeNear(event);
    }
    endDrag(isClick);
  };

  const places = new Map(bodiesRef.current.map((body) => [body.id, body]));
  const nodesById = useMemo(
    () => new Map(graph.nodes.map((node) => [node.id, node])),
    [graph],
  );
  const focus =
    nodesById.get(hoveredId) ??
    nodesById.get(focusedId) ??
    nodesById.get(selectedId);
  const near = focus ? neighbours.get(focus.id) : undefined;
  const zoomRatio = view.scale / fittedScale;
  const labelOpacity = showAllNames
    ? 1
    : Math.max(0, Math.min(1, (zoomRatio - 1.12) / 0.6));
  const showNamesAtZoom = labelOpacity > 0;

  // Labels keep their size on screen at every zoom, so their places are in
  // pixels, from the middle of the map.
  const labelOf = (node: MapNode, text: string): LabelInput => {
    const place = places.get(node.id);
    const style = TEXT_STYLES[node.type] ?? TEXT_STYLES.other;
    return {
      id: node.id,
      text,
      x: place.x * view.scale,
      y: place.y * view.scale,
      radius: radii.get(node.id) * view.scale,
      ...style,
    };
  };
  const freeLabels = useMemo(() => {
    if (!showNamesAtZoom) return [];
    const rank = (node: MapNode) => LABEL_RANK[node.type] + radii.get(node.id);
    const groups = new Map(
      (isGrouped ? groupCircles(bodiesRef.current) : []).map((group) => [
        group.id,
        {
          x: group.x * view.scale,
          y: group.y * view.scale,
          radius: group.radius * view.scale,
        },
      ]),
    );
    return placeLabels(
      graph.nodes
        .filter(({ id }) => places.has(id))
        .sort((a, b) => rank(b) - rank(a))
        .map((node) => ({
          ...labelOf(node, shorten(node.label)),
          group: groups.get(node.id),
        })),
      { left: sides.left * view.scale, right: sides.right * view.scale },
      showAllNames,
    );
  }, [graph, tick, view.scale, sides, showNamesAtZoom, showAllNames]);
  const halfWidth =
    (svgRef.current?.getBoundingClientRect().width ?? 0) / 2 || Infinity;
  const labels =
    focus && places.has(focus.id)
      ? showInFull(
          freeLabels,
          labelOf(focus, fullName(focus)),
          {
            left: -halfWidth - view.x,
            right: halfWidth - view.x,
          },
          showAllNames,
        )
      : freeLabels;

  return (
    <div className={classes.graphFrame}>
      <svg
        ref={svgRef}
        className={classes.graph}
        role="group"
        aria-label="Grafo de ligações"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => handlePointerEnd(event, true)}
        onPointerCancel={(event) => handlePointerEnd(event, false)}
      >
        {/* The nested svg puts the origin in the middle of the frame. */}
        <svg x="50%" y="50%" overflow="visible">
          <g transform={`translate(${view.x} ${view.y}) scale(${view.scale})`}>
            {isGrouped &&
              groupCircles(bodiesRef.current).map((group) => {
                const space = nodesById.get(group.id);
                if (space?.type !== "space") return null;
                return (
                  <circle
                    key={group.id}
                    className={classes.group}
                    style={{ color: space.color }}
                    cx={group.x}
                    cy={group.y}
                    r={group.radius}
                    data-faded={
                      (focus && focus.spaceId !== space.spaceId) || undefined
                    }
                  />
                );
              })}
            {graph.edges.map(({ sourceId, targetId, kind }) => {
              const a = places.get(sourceId);
              const b = places.get(targetId);
              if (!a || !b) return null;
              const strong =
                !!focus && (sourceId === focus.id || targetId === focus.id);
              const crosses =
                nodesById.get(sourceId).spaceId !==
                nodesById.get(targetId).spaceId;
              return (
                <line
                  key={`${sourceId}-${targetId}-${kind}`}
                  className={classes.edge}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  data-kind={crosses ? "entre-espacos" : kind}
                  data-strong={strong || undefined}
                  data-faded={(near && !strong) || undefined}
                />
              );
            })}
            {graph.nodes.map((node) => {
              const place = places.get(node.id);
              if (!place) return null;
              const kindLabel =
                node.type === "space" ? "Espaço" : ENTITIES[node.type].label;
              return (
                <g
                  key={node.id}
                  id={node.id}
                  data-node={node.type}
                  className={clsx(classes.node, classes[node.type])}
                  style={
                    node.type === "space"
                      ? { color: node.color }
                      : node.projectId
                        ? ({
                            "--entity-text": projectColor({
                              color: node.projectColor,
                            }),
                          } as React.CSSProperties)
                        : undefined
                  }
                  transform={`translate(${place.x} ${place.y})`}
                  role="button"
                  tabIndex={0}
                  aria-label={`${kindLabel}: ${fullName(node)}`}
                  data-selected={node.id === selectedId || undefined}
                  data-faded={(near && !near.has(node.id)) || undefined}
                  onPointerEnter={(event) => {
                    if (event.pointerType === "mouse") setHoveredId(node.id);
                  }}
                  onPointerLeave={() => {
                    setHoveredId((id) => (id === node.id ? null : id));
                  }}
                  onFocus={(event) => {
                    if (event.currentTarget.matches(":focus-visible"))
                      setFocusedId(node.id);
                  }}
                  onBlur={() => setFocusedId(null)}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" && event.key !== " ") return;
                    event.preventDefault();
                    if (node.id === selectedId) onOpen(node);
                    else onSelect(node);
                  }}
                >
                  <circle r={radii.get(node.id)} />
                </g>
              );
            })}
          </g>
          <g transform={`translate(${view.x} ${view.y})`} aria-hidden>
            {labels.map((label) => (
              <text
                key={label.id}
                className={classes.nodeLabel}
                x={label.textX}
                y={label.textY}
                fontSize={label.fontSize}
                fontWeight={label.fontWeight}
                data-label={label.id}
                style={{
                  opacity:
                    label.id === focus?.id
                      ? 1
                      : labelOpacity * (near && !near.has(label.id) ? 0.2 : 1),
                }}
              >
                {label.text}
              </text>
            ))}
          </g>
        </svg>
      </svg>
      <div
        className={classes.graphTools}
        role="group"
        aria-label="Controles do mapa"
      >
        <Tooltip label="Aproximar">
          <ActionIcon
            variant="default"
            aria-label="Aproximar"
            onClick={() => zoom(1.3)}
          >
            <IconPlus size={16} />
          </ActionIcon>
        </Tooltip>
        <Tooltip label="Afastar">
          <ActionIcon
            variant="default"
            aria-label="Afastar"
            onClick={() => zoom(1 / 1.3)}
          >
            <IconMinus size={16} />
          </ActionIcon>
        </Tooltip>
        <Tooltip label="Ver tudo">
          <ActionIcon variant="default" aria-label="Ver tudo" onClick={fit}>
            <IconFocusCentered size={16} />
          </ActionIcon>
        </Tooltip>
        <Tooltip
          label={
            showAllNames
              ? "Voltar aos nomes automáticos"
              : "Mostrar todos os nomes"
          }
        >
          <Button
            size="compact-sm"
            variant={showAllNames ? "light" : "default"}
            color="gray"
            aria-label="Mostrar todos os nomes"
            aria-pressed={showAllNames}
            onClick={() => setShowAllNames((show) => !show)}
          >
            Nomes
          </Button>
        </Tooltip>
      </div>
    </div>
  );
}
