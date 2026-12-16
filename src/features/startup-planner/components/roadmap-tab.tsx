import { useState } from "react";
import { Flag, Map, Plus, Target } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Textarea } from "@/components/ui/textarea";
import {
  ROADMAP_MEASUREMENT_RULES,
  ROADMAP_UI,
  type RoadmapMeasurementRule,
  type RoadmapStatus,
} from "../../../config/app-config";
import { STRINGS } from "../../../config/i18n-en";
import {
  createExpectedOutcome,
  createInitiative,
  createMilestone,
  initiativeView,
  milestoneDependencyCreatesCycle,
  milestoneView,
  objectiveProgress,
  outcomeProgress,
  roadmapHistory,
  roadmapTimeline,
  type RoadmapItemView,
} from "../roadmap";
import { todayIso } from "../tasks";
import type { AppState, ExpectedOutcome, RoadmapInitiative, RoadmapMilestone } from "../types";
import { ConfirmDialog } from "./confirm-dialog";
import { EmptyState, SummaryPill } from "./shared";

const T = STRINGS.roadmap;
const selectClass =
  "min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";

const STATUS_TONE: Record<RoadmapStatus, string> = {
  planned: "bg-muted text-muted-foreground",
  "in-progress": "bg-primary/10 text-primary",
  blocked: "bg-destructive/10 text-destructive",
  delayed: "bg-[--warning]/14 text-amber-700 dark:text-amber-300",
  completed: "bg-[--success]/12 text-[--success]",
  cancelled: "bg-muted text-muted-foreground line-through",
};

function pct(value: number | null): string {
  return value === null ? T.noDate : T.progressLabel(Math.round(value));
}

function varianceText(view: RoadmapItemView): string {
  if (view.varianceDays === null) return T.noDate;
  if (view.effectiveActualEnd) {
    if (view.varianceDays > 0) return T.varianceLate(view.varianceDays);
    if (view.varianceDays < 0) return T.varianceEarly(-view.varianceDays);
    return T.varianceOnTime;
  }
  return T.varianceOpen(view.varianceDays);
}

function ItemMeta({
  state,
  view,
  plannedStart,
  plannedEnd,
}: {
  state: AppState;
  view: RoadmapItemView;
  plannedStart: string;
  plannedEnd: string;
}) {
  const blockedNames = [
    ...view.blockedByTaskIds.map((id) => state.tasks.find((task) => task.id === id)?.title ?? id),
    ...view.blockedByMilestoneIds.map(
      (id) => state.roadmapMilestones.find((item) => item.id === id)?.title ?? id,
    ),
  ];
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <Progress value={view.progress ?? 0} className="h-2 flex-1" />
        <span className="text-xs font-semibold">
          {view.progress === null ? T.progressNone : pct(view.progress)}
        </span>
        <Badge className={STATUS_TONE[view.status]}>{T.statuses[view.status]}</Badge>
      </div>
      <p className="text-xs text-muted-foreground">
        {T.breakdown(
          pct(view.breakdown.tasks),
          pct(view.breakdown.activities),
          pct(view.breakdown.improvements),
          pct(view.breakdown.outcomes),
        )}
      </p>
      <p className="text-xs text-muted-foreground">
        {T.linkedCounts(
          view.breakdown.counts.activities,
          view.breakdown.counts.tasks,
          view.breakdown.counts.improvements,
          view.breakdown.counts.outcomes,
        )}
      </p>
      <p className="text-xs text-muted-foreground">
        {T.plannedVsActual(
          [plannedStart, plannedEnd].filter(Boolean).join(" → ") || T.noDate,
          [view.effectiveActualStart, view.effectiveActualEnd].filter(Boolean).join(" → ") ||
            T.noDate,
          varianceText(view),
        )}
      </p>
      {blockedNames.length > 0 && view.status === "blocked" && (
        <p className="text-xs text-destructive">{T.blockedBy(blockedNames.join(", "))}</p>
      )}
    </div>
  );
}

