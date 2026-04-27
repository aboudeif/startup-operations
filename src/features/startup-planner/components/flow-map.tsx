import { RESPONSIBILITY_META } from "../constants";
import { getPrimaryRoleAssignment, getRoleName } from "../helpers";
import type { AppState } from "../types";

export function FlowMap({ state }: { state: AppState }) {
  const cols = state.types.map((type) =>
    state.activities.filter((activity) => activity.typeId === type.id),
  );
  const colW = 220;
  const rowH = 82;
  const headerH = 52;
  const width = Math.max(1, state.types.length) * colW + 40;
  const height = Math.max(...cols.map((col) => col.length), 1) * rowH + headerH + 20;

  const positions = new Map<string, { x: number; y: number }>();
  cols.forEach((items, colIndex) => {
    items.forEach((activity, rowIndex) => {
      positions.set(activity.id, {
        x: 20 + colIndex * colW + 90,
        y: headerH + rowIndex * rowH,
      });
    });
  });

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
    <div className="overflow-x-auto">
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
            x={20 + colIndex * colW + 90}
            y={20}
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
            const midX = (from.x + to.x) / 2;
            return (
              <path
                key={activity.id + targetId}
                d={`M ${from.x + 75} ${from.y} C ${midX} ${from.y}, ${midX} ${to.y}, ${to.x - 75} ${to.y}`}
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
          const ownerLabel = ownerName.length > 18 ? `${ownerName.slice(0, 17)}…` : ownerName;
          const warningColor =
            activity.warning === "green"
              ? "#10b981"
              : activity.warning === "yellow"
                ? "#f59e0b"
                : "#ef4444";
          const activityLabel =
            activity.name.length > 20 ? `${activity.name.slice(0, 19)}…` : activity.name;
          const roleLetter = primaryRole
            ? RESPONSIBILITY_META[primaryRole.responsibility].short
            : "?";

          return (
            <g key={activity.id} transform={`translate(${position.x - 75}, ${position.y - 24})`}>
              <rect
                width={150}
                height={48}
                rx={8}
                className="fill-card stroke-border"
                strokeWidth={1}
                style={{ filter: "drop-shadow(0 1px 2px rgb(0 0 0 / 0.05))" }}
              />
              <rect width={3} height={48} rx={1.5} fill={type?.color || "#6366f1"} />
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
    </div>
  );
}
