import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Maximize, Minus, Plus, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FLOW_MAP } from "../../../config/app-config";
import { STRINGS } from "../../../config/i18n-en";
import { RESPONSIBILITY_META, warningStyles } from "../constants";
import { analyzeFlow, type FlowLink } from "../flow-analysis";
import {
  FLOW_LAYOUT,
  flowEdgeLaneOffsets,
  flowEdgePath,
  layoutFlowNodes,
  wrapFlowLabel,
} from "../flow-geometry";
import {
  clampFlowViewport,
  fitFlowViewport,
  panFlowViewport,
  resetFlowViewport,
  shouldClearFlowSelection,
  shouldZoomOnWheel,
  wheelZoomFactor,
  zoomFlowViewport,
  type FlowViewMode,
  type FlowViewport,
} from "../flow-viewport";
import { formatMoney, getPrimaryRoleAssignment, getRoleName } from "../helpers";
import type { Activity, AppState } from "../types";

function edgeClass(link: FlowLink, activeId: string | null): string {
  if (activeId && link.toId === activeId) return "text-[--success]";
  if (activeId && link.fromId === activeId) return "text-primary";
  if (link.kind === "back-link") return "text-amber-700 dark:text-amber-400";
  if (link.kind === "same-lane") return "text-violet-600 dark:text-violet-400";
  return "text-primary";
}

function edgeDash(link: FlowLink): string | undefined {
  if (link.kind === "back-link") return "6 4";
  if (link.kind === "same-lane") return "2 4";
  return undefined;
}

function markerFor(link: FlowLink, activeId: string | null): string {
  if (activeId && link.toId === activeId) return "url(#flow-arr-in)";
  if (link.kind === "back-link" && !(activeId && link.fromId === activeId))
    return "url(#flow-arr-back)";
  return "url(#flow-arr)";
}

