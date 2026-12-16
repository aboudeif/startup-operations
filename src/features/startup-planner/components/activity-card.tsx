import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { WASTE_LABELS, warningStyles } from "../constants";
import { STRINGS } from "../../../config/i18n-en";
import { hasAccountable, subtaskCompletion } from "../domain";
import { formatMoney, getPrimaryRoleAssignment } from "../helpers";
import type { Activity, CurrencyCode, Role } from "../types";

export function ActivityCard({
  activity,
  roles,
  currency,
  onClick,
}: {
  activity: Activity;
  roles: Role[];
  currency: CurrencyCode;
  onClick: () => void;
}) {
  const w = warningStyles[activity.warning];
  const accountable = getPrimaryRoleAssignment(activity);
  const accountableRole = roles.find((role) => role.id === accountable?.roleId);
  const openSubtasks = activity.subtasks.filter((subtask) => subtask.status !== "done").length;
  const completion = subtaskCompletion(activity);

  return (
    <button
      type="button"
      onClick={onClick}
      // No aria-label: the accessible name is the card's visible text
      // (name, owner, status, metrics), satisfying label-in-name for
      // voice control (axe label-content-name-mismatch, M8).
      className={cn(
        "group flex min-h-11 flex-col gap-2 rounded-2xl border border-border/80 bg-card p-3 text-left transition-all",
        "hover:-translate-y-0.5 hover:border-primary/25 hover:bg-accent/30 hover:shadow-[var(--shadow-soft)]",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={cn("h-2 w-2 shrink-0 rounded-full ring-2", w.dot, w.ring)}
            />
            <span className="truncate text-sm font-medium">{activity.name}</span>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {accountableRole
              ? STRINGS.planner.owner(accountableRole.name)
              : STRINGS.planner.noOwner}
          </p>
        </div>
        <Badge
          variant="secondary"
          className={cn(
            "shrink-0 border-0 text-[10px]",
            activity.warning === "red" && "bg-destructive/10 text-destructive",
            activity.warning === "yellow" && "bg-[--warning]/16 text-amber-700 dark:text-amber-300",
            activity.warning === "green" && "bg-[--success]/12 text-[--success]",
          )}
        >
          {w.label}
        </Badge>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
        <span>{STRINGS.planner.timeHours(activity.metrics.time)}</span>
        <span>{formatMoney(activity.metrics.cost, currency)}</span>
        <span>{STRINGS.planner.efficiencyShort(activity.metrics.efficiency)}</span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <Badge variant="secondary" className="border-0 bg-primary/12 text-[10px] text-foreground">
          {STRINGS.planner.rolesCount(activity.roles.length)}
        </Badge>
        <Badge
          variant="secondary"
          className="border-0 bg-[--success]/14 text-[10px] text-[--success]"
        >
          {completion.percent === null
            ? STRINGS.subtasks.completionNone
            : STRINGS.subtasks.completion(completion.done, completion.total, completion.percent)}
        </Badge>
        {!hasAccountable(activity) && (
          <Badge
            variant="secondary"
            className="border-0 bg-destructive/10 text-[10px] text-destructive"
          >
            {STRINGS.raci.noAccountableShort}
          </Badge>
        )}
        {openSubtasks > 0 && (
          <Badge
            variant="secondary"
            className="border-0 bg-[--warning]/16 text-[10px] text-amber-700 dark:text-amber-300"
          >
            {STRINGS.planner.openSubtasks(openSubtasks)}
          </Badge>
        )}
      </div>

      {activity.wastes.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {activity.wastes.slice(0, 2).map((wk) => (
            <Badge
              key={wk}
              variant="secondary"
              className="h-5 border-0 bg-destructive/10 px-1.5 text-[10px] text-destructive"
            >
              {WASTE_LABELS[wk]}
            </Badge>
          ))}
          {activity.wastes.length > 2 && (
            <Badge variant="secondary" className="h-5 border-0 px-1.5 text-[10px]">
              <span aria-label={STRINGS.planner.moreWastes(activity.wastes.length - 2)}>
                +{activity.wastes.length - 2}
              </span>
            </Badge>
          )}
        </div>
      )}
    </button>
  );
}
