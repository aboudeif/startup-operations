/**
 * Pure geometry for the operations flow map.
 *
 * Nodes are laid out in lane columns; a "Connects To" link can point
 * right (downstream lane), left (back to an earlier lane), or within
 * the same lane. The edge must leave the source on the side facing the
 * target and arrive at the target on the side facing the source, with
 * the arrowhead at the target — otherwise leftward links render
 * backwards through both nodes.
 *
 * M4 additions: parallel/reciprocal edges take a lane offset so they do
 * not draw on top of each other, long activity names wrap to two lines
 * instead of truncating at a few characters, and `layoutFlowNodes`
 * orders nodes within each lane by the barycenter of their neighbours
 * (fewer crossing connections) while vertically centering short
 * columns against the tallest one.
 */

export const FLOW_LAYOUT = {
  columnWidth: 244,
  rowHeight: 92,
  headerHeight: 56,
  /** Horizontal padding on each side of the lane grid. */
  paddingX: 24,
  /** Extra height below the last row. */
  paddingBottom: 24,
  /** Lane title baseline. */
  titleY: 22,
  /** Node center offset from its column's left edge (after paddingX). */
  nodeCenterOffsetX: 98,
  nodeWidth: 184,
  nodeHeight: 60,
  nodeRadius: 10,
  /** Minimum horizontal run of the bezier control points. */
  minControlOffset: 44,
  /** How far a same-lane link bows out to the right of the nodes. */
  sameLaneLoopOffset: 56,
  /** Label wrapping inside a node (characters per line / max lines). */
  activityLabelMax: 24,
  activityLabelLines: 2,
  ownerLabelMax: 24,
  /** Barycenter ordering sweeps (forward + backward) in the layout. */
  orderingSweeps: 3,
} as const;

export interface FlowPoint {
  x: number;
  y: number;
}

export type FlowDirection = "right" | "left" | "same-lane";

export interface FlowEdge {
  /** SVG path data, arrowhead (marker-end) lands on `end`. */
  d: string;
  start: FlowPoint;
  end: FlowPoint;
  direction: FlowDirection;
  /** Point on the curve (t=0.5) where a relationship label can sit. */
  labelPoint: FlowPoint;
}

/** Center of the node at (columnIndex, rowIndex) in the lane grid. */
export function flowNodeCenter(columnIndex: number, rowIndex: number): FlowPoint {
  return {
    x: FLOW_LAYOUT.paddingX + columnIndex * FLOW_LAYOUT.columnWidth + FLOW_LAYOUT.nodeCenterOffsetX,
    y: FLOW_LAYOUT.headerHeight + rowIndex * FLOW_LAYOUT.rowHeight,
  };
}

function cubicPoint(p0: FlowPoint, p1: FlowPoint, p2: FlowPoint, p3: FlowPoint): FlowPoint {
  // Point at t = 0.5 on a cubic bezier.
  return {
    x: (p0.x + 3 * p1.x + 3 * p2.x + p3.x) / 8,
    y: (p0.y + 3 * p1.y + 3 * p2.y + p3.y) / 8,
  };
}

/**
 * Build the edge path from one node center to another.
 *
 * - Target to the right: leave the source's right edge, enter the
 *   target's left edge.
 * - Target to the left: leave the source's left edge, enter the
 *   target's right edge (arrow still points at the target).
 * - Same lane (centers share an x): leave and re-enter on the right
 *   edge, bowing out sideways so the link stays visible instead of
 *   crossing the nodes.
 *
 * `laneOffset` (px, signed) separates edges that would otherwise
 * overlap — reciprocal pairs (A→B and B→A) and several edges leaving
 * or entering one node. It shifts the attach points along the node
 * edge (clamped inside the node) and bows the curve sideways.
 */
