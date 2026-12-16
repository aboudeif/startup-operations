import { useState } from "react";
import { Download, History, Plus, Trash2, Upload, UserRoundCog } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  storageUsageBytes,
  onDownloadBackup,
  onExportWorkspace,
  onRestoreFile,
}: {
  state: AppState;
  fiveSState: FiveSState;
  fiveSUnavailable: boolean;
  update: (p: Partial<AppState>, successMessage?: string) => boolean;
  onDeleteLane: (id: string) => void;
  onDeleteRole: (id: string) => void;
  /** Approximate local storage usage, from the storage service (M7). */
  storageUsageBytes: number;
  onDownloadBackup: () => void;
  onExportWorkspace: () => void;
  onRestoreFile: (file: File) => void;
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
      <div className="grid gap-4 sm:gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{STRINGS.setup.lanesTitle}</CardTitle>
            <CardDescription>{STRINGS.setup.lanesDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <Label htmlFor="setup-lane-name">{STRINGS.setup.laneName}</Label>
              <Input
                id="setup-lane-name"
                value={stageName}
                onChange={(e) => setStageName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addType()}
                placeholder={STRINGS.setup.laneNamePlaceholder}
                aria-invalid={laneNameAttempted && !stageName.trim()}
                aria-describedby={
                  laneNameAttempted && !stageName.trim() ? "setup-lane-name-error" : undefined
                }
              />
              {laneNameAttempted && !stageName.trim() && (
                <p id="setup-lane-name-error" role="alert" className="text-xs text-destructive">
                  {STRINGS.validation.laneNameRequired}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="radiogroup"
                  aria-label={STRINGS.setup.laneColor}
                  className="flex flex-1 flex-wrap items-center gap-1 rounded-md border border-border p-1"
                >
                  {PALETTE.map((tone) => (
                    <button
                      key={tone}
                      type="button"
                      role="radio"
                      aria-checked={color === tone}
                      onClick={() => setColor(tone)}
                      className={cn(
                        "flex h-10 w-10 items-center justify-center rounded-full transition",
                        color === tone &&
                          "ring-2 ring-foreground ring-offset-2 ring-offset-background",
                      )}
                      aria-label={STRINGS.setup.colorOption(tone)}
                    >
                      <span
                        aria-hidden="true"
                        className="h-6 w-6 rounded-full border border-border"
                        style={{ background: tone }}
                      />
                    </button>
                  ))}
                </div>
                <Button
                  onClick={addType}
                  disabled={!stageName.trim()}
                  className="min-h-11 w-full sm:w-auto"
                >
                  <Plus aria-hidden="true" className="mr-1.5 h-4 w-4" />
                  {STRINGS.setup.addLane}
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
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ background: type.color }}
                  />
                  <span className="min-w-0 flex-1 text-sm">{type.name}</span>
                  <span className="w-full text-xs text-muted-foreground sm:w-auto">
                    {STRINGS.setup.laneActivities(
                      state.activities.filter((activity) => activity.typeId === type.id).length,
                    )}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={STRINGS.setup.removeLane(type.name)}
                    onClick={() => setPendingDelete({ kind: "lane", id: type.id, name: type.name })}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                  </Button>
                </div>
              ))}
              {state.types.length === 0 && (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  {STRINGS.setup.noLanes}
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{STRINGS.setup.rolesTitle}</CardTitle>
            <CardDescription>{STRINGS.setup.rolesDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="setup-role-name">{STRINGS.setup.roleName}</Label>
              <Input
                id="setup-role-name"
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addRole()}
                placeholder={STRINGS.setup.roleNamePlaceholder}
                aria-invalid={roleNameAttempted && !roleName.trim()}
                aria-describedby={
                  roleNameAttempted && !roleName.trim() ? "setup-role-name-error" : undefined
                }
              />
              {roleNameAttempted && !roleName.trim() && (
                <p id="setup-role-name-error" role="alert" className="text-xs text-destructive">
                  {STRINGS.validation.roleNameRequired}
                </p>
              )}
              <Label htmlFor="setup-role-summary">{STRINGS.setup.roleSummary}</Label>
              <Textarea
                id="setup-role-summary"
                value={roleSummary}
                onChange={(e) => setRoleSummary(e.target.value)}
                rows={2}
                placeholder={STRINGS.setup.roleSummaryPlaceholder}
              />
              <Button onClick={addRole} disabled={!roleName.trim()} className="min-h-11 w-full">
                <Plus aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" /> {STRINGS.setup.addRole}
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
                          aria-label={STRINGS.setup.removeRole(role.name)}
                          onClick={() =>
                            setPendingDelete({ kind: "role", id: role.id, name: role.name })
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {role.summary || STRINGS.setup.noSummary}
                      </p>
                      <p className="mt-2 text-[11px] text-muted-foreground">
                        {STRINGS.setup.usedInActivities(
                          state.activities.filter((activity) =>
                            activity.roles.some((assignment) => assignment.roleId === role.id),
                          ).length,
                        )}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
              {state.roles.length === 0 && (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  {STRINGS.setup.noRoles}
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">{STRINGS.setup.pillarsTitle}</CardTitle>
            <CardDescription>{STRINGS.setup.pillarsDescription}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3">
              {ALL_PILLARS.map((pillar, index) => {
                const on = state.pillars.includes(pillar.label);
                return (
                  <button
                    key={pillar.label}
                    type="button"
                    aria-pressed={on}
                    aria-label={STRINGS.setup.pillarToggle(pillar.label)}
                    onClick={() => togglePillar(pillar.label)}
                    className={cn(
                      "group relative min-h-11 overflow-hidden rounded-xl border p-3 text-left transition-all",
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
              {STRINGS.setup.selectedPillars(state.pillars.length, ALL_PILLARS.length)}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 sm:mt-6 sm:gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <History aria-hidden="true" className="h-4 w-4 text-primary" />
              {STRINGS.backup.title}
            </CardTitle>
            <CardDescription>{STRINGS.backup.description}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted-foreground">
              {STRINGS.backup.usage(Math.max(1, Math.round(storageUsageBytes / 1024)))}
            </p>
            <div className="grid gap-2">
              <Button onClick={onDownloadBackup} className="min-h-11 w-full cursor-pointer">
                <Download aria-hidden="true" className="mr-1.5 h-4 w-4" />
                {STRINGS.backup.downloadBackup}
              </Button>
              <Button
                variant="outline"
                onClick={onExportWorkspace}
                className="min-h-11 w-full cursor-pointer"
              >
                <Upload aria-hidden="true" className="mr-1.5 h-4 w-4" />
                {STRINGS.backup.exportWorkspace}
              </Button>
              <label>
                <input
                  type="file"
                  accept="application/json"
                  className="hidden"
                  aria-label={STRINGS.backup.restore}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onRestoreFile(file);
                    e.target.value = "";
                  }}
                />
                <Button variant="outline" asChild className="min-h-11 w-full">
                  <span className="cursor-pointer">
                    <History aria-hidden="true" className="mr-1.5 h-4 w-4" />
                    {STRINGS.backup.restore}
                  </span>
                </Button>
              </label>
            </div>
            <p className="text-xs text-muted-foreground">{STRINGS.backup.restoreHelp}</p>
            <p className="text-xs text-muted-foreground">{STRINGS.backup.plannerExportNote}</p>
          </CardContent>
        </Card>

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
              aria-describedby="workspace-currency-help"
              value={state.settings.currency}
              onChange={(e) =>
                update(
                  { settings: { ...state.settings, currency: e.target.value as CurrencyCode } },
                  STRINGS.settings.currencyChanged(e.target.value),
                )
              }
              className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {CURRENCIES.map((entry) => (
                <option key={entry.code} value={entry.code}>
                  {entry.label}
                </option>
              ))}
            </select>
            <p id="workspace-currency-help" className="text-xs text-muted-foreground">
              {STRINGS.settings.currencyHelp}
            </p>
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
        ].join("\n")}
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
