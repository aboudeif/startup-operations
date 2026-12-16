/**
 * Pure viewport math for the operations flow map (M10-A).
 *
 * Kept free of DOM/React so zoom, pan, fit, reset, and the wheel
 * policy are unit-testable. All numbers come from FLOW_MAP in
 * app-config (§6); this module only combines them.
 *
 * Policies:
 * - Plain wheel scrolls the page. Only Ctrl/Cmd + wheel zooms, which
 *   is also how browsers report a trackpad pinch gesture.
 * - Reset View is the default view: natural size (100%), anchored at
 *   the start of the graph (centered when the graph already fits).
 * - Fit to Screen shows the whole graph, centered, scaling below the
 *   manual zoom floor when a narrow screen needs it.
 * - Panning/zooming can never lose the graph entirely: at least
 *   `minVisiblePx` of it stays inside the map.
 */

import { FLOW_MAP } from "../../config/app-config";

export interface FlowViewport {
  scale: number;
  x: number;
  y: number;
}

export interface FlowSize {
  width: number;
  height: number;
}

/** How the current viewport was arrived at (drives resize behaviour). */
export type FlowViewMode = "fit" | "reset" | "custom";

/** True only for Ctrl/Cmd + wheel; plain wheel must scroll the page. */
export function shouldZoomOnWheel(event: { ctrlKey: boolean; metaKey: boolean }): boolean {
  return event.ctrlKey || event.metaKey;
}

/**
 * Zoom factor for one Ctrl/Cmd + wheel event. Exponential in deltaY
 * so mouse notches and trackpad pinches both feel gradual, clamped
 * to a single button zoom step per event.
 */
export function wheelZoomFactor(deltaY: number): number {
  if (deltaY === 0) return 1;
  const factor = Math.exp(-deltaY * FLOW_MAP.wheelZoomSensitivity);
  return Math.min(FLOW_MAP.zoomStepFactor, Math.max(1 / FLOW_MAP.zoomStepFactor, factor));
}

/**
 * Clamp a manual zoom scale. The floor is `minScale`, except that a
 * viewport already below it (a fit on a narrow screen) never snaps
 * back up: zooming in from there is gradual, zooming out is a no-op
 * because the whole graph is already visible.
 */
export function clampFlowScale(
  scale: number,
  currentScale: number = FLOW_MAP.defaultScale,
): number {
  const floor = Math.min(FLOW_MAP.minScale, currentScale);
  return Math.min(FLOW_MAP.maxScale, Math.max(floor, scale));
}

/** Whole graph visible inside the container, centered. */
export function fitFlowViewport(container: FlowSize, graph: FlowSize): FlowViewport {
  const availableWidth = Math.max(1, container.width - FLOW_MAP.fitPaddingPx * 2);
  const availableHeight = Math.max(1, container.height - FLOW_MAP.fitPaddingPx * 2);
  // No minScale floor here: fit must show the whole graph even when
  // that means zooming out further than manual zoom allows.
  const scale = Math.min(
    availableWidth / Math.max(1, graph.width),
    availableHeight / Math.max(1, graph.height),
    FLOW_MAP.maxScale,
  );
  return {
    scale,
    x: (container.width - graph.width * scale) / 2,
    y: (container.height - graph.height * scale) / 2,
  };
}

/**
 * Default view: natural size, anchored at the graph's start with
 * fit padding, or centered on an axis where the graph already fits.
 */
export function resetFlowViewport(container: FlowSize, graph: FlowSize): FlowViewport {
  const scale = FLOW_MAP.defaultScale;
  const anchor = (containerSize: number, graphSize: number) =>
    graphSize * scale + FLOW_MAP.fitPaddingPx * 2 <= containerSize
      ? (containerSize - graphSize * scale) / 2
      : FLOW_MAP.fitPaddingPx;
  return {
    scale,
    x: anchor(container.width, graph.width),
    y: anchor(container.height, graph.height),
  };
}

/** Zoom by `factor`, keeping the graph point under `point` fixed. */
export function zoomFlowViewport(
  current: FlowViewport,
  factor: number,
  point: { x: number; y: number },
): FlowViewport {
  const scale = clampFlowScale(current.scale * factor, current.scale);
  const worldX = (point.x - current.x) / current.scale;
  const worldY = (point.y - current.y) / current.scale;
  return { scale, x: point.x - worldX * scale, y: point.y - worldY * scale };
}

/** Keep at least `minVisiblePx` of the graph inside the container. */
export function clampFlowViewport(
  viewport: FlowViewport,
  container: FlowSize,
  graph: FlowSize,
): FlowViewport {
  if (container.width <= 0 || container.height <= 0) return viewport;
  const clampAxis = (offset: number, containerSize: number, graphSize: number) =>
    Math.min(
      containerSize - FLOW_MAP.minVisiblePx,
      Math.max(FLOW_MAP.minVisiblePx - graphSize * viewport.scale, offset),
    );
  return {
    ...viewport,
    x: clampAxis(viewport.x, container.width, graph.width),
    y: clampAxis(viewport.y, container.height, graph.height),
  };
}

/** Pan by a delta, bounded so the graph cannot be lost off-screen. */
export function panFlowViewport(
  current: FlowViewport,
  delta: { x: number; y: number },
  container: FlowSize,
  graph: FlowSize,
): FlowViewport {
  return clampFlowViewport(
    { ...current, x: current.x + delta.x, y: current.y + delta.y },
    container,
    graph,
  );
}

/**
 * A click clears the selection only when it lands on empty map
 * space: not on a node, not inside the details panel, and not at
 * the end of a pan drag.
 */
export function shouldClearFlowSelection(click: {
  dragMoved: boolean;
  insideNode: boolean;
  insideDetails: boolean;
}): boolean {
  return !click.dragMoved && !click.insideNode && !click.insideDetails;
}