function MultiSelect({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { id: string; label: string }[];
  value: string[];
  onChange: (next: string[]) => void;
}) {
  if (options.length === 0) return null;
  return (
    <fieldset className="space-y-1">
      <legend className="text-xs font-medium">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const checked = value.includes(option.id);
          return (
            <label
              key={option.id}
              className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-border/80 px-3 py-1.5 text-xs"
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() =>
                  onChange(checked ? value.filter((id) => id !== option.id) : [...value, option.id])
                }
              />
              {option.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function DateFields({
  draft,
  patch,
}: {
  draft: {
    plannedStart: string;
    plannedEnd: string;
    actualStart: string;
    actualEnd: string;
    measurementRule: RoadmapMeasurementRule;
    manualProgress: number;
    cancelled: boolean;
  };
  patch: (next: Partial<typeof draft>) => void;
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1">
        <Label>{T.fields.measurementRule}</Label>
        <select
          className={selectClass}
          value={draft.measurementRule}
          onChange={(e) => patch({ measurementRule: e.target.value as RoadmapMeasurementRule })}
        >
          {ROADMAP_MEASUREMENT_RULES.map((rule) => (
            <option key={rule} value={rule}>
              {T.rules[rule]}
            </option>
          ))}
        </select>
      </div>
      {draft.measurementRule === "manual" && (
        <div className="space-y-1">
          <Label>{T.fields.manualProgress}</Label>
          <Input
            type="number"
            min={0}
            max={100}
            value={draft.manualProgress}
            onChange={(e) => patch({ manualProgress: Number(e.target.value) || 0 })}
          />
        </div>
      )}
      {(
        [
          ["plannedStart", T.fields.plannedStart],
          ["plannedEnd", T.fields.plannedEnd],
          ["actualStart", T.fields.actualStart],
          ["actualEnd", T.fields.actualEnd],
        ] as const
      ).map(([key, label]) => (
        <div key={key} className="space-y-1">
          <Label>{label}</Label>
          <Input
            type="date"
            value={draft[key]}
            onChange={(e) => patch({ [key]: e.target.value })}
          />
        </div>
      ))}
      <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={draft.cancelled}
          onChange={(e) => patch({ cancelled: e.target.checked })}
        />
        {T.fields.cancelled}
      </label>
    </div>
  );
}

export function RoadmapTab({
  state,
  update,
  onDeleteInitiative,
  onDeleteMilestone,
  onDeleteOutcome,
}: {
  state: AppState;
  update: (patch: Partial<AppState>, message?: string) => boolean;
  onDeleteInitiative: (id: string) => void;
  onDeleteMilestone: (id: string) => void;
  onDeleteOutcome: (id: string) => void;
}) {
  const today = todayIso();
  const [initiativeDraft, setInitiativeDraft] = useState<RoadmapInitiative | null>(null);
  const [milestoneDraft, setMilestoneDraft] = useState<RoadmapMilestone | null>(null);
  const [outcomeDraft, setOutcomeDraft] = useState<ExpectedOutcome | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{
    kind: "initiative" | "milestone" | "outcome";
    id: string;
  } | null>(null);

  const now = () => new Date().toISOString();
  const saveInitiative = () => {
    if (!initiativeDraft) return;
    const item = {
      ...initiativeDraft,
      title: initiativeDraft.title.trim() || T.untitledInitiative,
      updatedAt: now(),
    };
    const exists = state.roadmapInitiatives.some((entry) => entry.id === item.id);
    update(
      {
        roadmapInitiatives: exists
          ? state.roadmapInitiatives.map((entry) => (entry.id === item.id ? item : entry))
          : [...state.roadmapInitiatives, item],
      },
      T.saved,
    );
    setInitiativeDraft(null);
  };
  const saveMilestone = () => {
    if (!milestoneDraft) return;
    const dependencies = milestoneDraft.dependencyMilestoneIds.filter(
      (id) =>
        id !== milestoneDraft.id &&
        !milestoneDependencyCreatesCycle(state, milestoneDraft.id, [id]),
    );
    const item = {
      ...milestoneDraft,
      dependencyMilestoneIds: dependencies,
      title: milestoneDraft.title.trim() || T.untitledMilestone,
      updatedAt: now(),
    };
    const exists = state.roadmapMilestones.some((entry) => entry.id === item.id);
    update(
      {
        roadmapMilestones: exists
          ? state.roadmapMilestones.map((entry) => (entry.id === item.id ? item : entry))
          : [...state.roadmapMilestones, item],
      },
      T.saved,
    );
    setMilestoneDraft(null);
  };
  const saveOutcome = () => {
    if (!outcomeDraft) return;
    const item = {
      ...outcomeDraft,
      title: outcomeDraft.title.trim() || T.untitledOutcome,
      updatedAt: now(),
    };
    const exists = state.expectedOutcomes.some((entry) => entry.id === item.id);
    update(
      {
        expectedOutcomes: exists
          ? state.expectedOutcomes.map((entry) => (entry.id === item.id ? item : entry))
          : [...state.expectedOutcomes, item],
      },
      T.saved,
    );
    setOutcomeDraft(null);
  };

  const timeline = roadmapTimeline(state, today);
  const statuses = timeline.map((row) => row.view.status);
  const countStatus = (status: RoadmapStatus) => statuses.filter((item) => item === status).length;
  const datedRows = timeline.filter((row) => row.plannedStart || row.plannedEnd);
  const minDate = datedRows.map((row) => row.plannedStart || row.plannedEnd).sort()[0];
  const maxDate = datedRows
    .map((row) => row.plannedEnd || row.plannedStart)
    .sort()
    .at(-1);
  const spanMs =
    minDate && maxDate
      ? Math.max(
          new Date(`${maxDate}T00:00:00Z`).getTime() - new Date(`${minDate}T00:00:00Z`).getTime(),
          1,
        )
      : 1;
  const barStyle = (start: string, end: string) => {
    if (!minDate) return { left: "0%", width: "100%" };
    const from = new Date(`${start || end}T00:00:00Z`).getTime();
    const to = new Date(`${end || start}T00:00:00Z`).getTime();
    const base = new Date(`${minDate}T00:00:00Z`).getTime();
    const left = ((from - base) / spanMs) * 100;
    const width = Math.max(((to - from) / spanMs) * 100, 2);
    return { left: `${Math.min(left, 98)}%`, width: `${Math.min(width, 100 - left)}%` };
  };

  const nameOf = (list: { id: string; name?: string; title?: string }[], id: string) => {
    const found = list.find((item) => item.id === id);
    return found?.name ?? found?.title ?? id;
  };

  const renderMilestone = (milestone: RoadmapMilestone) => {
    const view = milestoneView(state, milestone, today);
    const outcomes = state.expectedOutcomes.filter((item) => item.milestoneId === milestone.id);
    const history = roadmapHistory(state, milestone.id).slice(0, ROADMAP_UI.historyRenderLimit);
    return (
      <li key={milestone.id} className="rounded-xl border border-border/80 p-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            <Flag aria-hidden="true" className="h-3.5 w-3.5" /> {milestone.title}
          </p>
          <span className="flex gap-1">
            <Button
              size="sm"
              variant="outline"
              className="min-h-11 cursor-pointer"
              onClick={() => setMilestoneDraft({ ...milestone })}
            >
              {T.edit}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="min-h-11 cursor-pointer"
              onClick={() => setPendingDelete({ kind: "milestone", id: milestone.id })}
            >
              {T.delete}
            </Button>
          </span>
        </div>
        {milestone.description && (
          <p className="mt-1 text-xs text-muted-foreground">{milestone.description}</p>
        )}
        <div className="mt-2">
          <ItemMeta
            state={state}
            view={view}
            plannedStart={milestone.plannedStart}
            plannedEnd={milestone.plannedEnd}
          />
        </div>
        {outcomes.length > 0 && (
          <ul className="mt-2 space-y-1">
            {outcomes.map((outcome) => (
              <li
                key={outcome.id}
                className="flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <span>
                  {outcome.title}:{" "}
                  {T.outcomeLine(
                    outcome.actualValue,
                    outcome.targetValue,
                    outcome.unit,
                    Math.round(outcomeProgress(outcome)),
                  )}
                </span>
                <span className="flex gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="min-h-11 cursor-pointer"
                    onClick={() => setOutcomeDraft({ ...outcome })}
                  >
                    {T.edit}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="min-h-11 cursor-pointer"
                    onClick={() => setPendingDelete({ kind: "outcome", id: outcome.id })}
                  >
                    {T.delete}
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}
        {history.length > 0 && (
          <details className="mt-2">
            <summary className="cursor-pointer text-xs font-medium">{T.historyTitle}</summary>
            <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
              {history.map((event) => (
                <li key={event.id}>
                  {event.at ? new Date(event.at).toLocaleString() : T.noDate} ·{" "}
                  {STRINGS.history.kinds[event.kind]}
                  {event.changedFields.length > 0 ? ` (${event.changedFields.join(", ")})` : ""}
                </li>
              ))}
            </ul>
          </details>
        )}
      </li>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">{T.title}</h2>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{T.description}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            className="min-h-11 cursor-pointer"
            onClick={() => setInitiativeDraft(createInitiative(now()))}
          >
            <Plus aria-hidden="true" className="h-4 w-4" /> {T.addInitiative}
          </Button>
          <Button
            variant="outline"
            className="min-h-11 cursor-pointer"
            onClick={() => setMilestoneDraft(createMilestone(null, now()))}
          >
            <Plus aria-hidden="true" className="h-4 w-4" /> {T.addMilestone}
          </Button>
          <Button
            variant="outline"
            className="min-h-11 cursor-pointer"
            onClick={() => setOutcomeDraft(createExpectedOutcome(null, null, now()))}
          >
            <Plus aria-hidden="true" className="h-4 w-4" /> {T.addOutcome}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <SummaryPill label={T.summaryInProgress} value={countStatus("in-progress")} />
        <SummaryPill label={T.summaryDelayed} value={countStatus("delayed")} />
        <SummaryPill label={T.summaryBlocked} value={countStatus("blocked")} />
        <SummaryPill label={T.summaryCompleted} value={countStatus("completed")} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Target aria-hidden="true" className="h-4 w-4" /> {T.objectivesTitle}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {state.profile.objectives.length === 0 ? (
            <p className="text-xs text-muted-foreground">{T.objectivesEmpty}</p>
          ) : (
            <ul className="space-y-2">
              {state.profile.objectives.map((objective) => {
                const rollup = objectiveProgress(state, objective.id, today);
                return (
                  <li key={objective.id} className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">{objective.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {T.objectiveLine(rollup.initiatives, pct(rollup.progress))}
                    </span>
                    <Progress value={rollup.progress ?? 0} className="h-2 w-32" />
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {timeline.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Map aria-hidden="true" className="h-4 w-4" /> {T.timelineTitle}
            </CardTitle>
            <CardDescription>{T.timelineDescription}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {timeline.map((row) => (
              <div
                key={`${row.kind}-${row.id}`}
                className="grid grid-cols-[minmax(120px,220px)_1fr] items-center gap-3"
              >
                <span
                  className={`truncate text-xs ${row.kind === "milestone" ? "pl-4 text-muted-foreground" : "font-medium"}`}
                >
                  {row.title}
                </span>
                <span className="relative h-5 rounded bg-muted/50">
                  {(row.plannedStart || row.plannedEnd) && (
                    <span
                      className="absolute top-1 h-3 rounded bg-primary/60"
                      style={barStyle(row.plannedStart, row.plannedEnd)}
                      title={`${row.plannedStart} → ${row.plannedEnd} · ${T.statuses[row.view.status]}`}
                    />
                  )}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {initiativeDraft && (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-4">
            <div className="space-y-1">
              <Label>{T.fields.title}</Label>
              <Input
                value={initiativeDraft.title}
                onChange={(e) => setInitiativeDraft({ ...initiativeDraft, title: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>{T.fields.description}</Label>
              <Textarea
                value={initiativeDraft.description}
                onChange={(e) =>
                  setInitiativeDraft({ ...initiativeDraft, description: e.target.value })
                }
              />
            </div>
            <MultiSelect
              label={T.fields.objectives}
              options={state.profile.objectives.map((o) => ({ id: o.id, label: o.title }))}
              value={initiativeDraft.objectiveIds}
              onChange={(objectiveIds) => setInitiativeDraft({ ...initiativeDraft, objectiveIds })}
            />
            <MultiSelect
              label={T.fields.pillars}
              options={state.productPillars.map((p) => ({ id: p.id, label: p.name }))}
              value={initiativeDraft.productPillarIds}
              onChange={(productPillarIds) =>
                setInitiativeDraft({ ...initiativeDraft, productPillarIds })
              }
            />
            <MultiSelect
              label={T.fields.products}
              options={state.products.map((p) => ({ id: p.id, label: p.name }))}
              value={initiativeDraft.productIds}
              onChange={(productIds) => setInitiativeDraft({ ...initiativeDraft, productIds })}
            />
            <MultiSelect
              label={T.fields.activities}
              options={state.activities.map((a) => ({ id: a.id, label: a.name }))}
              value={initiativeDraft.activityIds}
              onChange={(activityIds) => setInitiativeDraft({ ...initiativeDraft, activityIds })}
            />
            <MultiSelect
              label={T.fields.improvements}
              options={state.improvements.map((a) => ({ id: a.id, label: a.title }))}
              value={initiativeDraft.improvementIds}
              onChange={(improvementIds) =>
                setInitiativeDraft({ ...initiativeDraft, improvementIds })
              }
            />
            <DateFields
              draft={initiativeDraft}
              patch={(patch) => setInitiativeDraft({ ...initiativeDraft, ...patch })}
            />
            <div className="flex gap-2">
              <Button className="min-h-11 cursor-pointer" onClick={saveInitiative}>
                {T.save}
              </Button>
              <Button
                variant="outline"
                className="min-h-11 cursor-pointer"
                onClick={() => setInitiativeDraft(null)}
              >
                {T.cancel}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {milestoneDraft && (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-4">
            <div className="space-y-1">
              <Label>{T.fields.title}</Label>
              <Input
                value={milestoneDraft.title}
                onChange={(e) => setMilestoneDraft({ ...milestoneDraft, title: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>{T.fields.description}</Label>
              <Textarea
                value={milestoneDraft.description}
                onChange={(e) =>
                  setMilestoneDraft({ ...milestoneDraft, description: e.target.value })
                }
              />
            </div>
            <div className="space-y-1">
              <Label>{T.fields.initiative}</Label>
              <select
                className={selectClass}
                value={milestoneDraft.initiativeId ?? ""}
                onChange={(e) =>
                  setMilestoneDraft({ ...milestoneDraft, initiativeId: e.target.value || null })
                }
              >
                <option value="">{T.fields.none}</option>
                {state.roadmapInitiatives.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.title}
                  </option>
                ))}
              </select>
            </div>
            <MultiSelect
              label={T.fields.activities}
              options={state.activities.map((a) => ({ id: a.id, label: a.name }))}
              value={milestoneDraft.activityIds}
              onChange={(activityIds) => setMilestoneDraft({ ...milestoneDraft, activityIds })}
            />
            <MultiSelect
              label={T.fields.improvements}
              options={state.improvements.map((a) => ({ id: a.id, label: a.title }))}
              value={milestoneDraft.improvementIds}
              onChange={(improvementIds) =>
                setMilestoneDraft({ ...milestoneDraft, improvementIds })
              }
            />
            <MultiSelect
              label={T.fields.dependencies}
              options={state.roadmapMilestones
                .filter((m) => m.id !== milestoneDraft.id)
                .map((m) => ({ id: m.id, label: m.title }))}
              value={milestoneDraft.dependencyMilestoneIds}
              onChange={(dependencyMilestoneIds) =>
                setMilestoneDraft({ ...milestoneDraft, dependencyMilestoneIds })
              }
            />
            <DateFields
              draft={milestoneDraft}
              patch={(patch) => setMilestoneDraft({ ...milestoneDraft, ...patch })}
            />
            <div className="flex gap-2">
              <Button className="min-h-11 cursor-pointer" onClick={saveMilestone}>
                {T.save}
              </Button>
              <Button
                variant="outline"
                className="min-h-11 cursor-pointer"
                onClick={() => setMilestoneDraft(null)}
              >
                {T.cancel}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {outcomeDraft && (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-4">
            <div className="space-y-1">
              <Label>{T.fields.title}</Label>
              <Input
                value={outcomeDraft.title}
                onChange={(e) => setOutcomeDraft({ ...outcomeDraft, title: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>{T.fields.description}</Label>
              <Textarea
                value={outcomeDraft.description}
                onChange={(e) => setOutcomeDraft({ ...outcomeDraft, description: e.target.value })}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>{T.fields.initiative}</Label>
                <select
                  className={selectClass}
                  value={outcomeDraft.initiativeId ?? ""}
                  onChange={(e) =>
                    setOutcomeDraft({ ...outcomeDraft, initiativeId: e.target.value || null })
                  }
                >
                  <option value="">{T.fields.none}</option>
                  {state.roadmapInitiatives.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>{T.fields.milestone}</Label>
                <select
                  className={selectClass}
                  value={outcomeDraft.milestoneId ?? ""}
                  onChange={(e) =>
                    setOutcomeDraft({ ...outcomeDraft, milestoneId: e.target.value || null })
                  }
                >
                  <option value="">{T.fields.none}</option>
                  {state.roadmapMilestones.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>{T.fields.metricName}</Label>
                <Input
                  value={outcomeDraft.metricName}
                  onChange={(e) => setOutcomeDraft({ ...outcomeDraft, metricName: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>{T.fields.unit}</Label>
                <Input
                  value={outcomeDraft.unit}
                  onChange={(e) => setOutcomeDraft({ ...outcomeDraft, unit: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>{T.fields.targetValue}</Label>
                <Input
                  type="number"
                  value={outcomeDraft.targetValue}
                  onChange={(e) =>
                    setOutcomeDraft({ ...outcomeDraft, targetValue: Number(e.target.value) || 0 })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>{T.fields.actualValue}</Label>
                <Input
                  type="number"
                  value={outcomeDraft.actualValue}
                  onChange={(e) =>
                    setOutcomeDraft({ ...outcomeDraft, actualValue: Number(e.target.value) || 0 })
                  }
                />
              </div>
            </div>
            <MultiSelect
              label={T.fields.activities}
              options={state.activities.map((a) => ({ id: a.id, label: a.name }))}
              value={outcomeDraft.activityIds}
              onChange={(activityIds) => setOutcomeDraft({ ...outcomeDraft, activityIds })}
            />
            <div className="flex gap-2">
              <Button className="min-h-11 cursor-pointer" onClick={saveOutcome}>
                {T.save}
              </Button>
              <Button
                variant="outline"
                className="min-h-11 cursor-pointer"
                onClick={() => setOutcomeDraft(null)}
              >
                {T.cancel}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {state.roadmapInitiatives.length === 0 && state.roadmapMilestones.length === 0 ? (
        <EmptyState icon={<Map className="h-6 w-6" />} title={T.title} description={T.empty} />
      ) : (
        <div className="space-y-4">
          {state.roadmapInitiatives.map((initiative) => {
            const view = initiativeView(state, initiative, today);
            const milestones = state.roadmapMilestones.filter(
              (m) => m.initiativeId === initiative.id,
            );
            const outcomes = state.expectedOutcomes.filter(
              (o) => o.initiativeId === initiative.id && o.milestoneId === null,
            );
            const history = roadmapHistory(state, initiative.id).slice(
              0,
              ROADMAP_UI.historyRenderLimit,
            );
            return (
              <Card key={initiative.id}>
                <CardHeader>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">{initiative.title}</CardTitle>
                      {initiative.description && (
                        <CardDescription>{initiative.description}</CardDescription>
                      )}
                    </div>
                    <span className="flex gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        className="min-h-11 cursor-pointer"
                        onClick={() => setInitiativeDraft({ ...initiative })}
                      >
                        {T.edit}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="min-h-11 cursor-pointer"
                        onClick={() => setPendingDelete({ kind: "initiative", id: initiative.id })}
                      >
                        {T.delete}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="min-h-11 cursor-pointer"
                        onClick={() => setMilestoneDraft(createMilestone(initiative.id, now()))}
                      >
                        {T.addMilestone}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="min-h-11 cursor-pointer"
                        onClick={() =>
                          setOutcomeDraft(createExpectedOutcome(initiative.id, null, now()))
                        }
                      >
                        {T.addOutcome}
                      </Button>
                    </span>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-xs text-muted-foreground">
                    {T.chainLine(
                      initiative.objectiveIds
                        .map((id) => nameOf(state.profile.objectives, id))
                        .join(", ") || T.noDate,
                      initiative.productPillarIds
                        .map((id) => nameOf(state.productPillars, id))
                        .join(", ") || T.noDate,
                      initiative.productIds.map((id) => nameOf(state.products, id)).join(", ") ||
                        T.noDate,
                    )}
                  </p>
                  <ItemMeta
                    state={state}
                    view={view}
                    plannedStart={initiative.plannedStart}
                    plannedEnd={initiative.plannedEnd}
                  />
                  {outcomes.length > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold">{T.outcomesTitle}</h3>
                      <ul className="mt-1 space-y-1">
                        {outcomes.map((outcome) => (
                          <li
                            key={outcome.id}
                            className="flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <span>
                              {outcome.title}:{" "}
                              {T.outcomeLine(
                                outcome.actualValue,
                                outcome.targetValue,
                                outcome.unit,
                                Math.round(outcomeProgress(outcome)),
                              )}
                            </span>
                            <span className="flex gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                className="min-h-11 cursor-pointer"
                                onClick={() => setOutcomeDraft({ ...outcome })}
                              >
                                {T.edit}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="min-h-11 cursor-pointer"
                                onClick={() =>
                                  setPendingDelete({ kind: "outcome", id: outcome.id })
                                }
                              >
                                {T.delete}
                              </Button>
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div>
                    <h3 className="text-xs font-semibold">{T.milestonesTitle}</h3>
                    {milestones.length === 0 ? (
                      <p className="mt-1 text-xs text-muted-foreground">{T.emptyMilestones}</p>
                    ) : (
                      <ul className="mt-2 space-y-2">{milestones.map(renderMilestone)}</ul>
                    )}
                  </div>
                  {history.length > 0 && (
                    <details>
                      <summary className="cursor-pointer text-xs font-medium">
                        {T.historyTitle}
                      </summary>
                      <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
                        {history.map((event) => (
                          <li key={event.id}>
                            {event.at ? new Date(event.at).toLocaleString() : T.noDate} ·{" "}
                            {STRINGS.history.kinds[event.kind]}
                            {event.changedFields.length > 0
                              ? ` (${event.changedFields.join(", ")})`
                              : ""}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </CardContent>
              </Card>
            );
          })}
          {state.roadmapMilestones.some((m) => m.initiativeId === null) && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">{T.milestonesTitle}</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-2">
                  {state.roadmapMilestones
                    .filter((m) => m.initiativeId === null)
                    .map(renderMilestone)}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={T.deleteTitle}
        description={T.deleteDescription}
        confirmLabel={T.delete}
        cancelLabel={T.cancel}
        onConfirm={() => {
          if (!pendingDelete) return;
          if (pendingDelete.kind === "initiative") onDeleteInitiative(pendingDelete.id);
          else if (pendingDelete.kind === "milestone") onDeleteMilestone(pendingDelete.id);
          else onDeleteOutcome(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </div>
  );
}
