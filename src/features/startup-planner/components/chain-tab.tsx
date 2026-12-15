import { useState } from "react";
import { Activity as ActivityIcon, Layers, Plus, Users2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BOARD_LAYOUT, DEFAULT_ACTIVITY_METRICS } from "../../../config/app-config";
import { STRINGS } from "../../../config/i18n-en";
import { uid } from "../helpers";
import type { Activity, AppState } from "../types";
import { ActivityCard } from "./activity-card";
import { EmptyState, SummaryPill } from "./shared";

export function ChainTab({
  state,
  update,
  onEdit,
}: {
  state: AppState;
  update: (p: Partial<AppState>, successMessage?: string) => boolean;
  onEdit: (a: Activity) => void;
}) {
  const [adding, setAdding] = useState<string | null>(null);
  const [name, setName] = useState("");

  const addActivity = (typeId: string) => {
    if (!name.trim()) return;
    const founderRole = state.roles[0]?.id ?? null;
    const activity: Activity = {
      id: uid(),
      name: name.trim(),
      typeId,
      description: "",
      warning: "green",
      wastes: [],
      metrics: { ...DEFAULT_ACTIVITY_METRICS },
      flow: [],
      roles: founderRole ? [{ roleId: founderRole, responsibility: "accountable" }] : [],
      subtasks: [],
    };
    update({ activities: [...state.activities, activity] }, STRINGS.feedback.activityAdded);
    setName("");
    setAdding(null);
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
    <div className="space-y-6">
      <div
        className="relative overflow-hidden rounded-3xl border border-border/80 p-4 shadow-[var(--shadow-soft)] sm:p-6"
        style={{ background: "var(--gradient-subtle)" }}
      >
        <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-xl font-semibold sm:text-2xl">Your Startup Operating System</h2>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
              Model how work moves across the startup, who owns each activity, and what someone new
              must execute to keep the business running.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <SummaryPill
              icon={<ActivityIcon className="h-3.5 w-3.5" />}
              label="Activities"
              value={counts.total}
            />
            <SummaryPill
              icon={<Users2 className="h-3.5 w-3.5" />}
              label="Assigned"
              value={counts.delegated}
            />
            <SummaryPill dotClass="bg-[--warning]" label="At Risk" value={counts.risk} />
            <SummaryPill dotClass="bg-destructive" label="Critical" value={counts.critical} />
          </div>
        </div>
      </div>

      {state.types.length === 0 && (
        <EmptyState
          icon={<Layers className="h-8 w-8" />}
          title="No operating lanes yet"
          description="Go to Setup to create the parts of your startup you want to plan."
        />
      )}

      <div className="overflow-x-auto pb-3">
        <div
          className="grid grid-cols-1 gap-4 md:grid-flow-col md:auto-cols-[minmax(250px,1fr)]"
          style={{
            minWidth:
              state.types.length > 1
                ? state.types.length * BOARD_LAYOUT.columnMinWidth +
                  Math.max(0, state.types.length - 1) * BOARD_LAYOUT.columnGap
                : undefined,
          }}
        >
          {state.types.map((type) => {
            const items = state.activities.filter((activity) => activity.typeId === type.id);
            return (
              <div
                key={type.id}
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
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ background: type.color }}
                      />
                      <h3 className="text-sm font-semibold">{type.name}</h3>
                    </div>
                    <span className="text-xs text-muted-foreground">{items.length}</span>
                  </div>
                </div>

                <div className="flex flex-1 flex-col gap-2 p-3">
                  {items.map((activity) => (
                    <ActivityCard
                      key={activity.id}
                      activity={activity}
                      roles={state.roles}
                      onClick={() => onEdit(activity)}
                    />
                  ))}

                  {adding === type.id ? (
                    <div className="flex gap-1.5">
                      <Input
                        autoFocus
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") addActivity(type.id);
                          if (e.key === "Escape") {
                            setAdding(null);
                            setName("");
                          }
                        }}
                        placeholder="Activity name"
                        className="h-8 text-xs"
                      />
                      <Button
                        size="sm"
                        onClick={() => addActivity(type.id)}
                        disabled={!name.trim()}
                        className="h-8 px-2"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setAdding(type.id)}
                      className="flex items-center justify-center gap-1.5 rounded-2xl border border-dashed border-border/80 py-2 text-xs text-muted-foreground transition hover:border-primary/30 hover:bg-accent/40 hover:text-foreground"
                    >
                      <Plus className="h-3.5 w-3.5" /> Add activity
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
