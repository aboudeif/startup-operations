/**
 * Pure geometry for the operations flow map.
 *
 * Nodes are laid out in lane columns; a "Connects To" link can point
 * right (downstream lane), left (back to an earlier lane), or within
 * the same lane. The edge must leave the source on the side facing the
 * target and arrive at the target on the side facing the source, with
 * the arrowhead at the target — otherwise leftward links render
 * backwards through both nodes.
 */

export const FLOW_LAYOUT = {
  columnWidth: 220,
  rowHeight: 82,
  headerHeight: 52,
  /** Horizontal padding on each side of the lane grid. */
  paddingX: 20,
  /** Extra height below the last row. */
  paddingBottom: 20,
  /** Lane title baseline. */
  titleY: 20,
  /** Node center offset from its column's left edge (after paddingX). */
  nodeCenterOffsetX: 90,
  nodeWidth: 150,
  nodeHeight: 48,
  nodeRadius: 8,
  /** Minimum horizontal run of the bezier control points. */
  minControlOffset: 40,
  /** How far a same-lane link bows out to the right of the nodes. */
  sameLaneLoopOffset: 56,
  /** Label truncation limits inside a node. */
  activityLabelMax: 20,
  ownerLabelMax: 18,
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
}

/** Center of the node at (columnIndex, rowIndex) in the lane grid. */
export function flowNodeCenter(columnIndex: number, rowIndex: number): FlowPoint {
  return {
    x: FLOW_LAYOUT.paddingX + columnIndex * FLOW_LAYOUT.columnWidth + FLOW_LAYOUT.nodeCenterOffsetX,
    y: FLOW_LAYOUT.headerHeight + rowIndex * FLOW_LAYOUT.rowHeight,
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
 */
export function flowEdgePath(from: FlowPoint, to: FlowPoint): FlowEdge {
  const half = FLOW_LAYOUT.nodeWidth / 2;
  const dx = to.x - from.x;

  if (dx === 0) {
    const start = { x: from.x + half, y: from.y };
    const end = { x: to.x + half, y: to.y };
    const bowX = from.x + half + FLOW_LAYOUT.sameLaneLoopOffset;
    return {
      d: `M ${start.x} ${start.y} C ${bowX} ${from.y}, ${bowX} ${to.y}, ${end.x} ${end.y}`,
      start,
      end,
      direction: "same-lane",
    };
  }

  const direction: FlowDirection = dx > 0 ? "right" : "left";
  const sign = dx > 0 ? 1 : -1;
  const start = { x: from.x + sign * half, y: from.y };
  const end = { x: to.x - sign * half, y: to.y };
  const controlOffset = Math.max(FLOW_LAYOUT.minControlOffset, Math.abs(end.x - start.x) / 2);
  const control1 = { x: start.x + sign * controlOffset, y: from.y };
  const control2 = { x: end.x - sign * controlOffset, y: to.y };
  return {
    d: `M ${start.x} ${start.y} C ${control1.x} ${control1.y}, ${control2.x} ${control2.y}, ${end.x} ${end.y}`,
    start,
    end,
    direction,
  };
}
