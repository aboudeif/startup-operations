import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Maximize, Minus, Plus, RotateCcw } from "lucide-react";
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
import { formatMoney, getPrimaryRoleAssignment, getRoleName } from "../helpers";
import type { Activity, AppState } from "../types";

/** Pointer travel (px) before a press counts as a pan, not a tap/click. */
const DRAG_THRESHOLD_PX = 4;

interface Viewport {
  scale: number;
  x: number;
  y: number;
}

const clampScale = (scale: number) =>
  Math.min(FLOW_MAP.maxScale, Math.max(FLOW_MAP.minScale, scale));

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
  const [viewport, setViewport] = useState<Viewport>({ scale: 1, x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const descIdPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, "");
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

  const fit = () => {
    const container = containerRef.current;
    if (!container) return;
    const scale = clampScale(
      Math.min(
        (container.clientWidth - FLOW_MAP.fitPaddingPx * 2) / layout.width,
        (container.clientHeight - FLOW_MAP.fitPaddingPx * 2) / layout.height,
      ),
    );
    setViewport({
      scale,
      x: (container.clientWidth - layout.width * scale) / 2,
      y: (container.clientHeight - layout.height * scale) / 2,
    });
  };

  // Fit once per map size (new lanes/rows), not on every data edit.
  const fitKey = `${layout.width}x${layout.height}`;
  const fittedFor = useRef<string | null>(null);
  useEffect(() => {
    if (fittedFor.current !== fitKey) {
      fittedFor.current = fitKey;
      fit();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);

  const zoomAt = (factor: number, center?: { x: number; y: number }) => {
    const container = containerRef.current;
    const point = center ?? {
      x: (container?.clientWidth ?? layout.width) / 2,
      y: (container?.clientHeight ?? layout.height) / 2,
    };
    setViewport((current) => {
      const scale = clampScale(current.scale * factor);
      const worldX = (point.x - current.x) / current.scale;
      const worldY = (point.y - current.y) / current.scale;
      return { scale, x: point.x - worldX * scale, y: point.y - worldY * scale };
    });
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
    if (event.key === "+" || event.key === "=") zoomAt(FLOW_MAP.zoomStepFactor);
    else if (event.key === "-") zoomAt(1 / FLOW_MAP.zoomStepFactor);
    else if (event.key === "0") fit();
    else return;
    event.preventDefault();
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
    if (Math.abs(dx) + Math.abs(dy) > DRAG_THRESHOLD_PX) dragMoved.current = true;
    if (dragMoved.current) {
      setViewport((current) => ({ ...current, x: current.x + dx, y: current.y + dy }));
    }
  };

  const endPointer = (event: React.PointerEvent) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinchDistance.current = null;
  };

  if (state.activities.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-muted/20 p-8 text-center">
        <p className="text-sm font-medium">{STRINGS.flow.emptyTitle}</p>
        <p className="mt-1 text-xs text-muted-foreground">{STRINGS.flow.emptyDescription}</p>
      </div>
    );
  }

  const activeId = selectedId ?? hoveredId;
  const neighbours = new Set<string>(
    activeId
      ? [activeId, ...(analysis.incoming[activeId] ?? []), ...(analysis.outgoing[activeId] ?? [])]
      : [],
  );
  const selected = selectedId ? (activityById.get(selectedId) ?? null) : null;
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
            className="min-h-10 rounded-full border border-border px-3 py-1 text-[11px] hover:bg-muted"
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
          className="min-h-10 min-w-10"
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
          className="min-h-10 min-w-10"
          aria-label={STRINGS.flow.zoomIn}
          onClick={() => zoomAt(FLOW_MAP.zoomStepFactor)}
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
        <Button type="button" size="sm" variant="outline" className="min-h-10" onClick={fit}>
          <Maximize className="mr-1 h-3.5 w-3.5" />
          {STRINGS.flow.fit}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="min-h-10 min-w-10"
          aria-label={STRINGS.flow.resetView}
          onClick={() => setViewport({ scale: 1, x: 0, y: 0 })}
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </Button>
        <span className="text-[11px] text-muted-foreground">{STRINGS.flow.panHint}</span>
      </div>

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
        onKeyDown={onContainerKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onWheel={(event) => {
          zoomAt(
            event.deltaY < 0 ? FLOW_MAP.zoomStepFactor : 1 / FLOW_MAP.zoomStepFactor,
            pointerPoint(event as unknown as React.PointerEvent),
          );
        }}
        className="relative cursor-grab touch-none overflow-hidden rounded-xl border border-border bg-muted/10 active:cursor-grabbing"
        style={{ height: `min(${FLOW_MAP.viewportHeightPx}px, 70dvh)` }}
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
          <g transform={`translate(${viewport.x}, ${viewport.y}) scale(${viewport.scale})`}>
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
                <g key={`${link.fromId}->${link.toId}`} opacity={activeId && !incident ? 0.12 : 1}>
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
                  opacity={dimmed ? 0.35 : 1}
                  tabIndex={0}
                  role="button"
                  aria-pressed={selectedId === activity.id}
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
                    strokeWidth={selectedId === activity.id ? 2.5 : 1}
                    strokeDasharray={independent ? "5 4" : undefined}
                    style={
                      selectedId === activity.id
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
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section
          aria-label={STRINGS.flow.detailsTitle}
          aria-live="polite"
          className="rounded-xl border border-border p-4"
        >
          <h3 className="text-sm font-semibold">{STRINGS.flow.detailsTitle}</h3>
          {!selected ? (
            <p className="mt-2 text-xs text-muted-foreground">{STRINGS.flow.selectHint}</p>
          ) : (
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
                    className="min-h-10"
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
          )}
        </section>

        <section
          aria-label={STRINGS.flow.analysisTitle}
          className="rounded-xl border border-border p-4"
        >
          <h3 className="text-sm font-semibold">{STRINGS.flow.analysisTitle}</h3>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {STRINGS.flow.analysisDescription}
          </p>
          <div className="mt-3 space-y-3 text-xs">
            <div className="space-y-1">
              <p className="font-medium">{STRINGS.flow.criticalTitle}</p>
              <p className="text-[11px] text-muted-foreground">
                {STRINGS.flow.criticalDescription}
              </p>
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
    </div>
  );
}
