import { useState } from "react";
import { Plus, Trash2, UserRoundCog } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  BOTTLENECK_SETTING_LIMITS,
  CURRENCIES,
  type CurrencyCode,
} from "../../../config/app-config";
import { sanitizeBottleneckSettings } from "../bottleneck";
import { STRINGS } from "../../../config/i18n-en";
import { activitiesWithoutAccountable, roleDistribution } from "../domain";
import { ALL_PILLARS, PALETTE } from "../constants";
import { ConfirmDialog } from "./confirm-dialog";
import { deleteLane, deleteRole, type DeletionImpact } from "../deletions";
import type { FiveSState } from "../five-s-types";
import { uid } from "../helpers";
import type { AppState } from "../types";

export function SetupTab({
  state,
  fiveSState,
  fiveSUnavailable,
  update,
  onDeleteLane,
  onDeleteRole,
}: {
  state: AppState;
  fiveSState: FiveSState;
  fiveSUnavailable: boolean;
  update: (p: Partial<AppState>, successMessage?: string) => boolean;
  onDeleteLane: (id: string) => void;
  onDeleteRole: (id: string) => void;
}) {
  const [stageName, setStageName] = useState("");
  const [color, setColor] = useState(PALETTE[0]);
  const [roleName, setRoleName] = useState("");
  const [roleSummary, setRoleSummary] = useState("");
  const [laneNameAttempted, setLaneNameAttempted] = useState(false);
  const [roleNameAttempted, setRoleNameAttempted] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    kind: "lane" | "role";
    id: string;
    name: string;
  } | null>(null);

  const addType = () => {
    if (!stageName.trim()) {
      setLaneNameAttempted(true);
      return;
    }
    setLaneNameAttempted(false);
    update(
      { types: [...state.types, { id: uid(), name: stageName.trim(), color }] },
      STRINGS.feedback.laneAdded,
    );
    setStageName("");
  };

  const addRole = () => {
    if (!roleName.trim()) {
      setRoleNameAttempted(true);
      return;
    }
    setRoleNameAttempted(false);
    update(
      {
        roles: [
          ...state.roles,
          {
            id: uid(),
            name: roleName.trim(),
            summary: roleSummary.trim(),
          },
        ],
      },
      STRINGS.feedback.roleAdded,
    );
    setRoleName("");
    setRoleSummary("");
  };

  // Preview the centralized deletion to warn about everything it cleans.
  const pendingImpact: DeletionImpact | null = pendingDelete
    ? pendingDelete.kind === "lane"
      ? deleteLane({ planner: state, fiveS: fiveSState }, pendingDelete.id).impact
      : deleteRole({ planner: state, fiveS: fiveSState }, pendingDelete.id).impact
    : null;
  const pendingImpactLines = pendingImpact
    ? [
        pendingImpact.activitiesRemoved > 0 &&
          STRINGS.deletionImpact.activitiesRemoved(pendingImpact.activitiesRemoved),
        pendingImpact.flowLinksRemoved > 0 &&
          STRINGS.deletionImpact.flowLinksRemoved(pendingImpact.flowLinksRemoved),
        pendingImpact.roleAssignmentsRemoved > 0 &&
          STRINGS.deletionImpact.roleAssignmentsRemoved(pendingImpact.roleAssignmentsRemoved),
        pendingImpact.fiveSTasksUnlinked > 0 &&
          STRINGS.deletionImpact.fiveSTasksUnlinked(pendingImpact.fiveSTasksUnlinked),
        pendingImpact.fiveSOwnersCleared > 0 &&
          STRINGS.deletionImpact.fiveSOwnersCleared(pendingImpact.fiveSOwnersCleared),
        fiveSUnavailable && STRINGS.deletionImpact.fiveSUnavailable,
      ].filter((line): line is string => Boolean(line))
    : [];

  const togglePillar = (pillarLabel: string) => {
    const has = state.pillars.includes(pillarLabel);
    update({
      pillars: has
        ? state.pillars.filter((item) => item !== pillarLabel)
        : [...state.pillars, pillarLabel],
    });
  };

  return (
    <>
      <div className="grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Operating Lanes</CardTitle>
            <CardDescription>
              Define the major business lanes that organize your startup.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <Input
                value={stageName}
                onChange={(e) => setStageName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addType()}
                placeholder="e.g. Finance & Operations"
                aria-invalid={laneNameAttempted && !stageName.trim()}
              />
              {laneNameAttempted && !stageName.trim() && (
                <p className="text-xs text-destructive">{STRINGS.validation.laneNameRequired}</p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-1 flex-wrap items-center gap-1 rounded-md border border-border p-1">
                  {PALETTE.map((tone) => (
                    <button
                      key={tone}
                      onClick={() => setColor(tone)}
                      className={cn(
                        "h-5 w-5 rounded-full border-2 transition",
                        color === tone ? "scale-110 border-foreground" : "border-transparent",
                      )}
                      style={{ background: tone }}
                      aria-label={`Color ${tone}`}
                    />
                  ))}
                </div>
                <Button onClick={addType} disabled={!stageName.trim()} className="w-full sm:w-auto">
                  <Plus className="mr-1.5 h-4 w-4" />
                  Add lane
                </Button>
              </div>
            </div>

            <Separator />

            <div className="space-y-2">
              {state.types.map((type) => (
                <div
                  key={type.id}
                  className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3"
                >
                  <span className="h-3 w-3 rounded-full" style={{ background: type.color }} />
                  <span className="min-w-0 flex-1 text-sm">{type.name}</span>
                  <span className="w-full text-xs text-muted-foreground sm:w-auto">
                    {state.activities.filter((activity) => activity.typeId === type.id).length}{" "}
                    activities
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove lane ${type.name}`}
                    onClick={() => setPendingDelete({ kind: "lane", id: type.id, name: type.name })}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                  </Button>
                </div>
              ))}
              {state.types.length === 0 && (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No stages yet. Add your first one above.
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Roles & Handoff</CardTitle>
            <CardDescription>
              Create roles so each activity can be assigned and transferred clearly.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Input
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addRole()}
                placeholder="e.g. Customer Success Lead"
                aria-invalid={roleNameAttempted && !roleName.trim()}
              />
              {roleNameAttempted && !roleName.trim() && (
                <p className="text-xs text-destructive">{STRINGS.validation.roleNameRequired}</p>
              )}
              <Textarea
                value={roleSummary}
                onChange={(e) => setRoleSummary(e.target.value)}
                rows={2}
                placeholder="What this role owns or protects in the business"
              />
              <Button onClick={addRole} disabled={!roleName.trim()} className="w-full">
                <Plus className="mr-1.5 h-3.5 w-3.5" /> Add role
              </Button>
            </div>

            <Separator />

            <div className="space-y-2">
              {state.roles.map((role) => (
                <div key={role.id} className="rounded-lg border border-border p-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <UserRoundCog className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">{role.name}</span>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove role ${role.name}`}
                          onClick={() =>
                            setPendingDelete({ kind: "role", id: role.id, name: role.name })
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {role.summary || "No summary yet."}
                      </p>
                      <p className="mt-2 text-[11px] text-muted-foreground">
                        Used in{" "}
                        {
                          state.activities.filter((activity) =>
                            activity.roles.some((assignment) => assignment.roleId === role.id),
                          ).length
                        }{" "}
                        activities
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Planning Pillars</CardTitle>
            <CardDescription>
              Choose the lenses you want visible while shaping the business.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3">
              {ALL_PILLARS.map((pillar, index) => {
                const on = state.pillars.includes(pillar.label);
                return (
                  <button
                    key={pillar.label}
                    onClick={() => togglePillar(pillar.label)}
                    className={cn(
                      "group relative overflow-hidden rounded-xl border p-3 text-left transition-all",
                      on
                        ? "border-primary bg-primary/[0.08] text-foreground shadow-[var(--shadow-soft)] ring-1 ring-primary/20"
                        : "border-border/80 bg-card hover:-translate-y-0.5 hover:border-primary/40 hover:bg-accent/40",
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={cn(
                          "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border text-[11px] font-semibold shadow-sm transition-colors",
                          on
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background text-muted-foreground group-hover:border-primary/40 group-hover:text-foreground",
                        )}
                      >
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold leading-tight">
                          {pillar.label}
                        </span>
                        <span className="mt-1.5 block text-[11px] leading-relaxed text-muted-foreground">
                          {pillar.description}
                        </span>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              Selected: <span className="font-medium text-foreground">{state.pillars.length}</span>{" "}
              of {ALL_PILLARS.length}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{STRINGS.settings.title}</CardTitle>
            <CardDescription>{STRINGS.settings.description}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <label className="text-xs font-medium" htmlFor="workspace-currency">
              {STRINGS.settings.currency}
            </label>
            <select
              id="workspace-currency"
              value={state.settings.currency}
              onChange={(e) =>
                update(
                  { settings: { ...state.settings, currency: e.target.value as CurrencyCode } },
                  STRINGS.settings.currencyChanged(e.target.value),
                )
              }
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {CURRENCIES.map((entry) => (
                <option key={entry.code} value={entry.code}>
                  {entry.label}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">{STRINGS.settings.currencyHelp}</p>
            <Separator />
            <div className="space-y-2">
              <p className="text-sm font-medium">{STRINGS.settings.bottleneckTitle}</p>
              <p className="text-xs text-muted-foreground">{STRINGS.settings.bottleneckHelp}</p>
              <label className="block text-xs font-medium" htmlFor="threshold-efficiency">
                {STRINGS.settings.lowEfficiency}
              </label>
              <Input
                id="threshold-efficiency"
                type="number"
                min={BOTTLENECK_SETTING_LIMITS.lowEfficiencyPercent.min}
                max={BOTTLENECK_SETTING_LIMITS.lowEfficiencyPercent.max}
                value={state.settings.bottleneck.lowEfficiencyPercent}
                onChange={(e) =>
                  update({
                    settings: {
                      ...state.settings,
                      bottleneck: sanitizeBottleneckSettings({
                        ...state.settings.bottleneck,
                        lowEfficiencyPercent: Number(e.target.value),
                      }),
                    },
                  })
                }
              />
              <label className="block text-xs font-medium" htmlFor="threshold-time-factor">
                {STRINGS.settings.highTimeFactor}
              </label>
              <Input
                id="threshold-time-factor"
                type="number"
                step="0.1"
                min={BOTTLENECK_SETTING_LIMITS.highTimeFactor.min}
                value={state.settings.bottleneck.highTimeFactor}
                onChange={(e) =>
                  update({
                    settings: {
                      ...state.settings,
                      bottleneck: sanitizeBottleneckSettings({
                        ...state.settings.bottleneck,
                        highTimeFactor: Number(e.target.value),
                      }),
                    },
                  })
                }
              />
              <label className="block text-xs font-medium" htmlFor="threshold-absolute-time">
                {STRINGS.settings.absoluteTime}
              </label>
              <Input
                id="threshold-absolute-time"
                type="number"
                min={BOTTLENECK_SETTING_LIMITS.absoluteTimeHours.min}
                value={state.settings.bottleneck.absoluteTimeHours ?? ""}
                onChange={(e) =>
                  update({
                    settings: {
                      ...state.settings,
                      bottleneck: sanitizeBottleneckSettings({
                        ...state.settings.bottleneck,
                        absoluteTimeHours:
                          e.target.value.trim() === "" ? null : Number(e.target.value),
                      }),
                    },
                  })
                }
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{STRINGS.raci.unassignedTitle}</CardTitle>
            <CardDescription>{STRINGS.raci.accountableVsResponsible}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {activitiesWithoutAccountable(state).length === 0 ? (
              <p className="text-sm text-muted-foreground">{STRINGS.raci.unassignedEmpty}</p>
            ) : (
              activitiesWithoutAccountable(state).map((activity) => (
                <div
                  key={activity.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border p-3"
                >
                  <span className="min-w-0 flex-1 truncate text-sm">{activity.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {state.types.find((type) => type.id === activity.typeId)?.name}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{STRINGS.raci.distributionTitle}</CardTitle>
            <CardDescription>{STRINGS.raci.distributionDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {state.roles.length === 0 ? (
              <p className="text-sm text-muted-foreground">{STRINGS.raci.distributionEmpty}</p>
            ) : (
              roleDistribution(state).map((entry) => (
                <div key={entry.role.id} className="rounded-lg border border-border p-3">
                  <p className="text-sm font-medium">{entry.role.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {entry.activities === 0
                      ? STRINGS.raci.noAssignments
                      : STRINGS.raci.counts(
                          entry.byLevel.accountable,
                          entry.byLevel.responsible,
                          entry.byLevel.consulted,
                          entry.byLevel.informed,
                        )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {STRINGS.raci.subtasksOwned(entry.subtasksOwned)}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={pendingDelete?.kind === "role" ? STRINGS.deleteRole.title : STRINGS.deleteLane.title}
        description={[
          pendingDelete?.kind === "role"
            ? STRINGS.deleteRole.description(pendingDelete.name)
            : STRINGS.deleteLane.description(pendingDelete?.name ?? ""),
          ...pendingImpactLines,
        ].join(" ")}
        confirmLabel={
          pendingDelete?.kind === "role" ? STRINGS.deleteRole.confirm : STRINGS.deleteLane.confirm
        }
        cancelLabel={STRINGS.deleteLane.cancel}
        onConfirm={() => {
          if (!pendingDelete) return;
          if (pendingDelete.kind === "lane") onDeleteLane(pendingDelete.id);
          else onDeleteRole(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </>
  );
}
