import { useState } from "react";
import { RESPONSIBILITY_META, warningStyles } from "../constants";
import { FLOW_LAYOUT, flowEdgePath, flowNodeCenter } from "../flow-geometry";
import { formatMoney, getPrimaryRoleAssignment, getRoleName } from "../helpers";
import type { AppState } from "../types";

export function FlowMap({ state }: { state: AppState }) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const cols = state.types.map((type) =>
    state.activities.filter((activity) => activity.typeId === type.id),
  );
  const { columnWidth: colW, headerHeight: headerH } = FLOW_LAYOUT;
  const width = Math.max(1, state.types.length) * colW + FLOW_LAYOUT.paddingX * 2;
  const height =
    Math.max(...cols.map((col) => col.length), 1) * FLOW_LAYOUT.rowHeight +
    headerH +
    FLOW_LAYOUT.paddingBottom;

  const positions = new Map<string, { x: number; y: number }>();
  cols.forEach((items, colIndex) => {
    items.forEach((activity, rowIndex) => {
      positions.set(activity.id, flowNodeCenter(colIndex, rowIndex));
    });
  });
  const hoveredActivity = hoveredId
    ? (state.activities.find((activity) => activity.id === hoveredId) ?? null)
    : null;
  const hoveredPosition = hoveredActivity ? positions.get(hoveredActivity.id) : null;

  if (state.activities.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-muted/20 p-8 text-center">
        <p className="text-sm font-medium">No flow links yet</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Open an activity and use <span className="font-medium">Connects To</span> to map the next
          step in the operating flow.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto pb-20">
      <div className="relative w-max min-w-full">
        <svg width={width} height={height} className="font-sans">
          <defs>
            <marker
              id="arr"
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="currentColor" className="text-primary" />
            </marker>
          </defs>

          {state.types.map((type, colIndex) => (
            <text
              key={type.id}
              x={FLOW_LAYOUT.paddingX + colIndex * colW + FLOW_LAYOUT.nodeCenterOffsetX}
              y={FLOW_LAYOUT.titleY}
              fontSize={12}
              textAnchor="middle"
              fill={type.color}
              fontWeight={600}
            >
              {type.name}
            </text>
          ))}

          {state.activities.flatMap((activity) =>
            activity.flow.map((targetId) => {
              const from = positions.get(activity.id);
              const to = positions.get(targetId);
              if (!from || !to) return null;
              const edge = flowEdgePath(from, to);
              return (
                <path
                  key={activity.id + targetId}
                  data-flow-direction={edge.direction}
                  d={edge.d}
                  stroke="currentColor"
                  className="text-primary/60"
                  strokeWidth={1.5}
                  fill="none"
                  markerEnd="url(#arr)"
                />
              );
            }),
          )}

          {state.activities.map((activity) => {
            const position = positions.get(activity.id);
            if (!position) return null;

            const type = state.types.find((item) => item.id === activity.typeId);
            const primaryRole = getPrimaryRoleAssignment(activity);
            const ownerName = getRoleName(state.roles, primaryRole?.roleId);
            const ownerLabel =
              ownerName.length > FLOW_LAYOUT.ownerLabelMax
                ? `${ownerName.slice(0, FLOW_LAYOUT.ownerLabelMax - 1)}…`
                : ownerName;
            const warningColor =
              activity.warning === "green"
                ? "#10b981"
                : activity.warning === "yellow"
                  ? "#f59e0b"
                  : "#ef4444";
            const activityLabel =
              activity.name.length > FLOW_LAYOUT.activityLabelMax
                ? `${activity.name.slice(0, FLOW_LAYOUT.activityLabelMax - 1)}…`
                : activity.name;
            const roleLetter = primaryRole
              ? RESPONSIBILITY_META[primaryRole.responsibility].short
              : "?";

            return (
              <g
                key={activity.id}
                transform={`translate(${position.x - FLOW_LAYOUT.nodeWidth / 2}, ${position.y - FLOW_LAYOUT.nodeHeight / 2})`}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredId(activity.id)}
                onMouseLeave={() =>
                  setHoveredId((current) => (current === activity.id ? null : current))
                }
              >
                <rect
                  width={FLOW_LAYOUT.nodeWidth}
                  height={FLOW_LAYOUT.nodeHeight}
                  rx={FLOW_LAYOUT.nodeRadius}
                  className="fill-card stroke-border transition-all"
                  strokeWidth={1}
                  style={{ filter: "drop-shadow(0 1px 2px rgb(0 0 0 / 0.05))" }}
                />
                <rect
                  width={3}
                  height={FLOW_LAYOUT.nodeHeight}
                  rx={1.5}
                  fill={type?.color || "#6366f1"}
                />
                <circle cx={16} cy={16} r={4} fill={warningColor} />
                <text x={26} y={20} fontSize={11} className="fill-foreground" fontWeight={500}>
                  {activityLabel}
                </text>
                <text x={26} y={35} fontSize={9} className="fill-muted-foreground">
                  {roleLetter} {ownerLabel}
                </text>
              </g>
            );
          })}
        </svg>

        {hoveredActivity &&
          hoveredPosition &&
          (() => {
            const type = state.types.find((item) => item.id === hoveredActivity.typeId);
            const primaryRole = getPrimaryRoleAssignment(hoveredActivity);
            const ownerName = getRoleName(state.roles, primaryRole?.roleId);
            const statusMeta = warningStyles[hoveredActivity.warning];
            const left = Math.min(Math.max(hoveredPosition.x + 88, 12), width - 252);
            const top = Math.max(hoveredPosition.y - 28, 12);

            return (
              <div
                className="pointer-events-none absolute z-20 w-60 rounded-2xl border border-border/80 bg-background/95 p-3 shadow-[var(--shadow-soft)] backdrop-blur"
                style={{ left, top }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{hoveredActivity.name}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {type?.name ?? "Unassigned lane"}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2 py-1 text-[10px] font-medium ${statusMeta.ring} ${statusMeta.dot} text-foreground`}
                  >
                    {statusMeta.label}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
                  <div className="rounded-xl bg-muted/60 px-2 py-2">
                    <p className="text-muted-foreground">Time</p>
                    <p className="mt-1 font-medium">{hoveredActivity.metrics.time}h</p>
                  </div>
                  <div className="rounded-xl bg-muted/60 px-2 py-2">
                    <p className="text-muted-foreground">Cost</p>
                    <p className="mt-1 font-medium">
                      {formatMoney(hoveredActivity.metrics.cost, state.settings.currency)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-muted/60 px-2 py-2">
                    <p className="text-muted-foreground">Eff.</p>
                    <p className="mt-1 font-medium">{hoveredActivity.metrics.efficiency}%</p>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5 text-[11px]">
                  <p>
                    <span className="text-muted-foreground">Owner:</span> {ownerName}
                  </p>
                  <p>
                    <span className="text-muted-foreground">Roles:</span>{" "}
                    {hoveredActivity.roles.length}
                  </p>
                  <p>
                    <span className="text-muted-foreground">Subtasks:</span>{" "}
                    {hoveredActivity.subtasks.length}
                  </p>
                  {hoveredActivity.description && (
                    <p className="line-clamp-3 text-muted-foreground">
                      {hoveredActivity.description}
                    </p>
                  )}
                </div>
              </div>
            );
          })()}
      </div>
    </div>
  );
}
