import { useState } from "react";
import { Camera, Eye, History, RotateCcw, TrendingUp, Workflow } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { HISTORY_UI, TIMELINE_CATEGORIES, type TimelineCategory } from "../../../config/app-config";
import { STRINGS } from "../../../config/i18n-en";
import { round2 } from "../helpers";
import {
  executionHistory,
  historicalPerformance,
  restoreSnapshot,
  startupTimeline,
  type TimelineEntry,
} from "../history";
import type { AppState, HistoricalSnapshot } from "../types";
import { ConfirmDialog } from "./confirm-dialog";

const T = STRINGS.history;
const selectClass =
  "min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";

/** Unified timestamps, displayed in the user's local time. */
function formatHistoryTime(at: string): string {
  if (!at) return T.unknownTime;
  const date = new Date(at);
  return Number.isNaN(date.getTime()) ? T.unknownTime : date.toLocaleString();
}

export function TimelineList({ entries }: { entries: TimelineEntry[] }) {
  if (entries.length === 0) {
    return <p className="text-xs text-muted-foreground">{T.emptyFiltered}</p>;
  }
  return (
    <ul className="space-y-2">
      {entries.map((entry) => (
        <li
          key={entry.id}
          className="rounded-xl border border-border/80 bg-card p-3 shadow-[var(--shadow-soft)]"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <p className="text-sm font-semibold">
              {T.kinds[entry.kind]}
              {entry.entityName ? ` · ${entry.entityName}` : ""}
            </p>
            <span className="flex flex-wrap gap-1.5">
              <Badge variant="outline">{T.categories[entry.category]}</Badge>
              {entry.incomplete && <Badge variant="destructive">{T.incomplete}</Badge>}
            </span>
          </div>
          <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
            <span>{formatHistoryTime(entry.at)}</span>
            <span>{T.sourceLabel(T.sources[entry.source])}</span>
            {entry.actorName && <span>{T.actor(entry.actorName)}</span>}
            {entry.activityName && entry.activityName !== entry.entityName && (
              <span>{entry.activityName}</span>
            )}
          </p>
          {entry.changedFields.length > 0 && (
            <p className="mt-1 text-xs text-muted-foreground">
              {T.changedFields(entry.changedFields.join(", "))}
            </p>
          )}
          {entry.execution && (
            <p className="mt-1 text-xs text-muted-foreground">
              {STRINGS.tasks.outcome[entry.execution.outcome]}
              {entry.execution.blockers ? ` · ${T.blockers(entry.execution.blockers)}` : ""}
              {entry.execution.handoffs.length > 0
                ? ` · ${entry.execution.handoffs
                    .map((handoff) => T.handoffTo(handoff.toPersonName || "—"))
                    .join(", ")}`
                : ""}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * Operational History & Audit Trail (M17): startup timeline,
 * execution history, historical performance, and immutable
 * snapshots with view/restore. All derived from the planner
 * document of the active startup (multi-startup isolation).
 */
export function HistoryTab({
  state,
  commitState,
}: {
  state: AppState;
  commitState: (next: AppState, successMessage?: string) => boolean;
}) {
  const [category, setCategory] = useState<TimelineCategory | "all">("all");
  const [activityId, setActivityId] = useState<string>("all");
  const [viewing, setViewing] = useState<HistoricalSnapshot | null>(null);
  const [pendingRestore, setPendingRestore] = useState<HistoricalSnapshot | null>(null);
  const [restoreError, setRestoreError] = useState(false);

  const timeline = startupTimeline(state).filter(
    (entry) =>
      (category === "all" || entry.category === category) &&
      (activityId === "all" || entry.activityId === activityId),
  );
  const shown = timeline.slice(0, HISTORY_UI.timelineRenderLimit);
  const executions = executionHistory(state, activityId === "all" ? undefined : activityId);
  const performance = historicalPerformance(state);
  const snapshots = [...state.snapshots].sort((a, b) =>
    a.at < b.at ? 1 : a.at > b.at ? -1 : b.version - a.version,
  );

  const snapshotLabel = (snapshot: HistoricalSnapshot) =>
    T.snapshotLine(T.snapshotKinds[snapshot.kind], snapshot.entityNameSnapshot, snapshot.version);

  return (
    <div className="space-y-4 sm:space-y-6">
      <div>
        <h2 className="flex items-center gap-2 text-2xl font-semibold">
          <History aria-hidden="true" className="h-6 w-6 text-primary" />
          {T.title}
        </h2>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{T.description}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Workflow aria-hidden="true" className="h-4 w-4 text-primary" />
            {T.timelineTitle}
          </CardTitle>
          <CardDescription>{T.timelineDescription}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="history-category">{T.categoryAll}</Label>
              <select
                id="history-category"
                className={selectClass}
                value={category}
                onChange={(event) => setCategory(event.target.value as TimelineCategory | "all")}
              >
                <option value="all">{T.categoryAll}</option>
                {TIMELINE_CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {T.categories[item]}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="history-activity">{T.activityFilter}</Label>
              <select
                id="history-activity"
                className={selectClass}
                value={activityId}
                onChange={(event) => setActivityId(event.target.value)}
              >
                <option value="all">{T.allActivities}</option>
                {state.activities.map((activity) => (
                  <option key={activity.id} value={activity.id}>
                    {activity.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {state.auditEvents.length === 0 && state.executions.length === 0 ? (
            <p className="text-xs text-muted-foreground">{T.empty}</p>
          ) : (
            <>
              <TimelineList entries={shown} />
              {timeline.length > shown.length && (
                <p className="text-xs text-muted-foreground">
                  {T.truncated(shown.length, timeline.length)}
                </p>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <History aria-hidden="true" className="h-4 w-4 text-primary" />
              {T.executionsTitle}
            </CardTitle>
            <CardDescription>{T.executionsDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {executions.length === 0 ? (
              <p className="text-xs text-muted-foreground">{T.executionsEmpty}</p>
            ) : (
              <ul className="space-y-2">
                {executions.map((row) => (
                  <li key={row.record.id} className="rounded-xl border border-border p-3 text-xs">
                    <p className="text-sm font-semibold">
                      {T.executionLine(row.activityName, STRINGS.tasks.outcome[row.record.outcome])}
                    </p>
                    <p className="mt-1 flex flex-wrap gap-x-3 text-muted-foreground">
                      <span>{formatHistoryTime(row.record.startedAt || row.record.createdAt)}</span>
                      {row.executorLabel && <span>{T.executor(row.executorLabel)}</span>}
                      {row.durationMinutes !== null && (
                        <span>{T.duration(row.durationMinutes)}</span>
                      )}
                      {row.expectedMinutes !== null && (
                        <span>{T.expectedDuration(round2(row.expectedMinutes))}</span>
                      )}
                      <span>{row.status === "running" ? T.statusRunning : T.statusFinished}</span>
                    </p>
                    {row.record.blockers && (
                      <p className="mt-1 text-destructive">{T.blockers(row.record.blockers)}</p>
                    )}
                    {row.handoffReceivers.filter(Boolean).length > 0 && (
                      <p className="mt-1 text-muted-foreground">
                        {row.handoffReceivers
                          .filter(Boolean)
                          .map((name) => T.handoffTo(name))
                          .join(", ")}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp aria-hidden="true" className="h-4 w-4 text-primary" />
              {T.performanceTitle}
            </CardTitle>
            <CardDescription>{T.performanceDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {performance.length === 0 ? (
              <p className="text-xs text-muted-foreground">{T.performanceEmpty}</p>
            ) : (
              performance.map((row) => (
                <div key={row.activityId} className="space-y-1 text-xs">
                  <p className="font-medium">
                    {T.performanceRow(
                      row.activityName,
                      row.executionCount,
                      row.actualHoursPerRun === null ? "—" : String(round2(row.actualHoursPerRun)),
                      row.expectedHoursPerRun === null
                        ? "—"
                        : String(round2(row.expectedHoursPerRun)),
                      row.varianceHours === null ? "—" : String(round2(row.varianceHours)),
                      row.successRatePercent === null ? "—" : `${row.successRatePercent}%`,
                    )}
                  </p>
                  <p className="text-muted-foreground">
                    {row.trend
                      .filter((week) => week.executions > 0)
                      .map((week) =>
                        T.trendLine(
                          week.weekStart,
                          week.actualHoursPerRun === null
                            ? "—"
                            : String(round2(week.actualHoursPerRun)),
                          week.executions,
                        ),
                      )
                      .join(" · ")}
                  </p>
                  {row.improvementResults.map((result) => (
                    <p key={result.id} className="text-muted-foreground">
                      {T.improvementResult(
                        result.title,
                        result.timeDeltaHours === null
                          ? "—"
                          : String(round2(result.timeDeltaHours)),
                      )}
                    </p>
                  ))}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Camera aria-hidden="true" className="h-4 w-4 text-primary" />
            {T.snapshotsTitle}
          </CardTitle>
          <CardDescription>{T.snapshotsDescription}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {restoreError && (
            <p className="text-xs text-destructive" role="alert">
              {T.restoreFailed}
            </p>
          )}
          {snapshots.length === 0 ? (
            <p className="text-xs text-muted-foreground">{T.snapshotsEmpty}</p>
          ) : (
            <ul className="space-y-2">
              {snapshots.map((snapshot) => (
                <li
                  key={snapshot.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border p-3"
                >
                  <div className="min-w-0 text-xs">
                    <p className="text-sm font-semibold">{snapshotLabel(snapshot)}</p>
                    <p className="mt-0.5 flex flex-wrap gap-x-3 text-muted-foreground">
                      <span>{formatHistoryTime(snapshot.at)}</span>
                      {snapshot.reason && <span>{T.snapshotReason(snapshot.reason)}</span>}
                      {snapshot.kind === "operating-model" && <span>{T.viewOnly}</span>}
                    </p>
                  </div>
                  <span className="flex gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="min-h-10 cursor-pointer"
                      onClick={() => setViewing(snapshot)}
                    >
                      <Eye aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                      {T.viewSnapshot}
                    </Button>
                    {snapshot.kind !== "operating-model" && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="min-h-10 cursor-pointer"
                        onClick={() => {
                          setRestoreError(false);
                          setPendingRestore(snapshot);
                        }}
                      >
                        <RotateCcw aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                        {T.restoreSnapshot}
                      </Button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Dialog open={viewing !== null} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{viewing ? snapshotLabel(viewing) : T.snapshotDataTitle}</DialogTitle>
            <DialogDescription>{viewing ? formatHistoryTime(viewing.at) : ""}</DialogDescription>
          </DialogHeader>
          <pre className="overflow-x-auto rounded-lg bg-muted/40 p-3 text-xs">
            {viewing ? JSON.stringify(viewing.data, null, 2) : ""}
          </pre>
          <DialogFooter>
            <Button
              variant="ghost"
              className="min-h-11 cursor-pointer"
              onClick={() => setViewing(null)}
            >
              {STRINGS.common.cancel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={pendingRestore !== null}
        onOpenChange={(open) => !open && setPendingRestore(null)}
        title={T.restoreTitle}
        description={pendingRestore ? T.restoreDescription(snapshotLabel(pendingRestore)) : ""}
        confirmLabel={T.restoreSnapshot}
        cancelLabel={STRINGS.common.cancel}
        onConfirm={() => {
          if (pendingRestore) {
            const result = restoreSnapshot(state, pendingRestore.id);
            if (result.restored) commitState(result.state, T.restored);
            else setRestoreError(true);
          }
          setPendingRestore(null);
        }}
      />
    </div>
  );
}