export function FlowMap({
  state,
  onOpenActivity,
}: {
  state: AppState;
  onOpenActivity?: (activity: Activity) => void;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewport, setViewport] = useState<FlowViewport>({
    scale: FLOW_MAP.defaultScale,
    x: FLOW_MAP.fitPaddingPx,
    y: FLOW_MAP.fitPaddingPx,
  });
  // How the viewport was arrived at: resize re-fits only a fit view,
  // and a graph-size change never overrides a manual zoom/pan.
  const [viewMode, setViewMode] = useState<FlowViewMode>("fit");
  const viewModeRef = useRef<FlowViewMode>("fit");
  const containerRef = useRef<HTMLDivElement>(null);
  const descIdPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const hintId = `${descIdPrefix}-flow-hint`;
  const nodeRefs = useRef(new Map<string, SVGGElement>());
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const dragMoved = useRef(false);
  const pinchDistance = useRef<number | null>(null);

  const analysis = useMemo(() => analyzeFlow(state), [state]);
  const laneIndex = useMemo(
    () => new Map(state.types.map((type, index) => [type.id, index])),
    [state.types],
  );
  const layout = useMemo(
    () =>
      layoutFlowNodes(
        state.types.length,
        state.activities.map((activity) => ({
          id: activity.id,
          laneIndex: laneIndex.get(activity.typeId) ?? 0,
        })),
        analysis.links,
      ),
    [state.types.length, state.activities, laneIndex, analysis.links],
  );
  const laneOffsets = useMemo(
    () => flowEdgeLaneOffsets(analysis.links, FLOW_MAP.edgeLaneSpacingPx),
    [analysis.links],
  );
  const activityById = useMemo(
    () => new Map(state.activities.map((activity) => [activity.id, activity])),
    [state.activities],
  );

  const containerSize = () => {
    const container = containerRef.current;
    return container
      ? { width: container.clientWidth, height: container.clientHeight }
      : { width: 0, height: 0 };
  };
  const graphSize = { width: layout.width, height: layout.height };

  const applyViewMode = (mode: FlowViewMode) => {
    viewModeRef.current = mode;
    setViewMode(mode);
  };

  /** Fit to Screen: the whole graph visible, centered. */
  const fit = () => {
    if (!containerRef.current) return;
    applyViewMode("fit");
    setViewport(fitFlowViewport(containerSize(), graphSize));
  };

  /** Reset View: back to the default view (100%, graph start). */
  const resetView = () => {
    if (!containerRef.current) return;
    applyViewMode("reset");
    setViewport(resetFlowViewport(containerSize(), graphSize));
  };

  // Fit on first render and whenever the graph size changes while the
  // user is still in fit view; a manual zoom/pan is never overridden
  // by a data edit that happens to change the layout size.
  const fitKey = `${layout.width}x${layout.height}`;
  const fittedFor = useRef<string | null>(null);
  useEffect(() => {
    if (fittedFor.current !== fitKey) {
      const firstFit = fittedFor.current === null;
      fittedFor.current = fitKey;
      if (firstFit || viewModeRef.current === "fit") fit();
      else setViewport((current) => clampFlowViewport(current, containerSize(), graphSize));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);

  // A deleted activity must not leave a stale selection dimming the
  // whole map.
  useEffect(() => {
    if (selectedId && !activityById.has(selectedId)) setSelectedId(null);
    if (hoveredId && !activityById.has(hoveredId)) setHoveredId(null);
  }, [activityById, selectedId, hoveredId]);

  // Responsive: a fit view re-fits on container resize (rotation,
  // window resize); other views only re-clamp so the graph stays
  // reachable.
  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      if (viewModeRef.current === "fit") {
        setViewport(fitFlowViewport(containerSize(), graphSize));
      } else {
        setViewport((current) => clampFlowViewport(current, containerSize(), graphSize));
      }
    });
    observer.observe(container);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, state.activities.length === 0]);

  const zoomAt = (factor: number, center?: { x: number; y: number }) => {
    const size = containerSize();
    const point = center ?? {
      x: (size.width || layout.width) / 2,
      y: (size.height || layout.height) / 2,
    };
    applyViewMode("custom");
    setViewport((current) =>
      clampFlowViewport(zoomFlowViewport(current, factor, point), size, graphSize),
    );
  };

  const panBy = (delta: { x: number; y: number }) => {
    applyViewMode("custom");
    setViewport((current) => panFlowViewport(current, delta, containerSize(), graphSize));
  };

  // Wheel policy (M10-A): plain wheel scrolls the page — the handler
  // does not even preventDefault — and only Ctrl/Cmd + wheel zooms
  // (trackpad pinch arrives as Ctrl + wheel). A native non-passive
  // listener is required to stop the browser zooming the whole page
  // on Ctrl + wheel; React's onWheel cannot guarantee that.
  const zoomAtRef = useRef(zoomAt);
  zoomAtRef.current = zoomAt;
  const hasActivities = state.activities.length > 0;
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !hasActivities) return;
    const onWheel = (event: WheelEvent) => {
      if (!shouldZoomOnWheel(event)) return;
      event.preventDefault();
      const rect = container.getBoundingClientRect();
      zoomAtRef.current(wheelZoomFactor(event.deltaY), {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      });
    };
    container.addEventListener("wheel", onWheel, { passive: false });
    return () => container.removeEventListener("wheel", onWheel);
  }, [hasActivities]);

  const clearSelection = () => {
    setSelectedId(null);
    setHoveredId(null);
  };

  const selectAndFocus = (id: string) => {
    setSelectedId(id);
    nodeRefs.current.get(id)?.focus();
  };

  const onNodeKeyDown = (event: React.KeyboardEvent, activity: Activity) => {
    const incoming = analysis.incoming[activity.id] ?? [];
    const outgoing = analysis.outgoing[activity.id] ?? [];
    const column = layout.columns[laneIndex.get(activity.typeId) ?? 0] ?? [];
    const row = column.indexOf(activity.id);
    let target: string | undefined;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setSelectedId(activity.id);
      return;
    }
    if (event.key === "ArrowRight") target = outgoing[0];
    else if (event.key === "ArrowLeft") target = incoming[0];
    else if (event.key === "ArrowDown") target = column[row + 1];
    else if (event.key === "ArrowUp") target = column[row - 1];
    else return;
    event.preventDefault();
    if (target) selectAndFocus(target);
  };

  const onContainerKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") {
      clearSelection();
    } else if (event.key === "+" || event.key === "=") zoomAt(FLOW_MAP.zoomStepFactor);
    else if (event.key === "-") zoomAt(1 / FLOW_MAP.zoomStepFactor);
    else if (event.key === "0") fit();
    else if (event.key === "1") resetView();
    else if (event.target === event.currentTarget) {
      // Arrow keys pan only when the map itself has focus; on a node
      // they move between related activities (onNodeKeyDown).
      const step = FLOW_MAP.keyboardPanStepPx;
      if (event.key === "ArrowRight") panBy({ x: -step, y: 0 });
      else if (event.key === "ArrowLeft") panBy({ x: step, y: 0 });
      else if (event.key === "ArrowDown") panBy({ x: 0, y: -step });
      else if (event.key === "ArrowUp") panBy({ x: 0, y: step });
      else return;
    } else return;
    event.preventDefault();
  };

  // Clicking empty map space clears the selection so every node
  // returns to normal; clicks on nodes or inside the details panel,
  // and the click at the end of a pan drag, do not.
  const onContainerClick = (event: React.MouseEvent) => {
    const target = event.target as Element;
    if (
      shouldClearFlowSelection({
        dragMoved: dragMoved.current,
        insideNode: target.closest(".flow-node") !== null,
        insideDetails: target.closest("[data-flow-details]") !== null,
      })
    ) {
      clearSelection();
    }
  };

  const pointerPoint = (event: React.PointerEvent) => {
    const rect = containerRef.current?.getBoundingClientRect();
    return { x: event.clientX - (rect?.left ?? 0), y: event.clientY - (rect?.top ?? 0) };
  };

  const onPointerDown = (event: React.PointerEvent) => {
    pointers.current.set(event.pointerId, pointerPoint(event));
    dragMoved.current = false;
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinchDistance.current = Math.hypot(a.x - b.x, a.y - b.y);
    }
  };

  const onPointerMove = (event: React.PointerEvent) => {
    const previous = pointers.current.get(event.pointerId);
    if (!previous) return;
    const point = pointerPoint(event);
    pointers.current.set(event.pointerId, point);
    if (pointers.current.size === 2 && pinchDistance.current) {
      const [a, b] = [...pointers.current.values()];
      const distance = Math.hypot(a.x - b.x, a.y - b.y);
      if (distance > 0) {
        dragMoved.current = true;
        zoomAt(distance / pinchDistance.current, {
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
        });
        pinchDistance.current = distance;
      }
      return;
    }
    const dx = point.x - previous.x;
    const dy = point.y - previous.y;
    if (Math.abs(dx) + Math.abs(dy) > FLOW_MAP.dragThresholdPx) dragMoved.current = true;
    if (dragMoved.current) {
      // Capture only once this is a drag, so a plain click still
      // lands on the node under the pointer.
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Pointer already released; panning just ends.
      }
      panBy({ x: dx, y: dy });
    }
  };

  const endPointer = (event: React.PointerEvent) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinchDistance.current = null;
  };

  if (state.activities.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-muted/20 p-4 text-center sm:p-6">
        <p className="text-sm font-medium">{STRINGS.flow.emptyTitle}</p>
        <p className="mt-1 text-xs text-muted-foreground">{STRINGS.flow.emptyDescription}</p>
      </div>
    );
  }

  // Ignore ids that no longer exist (deleted activity) so nothing
  // stays dimmed; the effect above clears the stale state itself.
  const effectiveSelectedId = selectedId && activityById.has(selectedId) ? selectedId : null;
  const effectiveHoveredId = hoveredId && activityById.has(hoveredId) ? hoveredId : null;
  const activeId = effectiveSelectedId ?? effectiveHoveredId;
  const neighbours = new Set<string>(
    activeId
      ? [activeId, ...(analysis.incoming[activeId] ?? []), ...(analysis.outgoing[activeId] ?? [])]
      : [],
  );
  const selected = effectiveSelectedId ? (activityById.get(effectiveSelectedId) ?? null) : null;
  const nameOf = (id: string) => activityById.get(id)?.name ?? id;

  const activityChips = (ids: string[], empty: string) =>
    ids.length === 0 ? (
      <p className="text-xs text-muted-foreground">{empty}</p>
    ) : (
      <div className="flex flex-wrap gap-1.5">
        {ids.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => selectAndFocus(id)}
            className="min-h-11 rounded-full border border-border px-3 py-1 text-[11px] hover:bg-muted"
          >
            {nameOf(id)}
          </button>
        ))}
      </div>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="min-h-11 min-w-11"
          aria-label={STRINGS.flow.zoomOut}
          onClick={() => zoomAt(1 / FLOW_MAP.zoomStepFactor)}
        >
          <Minus className="h-3.5 w-3.5" />
        </Button>
        <span className="min-w-12 text-center text-xs text-muted-foreground">
          {STRINGS.flow.zoomLevel(Math.round(viewport.scale * 100))}
        </span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="min-h-11 min-w-11"
          aria-label={STRINGS.flow.zoomIn}
          onClick={() => zoomAt(FLOW_MAP.zoomStepFactor)}
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
        {/* Fit and Reset are different views, both labelled: Fit shows
            the whole graph; Reset returns to the 100% default view. */}
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="min-h-11"
          title={STRINGS.flow.fitHint}
          aria-pressed={viewMode === "fit"}
          onClick={fit}
        >
          <Maximize className="mr-1 h-3.5 w-3.5" />
          {STRINGS.flow.fit}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="min-h-11"
          title={STRINGS.flow.resetHint}
          aria-pressed={viewMode === "reset"}
          onClick={resetView}
        >
          <RotateCcw className="mr-1 h-3.5 w-3.5" />
          {STRINGS.flow.resetView}
        </Button>
        <span className="text-[11px] font-medium text-muted-foreground">
          {STRINGS.flow.wheelHint}
        </span>
      </div>
      <p id={hintId} className="text-[11px] text-muted-foreground">
        {STRINGS.flow.panHint}
      </p>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <span>— {STRINGS.flow.legendDownstream}</span>
        <span className="text-amber-700 dark:text-amber-400">
          - - {STRINGS.flow.legendBackLink}
        </span>
        <span className="text-violet-600 dark:text-violet-400">
          · · {STRINGS.flow.legendSameLane}
        </span>
        <span>▭ {STRINGS.flow.legendIndependent}</span>
      </div>

      {analysis.links.length === 0 && (
        <p className="rounded-lg border border-dashed border-border bg-muted/20 p-3 text-xs text-muted-foreground">
          {STRINGS.flow.noLinks}
        </p>
      )}

      <div
        ref={containerRef}
        role="region"
        aria-label={STRINGS.flow.title}
        aria-describedby={hintId}
        data-flow-map
        tabIndex={0}
        onKeyDown={onContainerKeyDown}
        onClick={onContainerClick}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        className="relative cursor-grab touch-none overflow-hidden rounded-xl border border-border bg-muted/10 active:cursor-grabbing"
        style={{
          height: `min(${FLOW_MAP.viewportHeightPx}px, ${FLOW_MAP.viewportMaxHeightVh}dvh)`,
        }}
      >
        <svg
          width="100%"
          height="100%"
          className="font-sans"
          role="group"
          aria-label={STRINGS.flow.title}
        >
          <defs>
            {[
              ["flow-arr", "#4f46e5"],
              ["flow-arr-in", "#059669"],
              ["flow-arr-back", "#d97706"],
            ].map(([id, fill]) => (
              <marker
                key={id}
                id={id}
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill={fill} />
              </marker>
            ))}
          </defs>
          <g
            data-flow-viewport
            data-scale={viewport.scale}
            data-x={viewport.x}
            data-y={viewport.y}
            data-graph-width={layout.width}
            data-graph-height={layout.height}
            transform={`translate(${viewport.x}, ${viewport.y}) scale(${viewport.scale})`}
          >
            {state.types.map((type, colIndex) => (
              <text
                key={type.id}
                x={
                  FLOW_LAYOUT.paddingX +
                  colIndex * FLOW_LAYOUT.columnWidth +
                  FLOW_LAYOUT.nodeCenterOffsetX
                }
                y={FLOW_LAYOUT.titleY}
                fontSize={12}
                textAnchor="middle"
                className="fill-foreground"
                fontWeight={600}
              >
                {type.name}
              </text>
            ))}

            {analysis.links.map((link) => {
              const from = layout.nodes.get(link.fromId)?.center;
              const to = layout.nodes.get(link.toId)?.center;
              if (!from || !to) return null;
              const edge = flowEdgePath(
                from,
                to,
                laneOffsets.get(`${link.fromId}->${link.toId}`) ?? 0,
              );
              const incident =
                activeId !== null && (link.fromId === activeId || link.toId === activeId);
              return (
                <g
                  key={`${link.fromId}->${link.toId}`}
                  opacity={activeId && !incident ? FLOW_MAP.dimmedEdgeOpacity : 1}
                >
                  <path
                    data-flow-direction={edge.direction}
                    data-flow-kind={link.kind}
                    d={edge.d}
                    stroke="currentColor"
                    className={edgeClass(link, activeId)}
                    strokeWidth={incident ? 2.5 : 1.5}
                    strokeDasharray={edgeDash(link)}
                    fill="none"
                    markerEnd={markerFor(link, activeId)}
                  >
                    <title>
                      {nameOf(link.fromId)} → {nameOf(link.toId)}:{" "}
                      {STRINGS.flow.relationship[link.kind]}
                    </title>
                  </path>
                  {incident && (
                    <text
                      x={edge.labelPoint.x}
                      y={edge.labelPoint.y - 4}
                      fontSize={9}
                      textAnchor="middle"
                      className="fill-muted-foreground"
                      style={{ paintOrder: "stroke", stroke: "var(--background)", strokeWidth: 3 }}
                    >
                      {STRINGS.flow.relationship[link.kind]}
                    </text>
                  )}
                </g>
              );
            })}

            {state.activities.map((activity) => {
              const node = layout.nodes.get(activity.id);
              if (!node) return null;
              const type = state.types.find((item) => item.id === activity.typeId);
              const primaryRole = getPrimaryRoleAssignment(activity);
              const ownerName = primaryRole
                ? getRoleName(state.roles, primaryRole.roleId)
                : STRINGS.fiveS.unassigned;
              const ownerLabel =
                ownerName.length > FLOW_LAYOUT.ownerLabelMax
                  ? `${ownerName.slice(0, FLOW_LAYOUT.ownerLabelMax - 1)}…`
                  : ownerName;
              const warningColor =
                activity.warning === "green"
                  ? "#059669"
                  : activity.warning === "yellow"
                    ? "#d97706"
                    : "#dc2626";
              const labelLines = wrapFlowLabel(activity.name);
              const roleLetter = primaryRole
                ? RESPONSIBILITY_META[primaryRole.responsibility].short
                : "?";
              const incomingCount = analysis.incoming[activity.id]?.length ?? 0;
              const outgoingCount = analysis.outgoing[activity.id]?.length ?? 0;
              const independent = incomingCount === 0 && outgoingCount === 0;
              const dimmed = activeId !== null && !neighbours.has(activity.id);

              return (
                <g
                  key={activity.id}
                  ref={(element) => {
                    if (element) nodeRefs.current.set(activity.id, element);
                    else nodeRefs.current.delete(activity.id);
                  }}
                  transform={`translate(${node.center.x - FLOW_LAYOUT.nodeWidth / 2}, ${node.center.y - FLOW_LAYOUT.nodeHeight / 2})`}
                  className="flow-node cursor-pointer"
                  opacity={dimmed ? FLOW_MAP.dimmedNodeOpacity : 1}
                  tabIndex={0}
                  role="button"
                  aria-pressed={effectiveSelectedId === activity.id}
                  // Accessible name = visible node text (label-in-name);
                  // lane/counts/instructions go in the description.
                  aria-describedby={`${descIdPrefix}-${activity.id}`}
                  onMouseEnter={() => setHoveredId(activity.id)}
                  onMouseLeave={() =>
                    setHoveredId((current) => (current === activity.id ? null : current))
                  }
                  onFocus={() => setHoveredId(activity.id)}
                  onBlur={() =>
                    setHoveredId((current) => (current === activity.id ? null : current))
                  }
                  onClick={() => {
                    if (!dragMoved.current) setSelectedId(activity.id);
                  }}
                  onDoubleClick={() => onOpenActivity?.(activity)}
                  onKeyDown={(event) => onNodeKeyDown(event, activity)}
                >
                  <title>{activity.name}</title>
                  <desc id={`${descIdPrefix}-${activity.id}`}>
                    {STRINGS.flow.nodeLabel(
                      type?.name ?? STRINGS.flow.unassignedLane,
                      incomingCount,
                      outgoingCount,
                    )}
                  </desc>
                  <rect
                    width={FLOW_LAYOUT.nodeWidth}
                    height={FLOW_LAYOUT.nodeHeight}
                    rx={FLOW_LAYOUT.nodeRadius}
                    className="flow-node-rect fill-card stroke-border transition-all"
                    strokeWidth={effectiveSelectedId === activity.id ? 2.5 : 1}
                    strokeDasharray={independent ? "5 4" : undefined}
                    style={
                      effectiveSelectedId === activity.id
                        ? { stroke: "var(--primary)" }
                        : { filter: "drop-shadow(0 1px 2px rgb(0 0 0 / 0.05))" }
                    }
                  />
                  <rect
                    width={3}
                    height={FLOW_LAYOUT.nodeHeight}
                    rx={1.5}
                    fill={type?.color || "#4f46e5"}
                  />
                  <circle cx={16} cy={16} r={4} fill={warningColor} />
                  <text
                    x={26}
                    y={labelLines.length > 1 ? 18 : 24}
                    fontSize={11}
                    className="fill-foreground"
                    fontWeight={500}
                  >
                    {labelLines.map((line, index) => (
                      <tspan key={index} x={26} dy={index === 0 ? 0 : 13}>
                        {line}
                      </tspan>
                    ))}
                  </text>
                  <text x={26} y={52} fontSize={9} className="fill-muted-foreground">
                    {roleLetter} {ownerLabel}
                  </text>
                  <text
                    x={FLOW_LAYOUT.nodeWidth - 8}
                    y={52}
                    fontSize={9}
                    textAnchor="end"
                    className="fill-muted-foreground"
                  >
                    {independent
                      ? STRINGS.flow.independentBadge
                      : STRINGS.flow.branchBadge(outgoingCount, incomingCount)}
                  </text>
                </g>
              );
            })}
          </g>
        </svg>

        {/* Selected-node details live inside the map (M10-A), linked
            to the highlighted node; on small screens the panel docks
            to the bottom of the map instead of covering its width. */}
        {selected ? (
          <section
            data-flow-details
            aria-label={STRINGS.flow.detailsTitle}
            aria-live="polite"
            onPointerDown={(event) => event.stopPropagation()}
            className="absolute bottom-3 left-3 cursor-default overflow-y-auto rounded-xl border border-border bg-card/95 p-4 shadow-lg backdrop-blur sm:bottom-auto sm:left-auto sm:right-3 sm:top-3"
            style={{
              width: `min(${FLOW_MAP.detailPanelMaxWidthPx}px, calc(100% - ${FLOW_MAP.detailPanelInsetPx * 2}px))`,
              maxHeight: `calc(100% - ${FLOW_MAP.detailPanelInsetPx * 2}px)`,
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-sm font-semibold">{STRINGS.flow.detailsTitle}</h3>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="-mr-2 -mt-2 min-h-11 min-w-11"
                aria-label={STRINGS.flow.closeDetails}
                onClick={clearSelection}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="mt-2 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{selected.name}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {STRINGS.flow.lane}:{" "}
                    {state.types.find((type) => type.id === selected.typeId)?.name ??
                      STRINGS.flow.unassignedLane}{" "}
                    · {warningStyles[selected.warning].label}
                  </p>
                </div>
                {onOpenActivity && (
                  <Button
                    type="button"
                    size="sm"
                    className="min-h-11"
                    onClick={() => onOpenActivity(selected)}
                  >
                    {STRINGS.flow.openActivity}
                  </Button>
                )}
              </div>
              {selected.description && (
                <p className="text-xs text-muted-foreground">{selected.description}</p>
              )}
              <div className="grid grid-cols-3 gap-2 text-[11px]">
                <div className="rounded-xl bg-muted/60 px-2 py-2">
                  <p className="text-muted-foreground">{STRINGS.flow.time}</p>
                  <p className="mt-1 font-medium">{selected.metrics.time}h</p>
                </div>
                <div className="rounded-xl bg-muted/60 px-2 py-2">
                  <p className="text-muted-foreground">{STRINGS.flow.cost}</p>
                  <p className="mt-1 font-medium">
                    {formatMoney(selected.metrics.cost, state.settings.currency)}
                  </p>
                </div>
                <div className="rounded-xl bg-muted/60 px-2 py-2">
                  <p className="text-muted-foreground">{STRINGS.flow.efficiency}</p>
                  <p className="mt-1 font-medium">{selected.metrics.efficiency}%</p>
                </div>
              </div>
              <p className="text-[11px]">
                <span className="text-muted-foreground">{STRINGS.flow.owner}:</span>{" "}
                {getPrimaryRoleAssignment(selected)
                  ? getRoleName(state.roles, getPrimaryRoleAssignment(selected)?.roleId)
                  : STRINGS.fiveS.unassigned}{" "}
                · <span className="text-muted-foreground">{STRINGS.flow.roles}:</span>{" "}
                {selected.roles.length} ·{" "}
                <span className="text-muted-foreground">{STRINGS.flow.subtasks}:</span>{" "}
                {selected.subtasks.length}
              </p>
              <div className="space-y-1">
                <p className="text-xs font-medium">{STRINGS.flow.incoming}</p>
                {activityChips(analysis.incoming[selected.id] ?? [], STRINGS.flow.noIncoming)}
              </div>
              <div className="space-y-1">
                <p className="text-xs font-medium">{STRINGS.flow.outgoing}</p>
                {activityChips(analysis.outgoing[selected.id] ?? [], STRINGS.flow.noOutgoing)}
              </div>
            </div>
          </section>
        ) : (
          <p className="pointer-events-none absolute bottom-3 left-3 max-w-[calc(100%-1.5rem)] rounded-full border border-border bg-background/85 px-3 py-1.5 text-[11px] text-muted-foreground">
            {STRINGS.flow.selectHint}
          </p>
        )}
      </div>

      <section
        aria-label={STRINGS.flow.analysisTitle}
        className="rounded-xl border border-border p-4"
      >
        <h3 className="text-sm font-semibold">{STRINGS.flow.analysisTitle}</h3>
        <p className="mt-1 text-[11px] text-muted-foreground">{STRINGS.flow.analysisDescription}</p>
        <div className="mt-3 space-y-3 text-xs">
          <div className="space-y-1">
            <p className="font-medium">{STRINGS.flow.criticalTitle}</p>
            <p className="text-[11px] text-muted-foreground">{STRINGS.flow.criticalDescription}</p>
            {analysis.criticalPath ? (
              <>
                <p>{analysis.criticalPath.activityIds.map(nameOf).join(" → ")}</p>
                <p className="text-muted-foreground">
                  {STRINGS.flow.criticalSummary(
                    analysis.criticalPath.activityIds.length,
                    analysis.criticalPath.totalTimeHours,
                  )}
                </p>
              </>
            ) : (
              <p className="text-muted-foreground">{STRINGS.flow.criticalEmpty}</p>
            )}
          </div>
          <div className="space-y-1">
            <p className="font-medium">{STRINGS.flow.cyclesTitle}</p>
            {analysis.cycles.length === 0 ? (
              <p className="text-muted-foreground">{STRINGS.flow.cyclesEmpty}</p>
            ) : (
              analysis.cycles.map((cycle, index) => (
                <p key={index}>
                  {STRINGS.flow.cycleRow([...cycle, cycle[0]].map(nameOf).join(" → "))}
                </p>
              ))
            )}
          </div>
          <div className="space-y-1">
            <p className="font-medium">{STRINGS.flow.complexTitle}</p>
            <p className="text-[11px] text-muted-foreground">{STRINGS.flow.complexDescription}</p>
            {analysis.complexHandoffs.length === 0 ? (
              <p className="text-muted-foreground">{STRINGS.flow.complexEmpty}</p>
            ) : (
              analysis.complexHandoffs.map((link) => (
                <p key={`${link.fromId}->${link.toId}`}>
                  {STRINGS.flow.handoffRow(
                    nameOf(link.fromId),
                    nameOf(link.toId),
                    link.complexReasons
                      .map((reason) => STRINGS.flow.complexReasons[reason])
                      .join(", "),
                  )}
                </p>
              ))
            )}
          </div>
          <div className="space-y-1">
            <p className="font-medium">{STRINGS.flow.branchingTitle}</p>
            {analysis.branchingIds.length === 0 ? (
              <p className="text-muted-foreground">{STRINGS.flow.branchingEmpty}</p>
            ) : (
              analysis.branchingIds.map((id) => (
                <p key={id}>
                  {STRINGS.flow.branchingRow(
                    nameOf(id),
                    analysis.incoming[id]?.length ?? 0,
                    analysis.outgoing[id]?.length ?? 0,
                  )}
                </p>
              ))
            )}
          </div>
          <div className="space-y-1">
            <p className="font-medium">{STRINGS.flow.independentTitle}</p>
            {activityChips(analysis.independentIds, STRINGS.flow.independentEmpty)}
          </div>
          <div className="space-y-1">
            <p className="font-medium">{STRINGS.flow.startsTitle}</p>
            {activityChips(analysis.noIncomingIds, STRINGS.flow.startsEmpty)}
          </div>
          <div className="space-y-1">
            <p className="font-medium">{STRINGS.flow.endsTitle}</p>
            {activityChips(analysis.noOutgoingIds, STRINGS.flow.endsEmpty)}
          </div>
        </div>
      </section>
    </div>
  );
}