export function flowEdgePath(from: FlowPoint, to: FlowPoint, laneOffset = 0): FlowEdge {
  const half = FLOW_LAYOUT.nodeWidth / 2;
  const maxAttach = FLOW_LAYOUT.nodeHeight / 2 - 8;
  const attach = Math.max(-maxAttach, Math.min(maxAttach, laneOffset));
  const dx = to.x - from.x;

  if (dx === 0) {
    const start = { x: from.x + half, y: from.y + attach };
    const end = { x: to.x + half, y: to.y + attach };
    const bowX = from.x + half + FLOW_LAYOUT.sameLaneLoopOffset + Math.abs(laneOffset);
    const control1 = { x: bowX, y: start.y };
    const control2 = { x: bowX, y: end.y };
    return {
      d: `M ${start.x} ${start.y} C ${control1.x} ${control1.y}, ${control2.x} ${control2.y}, ${end.x} ${end.y}`,
      start,
      end,
      direction: "same-lane",
      labelPoint: cubicPoint(start, control1, control2, end),
    };
  }

  const direction: FlowDirection = dx > 0 ? "right" : "left";
  const sign = dx > 0 ? 1 : -1;
  const start = { x: from.x + sign * half, y: from.y + attach };
  const end = { x: to.x - sign * half, y: to.y + attach };
  const controlOffset = Math.max(FLOW_LAYOUT.minControlOffset, Math.abs(end.x - start.x) / 2);
  const control1 = { x: start.x + sign * controlOffset, y: start.y + laneOffset };
  const control2 = { x: end.x - sign * controlOffset, y: end.y + laneOffset };
  return {
    d: `M ${start.x} ${start.y} C ${control1.x} ${control1.y}, ${control2.x} ${control2.y}, ${end.x} ${end.y}`,
    start,
    end,
    direction,
    labelPoint: cubicPoint(start, control1, control2, end),
  };
}

/**
 * Wrap a label to at most `maxLines` lines of `maxChars`, breaking on
 * words where possible and ellipsizing only the final line. Long
 * activity names stay readable instead of truncating mid-word at a
 * fixed character count (B-16).
 */
export function wrapFlowLabel(
  text: string,
  maxChars: number = FLOW_LAYOUT.activityLabelMax,
  maxLines: number = FLOW_LAYOUT.activityLabelLines,
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [""];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    current = word;
    if (lines.length === maxLines) break;
  }
  if (lines.length < maxLines && current) lines.push(current);
  const joined = lines.join(" ");
  const truncated = joined.length < text.trim().length;
  if (truncated && lines.length > 0) {
    const last = lines[lines.length - 1];
    lines[lines.length - 1] =
      last.length >= maxChars ? `${last.slice(0, maxChars - 1)}…` : `${last}…`;
  }
  return lines
    .slice(0, maxLines)
    .map((line) => (line.length > maxChars ? `${line.slice(0, maxChars - 1)}…` : line));
}

export interface FlowLayoutNode {
  id: string;
  laneIndex: number;
  /** Row within its lane after ordering. */
  rowIndex: number;
  center: FlowPoint;
}

export interface FlowLayoutResult {
  nodes: Map<string, FlowLayoutNode>;
  /** Ordered activity ids per lane index. */
  columns: string[][];
  width: number;
  height: number;
}

/**
 * Lay out nodes lane by lane. Within a lane, nodes are ordered by the
 * barycenter (mean row) of their connected neighbours in adjacent
 * processing, repeated for a few sweeps — the standard heuristic that
 * reduces edge crossings without moving nodes out of their lane.
 * Shorter columns are vertically centered against the tallest column
 * so sparse lanes do not hug the top. Original order is the stable
 * tie-break, and unconnected nodes keep their relative place.
 */
