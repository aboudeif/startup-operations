import { Suspense, lazy, useRef, useState } from "react";
import { Activity as ActivityIcon, GitBranch, Layers, Plus, Users2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BOARD_LAYOUT } from "../../../config/app-config";
import { STRINGS } from "../../../config/i18n-en";
import { createActivity } from "../domain";
import { uid } from "../helpers";
import type { Activity, AppState } from "../types";
import { ActivityCard } from "./activity-card";
import { EmptyState, SummaryPill } from "./shared";

// Lazy like the other heavy tabs, so the map code stays out of the
// initial bundle even though it now sits on the default tab (M10-A).
const FlowMap = lazy(() => import("./flow-map").then((module) => ({ default: module.FlowMap })));

export function ChainTab({
  state,
  update,
  onEdit,
  onGoToSetup,
}: {
  state: AppState;
  update: (p: Partial<AppState>, successMessage?: string) => boolean;
  onEdit: (a: Activity) => void;
  onGoToSetup?: () => void;
}) {
  const [adding, setAdding] = useState<string | null>(null);
  const [name, setName] = useState("");
  const addButtonRefs = useRef(new Map<string, HTMLButtonElement>());
  const closeAdding = (typeId: string) => {
    setAdding(null);
    setName("");
    requestAnimationFrame(() => addButtonRefs.current.get(typeId)?.focus());
  };

  const addActivity = (typeId: string) => {
    if (!name.trim()) return;
    const founderRole = state.roles[0]?.id ?? null;
    const activity: Activity = createActivity({
      id: uid(),
      name: name.trim(),
      typeId,
      roles: founderRole ? [{ roleId: founderRole, responsibility: "accountable" }] : [],
    });
    update({ activities: [...state.activities, activity] }, STRINGS.feedback.activityAdded);
    closeAdding(typeId);
  };

  const counts = {
    total: state.activities.length,
    risk: state.activities.filter((a) => a.warning === "yellow").length,
    critical: state.activities.filter((a) => a.warning === "red").length,
    delegated: state.activities.filter((a) =>
      a.roles.some(
        (assignment) =>
          assignment.responsibility === "responsible" ||
          assignment.responsibility === "accountable",
      ),
    ).length,
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div
        className="relative overflow-hidden rounded-3xl border border-border/80 p-4 shadow-[var(--shadow-soft)] sm:p-6"
        style={{ background: "var(--gradient-subtle)" }}
      >
        <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-xl font-semibold sm:text-2xl">{STRINGS.planner.title}</h2>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              {STRINGS.planner.description}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <SummaryPill
              icon={<ActivityIcon className="h-3.5 w-3.5" />}
              label={STRINGS.planner.activities}
              value={counts.total}
            />
            <SummaryPill
              icon={<Users2 className="h-3.5 w-3.5" />}
              label={STRINGS.planner.assigned}
              value={counts.delegated}
            />
            <SummaryPill
              dotClass="bg-[--warning]"
              label={STRINGS.planner.atRisk}
              value={counts.risk}
            />
            <SummaryPill
              dotClass="bg-destructive"
              label={STRINGS.planner.critical}
              value={counts.critical}
            />
          </div>
        </div>
      </div>

      {/* Flow Map at the top of the operations page, directly under
          the global indicators (M10-A; moved from Reports). */}
      <section className="rounded-3xl border border-border/80 bg-card p-4 shadow-[var(--shadow-soft)] sm:p-6">
        <div className="mb-4">
          <h3 className="flex items-center gap-2 text-base font-semibold">
            <GitBranch aria-hidden="true" className="h-4 w-4 text-primary" />
            {STRINGS.flow.title}
          </h3>
          <p className="mt-1 text-sm text-muted-foreground">{STRINGS.flow.description}</p>
        </div>
        <Suspense
          fallback={
            <div
              role="status"
              className="rounded-2xl border border-dashed border-border/80 bg-muted/20 p-8 text-sm text-muted-foreground"
            >
              {STRINGS.common.loading(STRINGS.flow.title)}
            </div>
          }
        >
          <FlowMap state={state} onOpenActivity={onEdit} />
        </Suspense>
      </section>

      {state.types.length === 0 && (
        <EmptyState
          icon={<Layers className="h-8 w-8" />}
          title={STRINGS.planner.noLanesTitle}
          description={STRINGS.planner.noLanesDescription}
          action={
            onGoToSetup ? (
              <Button onClick={onGoToSetup} className="min-h-11 cursor-pointer">
                {STRINGS.planner.goToSetup}
              </Button>
            ) : undefined
          }
        />
      )}

      <div className="pb-3 md:overflow-x-auto">
        <div
          className="grid grid-cols-1 gap-4 md:min-w-[var(--board-min-width)] md:grid-flow-col md:auto-cols-[minmax(250px,1fr)]"
          style={
            {
              "--board-min-width":
                state.types.length > 1
                  ? `${
                      state.types.length * BOARD_LAYOUT.columnMinWidth +
                      Math.max(0, state.types.length - 1) * BOARD_LAYOUT.columnGap
                    }px`
                  : "0px",
            } as React.CSSProperties
          }
        >
          {state.types.map((type) => {
            const items = state.activities.filter((activity) => activity.typeId === type.id);
            return (
              <section
                key={type.id}
                aria-label={type.name}
                className="flex flex-col rounded-2xl border border-border/80 bg-card shadow-[var(--shadow-soft)]"
              >
                <div
                  className="rounded-t-2xl px-4 py-3"
                  style={{
                    background: `linear-gradient(135deg, ${type.color}20, ${type.color}08)`,
                    borderBottom: `1px solid ${type.color}55`,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ background: type.color }}
                      />
                      <h3 className="text-sm font-semibold">{type.name}</h3>
                    </div>
                    <span
                      className="text-xs text-muted-foreground"
                      aria-label={STRINGS.planner.laneActivityCount(items.length)}
                    >
                      {items.length}
                    </span>
                  </div>
                </div>

                <div className="flex flex-1 flex-col gap-2 p-3">
                  {items.length === 0 && adding !== type.id && (
                    <p className="rounded-xl border border-dashed border-border/70 px-3 py-4 text-center text-xs text-muted-foreground">
                      {STRINGS.planner.emptyLane}
                    </p>
                  )}
                  {items.map((activity) => (
                    <ActivityCard
                      key={activity.id}
                      activity={activity}
                      roles={state.roles}
                      currency={state.settings.currency}
                      onClick={() => onEdit(activity)}
                    />
                  ))}

                  {adding === type.id ? (
                    <div className="flex gap-1.5">
                      <label className="sr-only" htmlFor={`add-activity-${type.id}`}>
                        {STRINGS.planner.activityNameIn(type.name)}
                      </label>
                      <Input
                        id={`add-activity-${type.id}`}
                        autoFocus
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") addActivity(type.id);
                          if (e.key === "Escape") closeAdding(type.id);
                        }}
                        placeholder={STRINGS.planner.activityName}
                        className="min-h-11 text-sm"
                      />
                      <Button
                        size="icon"
                        onClick={() => addActivity(type.id)}
                        disabled={!name.trim()}
                        aria-label={STRINGS.planner.confirmAddActivity(type.name)}
                        className="min-h-11 min-w-11 shrink-0"
                      >
                        <Plus aria-hidden="true" className="h-4 w-4" />
                      </Button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      ref={(element) => {
                        if (element) addButtonRefs.current.set(type.id, element);
                        else addButtonRefs.current.delete(type.id);
                      }}
                      onClick={() => setAdding(type.id)}
                      aria-label={STRINGS.planner.addActivityTo(type.name)}
                      className="flex min-h-11 items-center justify-center gap-1.5 rounded-2xl border border-dashed border-border/80 py-2 text-xs text-muted-foreground transition hover:border-primary/30 hover:bg-accent/40 hover:text-foreground"
                    >
                      <Plus aria-hidden="true" className="h-3.5 w-3.5" />{" "}
                      {STRINGS.planner.addActivity}
                    </button>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