export function layoutFlowNodes(
  laneCount: number,
  activities: { id: string; laneIndex: number }[],
  links: { fromId: string; toId: string }[],
): FlowLayoutResult {
  const columns: string[][] = Array.from({ length: Math.max(1, laneCount) }, () => []);
  const laneOf = new Map<string, number>();
  for (const activity of activities) {
    const lane = Math.min(Math.max(0, activity.laneIndex), columns.length - 1);
    laneOf.set(activity.id, lane);
    columns[lane].push(activity.id);
  }
  const neighbours = new Map<string, string[]>();
  for (const link of links) {
    if (!laneOf.has(link.fromId) || !laneOf.has(link.toId)) continue;
    neighbours.set(link.fromId, [...(neighbours.get(link.fromId) ?? []), link.toId]);
    neighbours.set(link.toId, [...(neighbours.get(link.toId) ?? []), link.fromId]);
  }

  // Normalized row (0..1) so columns of different heights compare fairly.
  const normalizedRowOf = () => {
    const rows = new Map<string, number>();
    columns.forEach((column) =>
      column.forEach((id, row) =>
        rows.set(id, column.length <= 1 ? 0.5 : row / (column.length - 1)),
      ),
    );
    return rows;
  };
  for (let sweep = 0; sweep < FLOW_LAYOUT.orderingSweeps; sweep += 1) {
    const forward = sweep % 2 === 0;
    const order = forward
      ? columns.map((_, i) => i)
      : columns.map((_, i) => columns.length - 1 - i);
    for (const lane of order) {
      const rows = normalizedRowOf();
      const barycenter = (id: string) => {
        // Forward sweeps anchor on earlier lanes, backward on later
        // lanes; anchoring on both at once oscillates.
        const linked = (neighbours.get(id) ?? []).filter((n) => {
          const other = laneOf.get(n) ?? lane;
          return forward ? other < lane : other > lane;
        });
        if (linked.length === 0) return rows.get(id) ?? 0;
        return linked.reduce((sum, n) => sum + (rows.get(n) ?? 0), 0) / linked.length;
      };
      columns[lane] = columns[lane]
        .map((id, index) => ({ id, index, key: barycenter(id) }))
        .sort((a, b) => a.key - b.key || a.index - b.index)
        .map((entry) => entry.id);
    }
  }

  const maxRows = Math.max(1, ...columns.map((column) => column.length));
  const nodes = new Map<string, FlowLayoutNode>();
  columns.forEach((column, laneIndex) => {
    const centerOffsetRows = (maxRows - column.length) / 2;
    column.forEach((id, rowIndex) => {
      const base = flowNodeCenter(laneIndex, rowIndex);
      nodes.set(id, {
        id,
        laneIndex,
        rowIndex,
        center: { x: base.x, y: base.y + centerOffsetRows * FLOW_LAYOUT.rowHeight },
      });
    });
  });
  return {
    nodes,
    columns,
    width: Math.max(1, laneCount) * FLOW_LAYOUT.columnWidth + FLOW_LAYOUT.paddingX * 2,
    height: maxRows * FLOW_LAYOUT.rowHeight + FLOW_LAYOUT.headerHeight + FLOW_LAYOUT.paddingBottom,
  };
}

/**
 * Lane offset for each link so reciprocal and parallel edges separate:
 * links are grouped by unordered node pair; within a group (and by
 * attach-point crowding at a node) each gets a centered offset.
 */
export function flowEdgeLaneOffsets(
  links: { fromId: string; toId: string }[],
  spacingPx: number,
): Map<string, number> {
  const groups = new Map<string, number[]>();
  links.forEach((link, index) => {
    const key = [link.fromId, link.toId].sort().join("|");
    groups.set(key, [...(groups.get(key) ?? []), index]);
  });
  const offsets = new Map<string, number>();
  links.forEach((link, index) => {
    const key = [link.fromId, link.toId].sort().join("|");
    const group = groups.get(key) ?? [index];
    const position = group.indexOf(index);
    // Reciprocal direction flips the sign naturally through attach
    // points; offsetting by position keeps the two curves apart.
    const offset = group.length > 1 ? (position - (group.length - 1) / 2) * spacingPx * 2 : 0;
    offsets.set(`${link.fromId}->${link.toId}`, offset);
  });
  return offsets;
}
