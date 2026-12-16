import { useState } from "react";
import { Camera, Pencil, Plus, TrendingUp, Trash2 } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  DOCUMENTATION_LAYOUT,
  IMPROVEMENT_PRIORITIES,
  IMPROVEMENT_SOURCE_KINDS,
  IMPROVEMENT_STATUSES,
  type ImprovementPriority,
  type ImprovementSourceKind,
  type ImprovementStatus,
} from "../../../config/app-config";
import { STRINGS } from "../../../config/i18n-en";
import { WASTE_LABELS } from "../constants";
import { FIVE_S_SECTION_KEYS, type FiveSSectionKey } from "../five-s-types";
import { formatMoney, getRoleName, round2 } from "../helpers";
import {
  captureImprovementAfter,
  compareImprovementMetrics,
  createImprovement,
  improvementSummary,
  isImprovementOverdue,
  sortImprovements,
  updateImprovement,
  validateImprovementInput,
} from "../improvements";
import type { AppState, ImprovementAction } from "../types";
import { ConfirmDialog } from "./confirm-dialog";

const T = STRINGS.improvements;

/** Source label shown wherever an action is tracked (5S, activity). */
function improvementSourceLabel(state: AppState, action: ImprovementAction): string {
  const kind = T.sourceKinds[action.sourceKind];
  const activity = state.activities.find((item) => item.id === action.sourceActivityId);
  if (activity) return T.sourceLine(kind, activity.name);
  if (action.sourceActivityNameSnapshot) {
    return T.sourceLine(kind, T.sourceDeleted(action.sourceActivityNameSnapshot));
  }
  if (action.wasteKey) return T.sourceLine(kind, WASTE_LABELS[action.wasteKey]);
  return kind;
}

function metricValue(state: AppState, metric: string, value: number | null): string {
  if (value === null) return "—";
  if (metric === "cost") return formatMoney(round2(value), state.settings.currency);
  return String(round2(value));
}

/** Before/after metric comparison from the captured snapshots. */
function ImprovementMetrics({ state, action }: { state: AppState; action: ImprovementAction }) {
  if (!action.metricsBefore && !action.metricsAfter) {
    return <p className="text-xs text-muted-foreground">{T.metricsNone}</p>;
  }
  const rows = compareImprovementMetrics(action).filter(
    (row) => row.before !== null || row.after !== null,
  );
  return (
    <div className="space-y-1 text-xs">
      <p className="font-medium">{T.metricsTitle}</p>
      {rows.map((row) => (
        <p
          key={row.metric}
          className={
            row.improved === true
              ? "text-[--success]"
              : row.improved === false && row.delta !== 0
                ? "text-destructive"
                : "text-muted-foreground"
          }
        >
          {T.metricRow(
            T.metricLabels[row.metric],
            metricValue(state, row.metric, row.before),
            metricValue(state, row.metric, row.after),
            row.delta === null ? "—" : `${row.delta > 0 ? "+" : ""}${round2(row.delta)}`,
          )}
        </p>
      ))}
      {!action.metricsAfter && <p className="text-muted-foreground">{T.metricsAfterNone}</p>}
    </div>
  );
}

const selectClass =
  "min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";

/**
 * Create/edit dialog for one Improvement Action. The draft is a full
 * action (factories prefill source/problem/title); saving goes
 * through the domain update so completion stamping and after-metric
 * capture happen in exactly one place.
 */
export function ImprovementDialog({
  state,
  draft,
  isNew,
  onClose,
  onSave,
}: {
  state: AppState;
  draft: ImprovementAction | null;
  isNew: boolean;
  onClose: () => void;
  onSave: (action: ImprovementAction, isNew: boolean) => void;
}) {
  const [form, setForm] = useState<ImprovementAction | null>(null);
  const current = form && draft && form.id === draft.id ? form : draft;
  if (!draft || !current) return null;
  const set = (patch: Partial<ImprovementAction>) => setForm({ ...current, ...patch });
  const errors = validateImprovementInput(current);
  const sourceActivity =
    state.activities.find((item) => item.id === current.sourceActivityId) ?? null;

  const save = () => {
    if (errors.length > 0) return;
    const now = new Date().toISOString();
    const saved = isNew
      ? updateImprovement({ ...current, createdAt: now }, {}, now, sourceActivity)
      : updateImprovement(
          state.improvements.find((item) => item.id === current.id) ?? current,
          current,
          now,
          sourceActivity,
        );
    setForm(null);
    onSave(saved, isNew);
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          setForm(null);
          onClose();
        }
      }}
    >
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isNew ? T.create : T.edit}</DialogTitle>
          <DialogDescription>{improvementSourceLabel(state, current)}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="improvement-title">{T.fields.title}</Label>
            <Input
              id="improvement-title"
              value={current.title}
              placeholder={T.fields.titlePlaceholder}
              onChange={(event) => set({ title: event.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="improvement-source-kind">{T.fields.sourceKind}</Label>
            <select
              id="improvement-source-kind"
              className={selectClass}
              value={current.sourceKind}
              onChange={(event) => set({ sourceKind: event.target.value as ImprovementSourceKind })}
            >
              {IMPROVEMENT_SOURCE_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {T.sourceKinds[kind]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="improvement-source-activity">{T.fields.sourceActivity}</Label>
            <select
              id="improvement-source-activity"
              className={selectClass}
              value={current.sourceActivityId ?? ""}
              onChange={(event) => {
                const activity =
                  state.activities.find((item) => item.id === event.target.value) ?? null;
                set({
                  sourceActivityId: activity?.id ?? null,
                  sourceActivityNameSnapshot: activity?.name ?? current.sourceActivityNameSnapshot,
                });
              }}
            >
              <option value="">{T.fields.noSourceActivity}</option>
              {state.activities.map((activity) => (
                <option key={activity.id} value={activity.id}>
                  {activity.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="improvement-problem">{T.fields.problem}</Label>
            <Textarea
              id="improvement-problem"
              rows={DOCUMENTATION_LAYOUT.shortRows}
              value={current.problem}
              placeholder={T.fields.problemPlaceholder}
              onChange={(event) => set({ problem: event.target.value })}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="improvement-root-cause">{T.fields.rootCause}</Label>
            <Textarea
              id="improvement-root-cause"
              rows={DOCUMENTATION_LAYOUT.shortRows}
              value={current.rootCause}
              placeholder={T.fields.rootCausePlaceholder}
              onChange={(event) => set({ rootCause: event.target.value })}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="improvement-objective">{T.fields.objective}</Label>
            <Textarea
              id="improvement-objective"
              rows={DOCUMENTATION_LAYOUT.shortRows}
              value={current.objective}
              placeholder={T.fields.objectivePlaceholder}
              onChange={(event) => set({ objective: event.target.value })}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="improvement-action">{T.fields.proposedAction}</Label>
            <Textarea
              id="improvement-action"
              rows={DOCUMENTATION_LAYOUT.shortRows}
              value={current.proposedAction}
              placeholder={T.fields.proposedActionPlaceholder}
              onChange={(event) => set({ proposedAction: event.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="improvement-owner-role">{T.fields.ownerRole}</Label>
            <select
              id="improvement-owner-role"
              className={selectClass}
              value={current.ownerRoleId ?? ""}
              onChange={(event) => set({ ownerRoleId: event.target.value || null })}
            >
              <option value="">{T.fields.noOwnerRole}</option>
              {state.roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="improvement-owner-name">{T.fields.ownerName}</Label>
            <Input
              id="improvement-owner-name"
              value={current.ownerName}
              placeholder={T.fields.ownerNamePlaceholder}
              onChange={(event) => set({ ownerName: event.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="improvement-priority">{T.fields.priority}</Label>
            <select
              id="improvement-priority"
              className={selectClass}
              value={current.priority}
              onChange={(event) => set({ priority: event.target.value as ImprovementPriority })}
            >
              {IMPROVEMENT_PRIORITIES.map((priority) => (
                <option key={priority} value={priority}>
                  {T.priorities[priority]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="improvement-status">{T.fields.status}</Label>
            <select
              id="improvement-status"
              className={selectClass}
              value={current.status}
              onChange={(event) => set({ status: event.target.value as ImprovementStatus })}
            >
              {IMPROVEMENT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {T.statuses[status]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="improvement-target">{T.fields.targetDate}</Label>
            <Input
              id="improvement-target"
              type="date"
              value={current.targetDate}
              onChange={(event) => set({ targetDate: event.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="improvement-section">{T.fields.fiveSSection}</Label>
            <select
              id="improvement-section"
              className={selectClass}
              value={current.fiveSSection ?? ""}
              onChange={(event) =>
                set({
                  fiveSSection: (event.target.value || null) as FiveSSectionKey | null,
                })
              }
            >
              <option value="">{T.fields.noFiveSSection}</option>
              {FIVE_S_SECTION_KEYS.map((section) => (
                <option key={section} value={section}>
                  {STRINGS.fiveS.sections[section]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="improvement-expected">{T.fields.expectedImpact}</Label>
            <Textarea
              id="improvement-expected"
              rows={DOCUMENTATION_LAYOUT.shortRows}
              value={current.expectedImpact}
              placeholder={T.fields.expectedImpactPlaceholder}
              onChange={(event) => set({ expectedImpact: event.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="improvement-actual">{T.fields.actualImpact}</Label>
            <Textarea
              id="improvement-actual"
              rows={DOCUMENTATION_LAYOUT.shortRows}
              value={current.actualImpact}
              placeholder={T.fields.actualImpactPlaceholder}
              onChange={(event) => set({ actualImpact: event.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <ImprovementMetrics state={state} action={current} />
          </div>
          {errors.length > 0 && (
            <ul className="space-y-1 text-xs text-destructive sm:col-span-2" role="alert">
              {errors.includes("title-required") && <li>{T.validationTitleRequired}</li>}
              {errors.includes("problem-required") && <li>{T.validationProblemRequired}</li>}
              {errors.includes("action-required") && <li>{T.validationActionRequired}</li>}
            </ul>
          )}
        </div>
        <DialogFooter>
          <Button
            variant="ghost"
            className="min-h-11 cursor-pointer"
            onClick={() => {
              setForm(null);
              onClose();
            }}
          >
            {STRINGS.common.cancel}
          </Button>
          <Button className="min-h-11 cursor-pointer" disabled={errors.length > 0} onClick={save}>
            {T.fields.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Improvement Actions list + tracking, shared by the 5S tab (all
 * actions, with source shown) and the activity editor (this
 * activity's actions). Both edit the same planner records through
 * `update` — tracking from either place is tracking the same data.
 */
export function ImprovementsPanel({
  state,
  update,
  activityId,
  compact = false,
}: {
  state: AppState;
  update: (patch: Partial<AppState>, successMessage?: string) => boolean;
  /** When set, only this activity's actions show and new ones link to it. */
  activityId?: string;
  compact?: boolean;
}) {
  const [draft, setDraft] = useState<ImprovementAction | null>(null);
  const [draftIsNew, setDraftIsNew] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<ImprovementAction | null>(null);
  const actions = sortImprovements(
    activityId
      ? state.improvements.filter((action) => action.sourceActivityId === activityId)
      : state.improvements,
  );
  const summary = improvementSummary(actions);
  const activity = activityId
    ? (state.activities.find((item) => item.id === activityId) ?? null)
    : null;

  const save = (action: ImprovementAction, isNew: boolean) => {
    update(
      {
        improvements: isNew
          ? [...state.improvements, action]
          : state.improvements.map((item) => (item.id === action.id ? action : item)),
      },
      isNew ? T.created : T.saved,
    );
    setDraft(null);
  };

  const create = () => {
    const now = new Date().toISOString();
    setDraft(
      createImprovement(
        {
          title: activity ? T.defaultTitles.activity(activity.name) : T.defaultTitles.manual,
          sourceKind: activity ? "activity" : "manual",
          sourceActivity: activity,
          problem: activity ? T.activityProblem(activity.name) : "",
        },
        now,
      ),
    );
    setDraftIsNew(true);
  };

  const list = (
    <>
      {!compact && (
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>
            {T.summaryTotal}: <strong className="text-foreground">{summary.total}</strong>
          </span>
          <span>
            {T.summaryOpen}: <strong className="text-foreground">{summary.open}</strong>
          </span>
          <span>
            {T.summaryDone}: <strong className="text-foreground">{summary.done}</strong>
          </span>
          <span className={summary.overdue > 0 ? "font-medium text-destructive" : undefined}>
            {T.summaryOverdue}: {summary.overdue}
          </span>
        </p>
      )}
      {actions.length === 0 ? (
        <p className="text-xs text-muted-foreground">{activityId ? T.emptyForActivity : T.empty}</p>
      ) : (
        <ul className="space-y-2">
          {actions.map((action) => {
            const owner =
              action.ownerName ||
              (action.ownerRoleId ? getRoleName(state.roles, action.ownerRoleId) : "");
            const sourceActivity =
              state.activities.find((item) => item.id === action.sourceActivityId) ?? null;
            return (
              <li
                key={action.id}
                className="rounded-xl border border-border/80 bg-card p-3 shadow-[var(--shadow-soft)]"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{action.title}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {improvementSourceLabel(state, action)}
                      {action.fiveSSection
                        ? ` · ${STRINGS.fiveS.sections[action.fiveSSection]}`
                        : ""}
                    </p>
                  </div>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="outline">{T.statuses[action.status]}</Badge>
                    <Badge variant="outline">{T.priorities[action.priority]}</Badge>
                    {isImprovementOverdue(action) && (
                      <Badge variant="destructive">{T.overdue}</Badge>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="min-h-10 cursor-pointer"
                      aria-label={T.edit}
                      onClick={() => {
                        setDraft(structuredClone(action));
                        setDraftIsNew(false);
                      }}
                    >
                      <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="min-h-10 cursor-pointer text-destructive"
                      aria-label={T.delete}
                      onClick={() => setPendingDelete(action)}
                    >
                      <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                    </Button>
                  </span>
                </div>
                <div className="mt-2 space-y-1 text-xs">
                  {action.problem && (
                    <p>
                      <span className="font-medium">{T.problemLabel}: </span>
                      {action.problem}
                    </p>
                  )}
                  {action.rootCause && (
                    <p>
                      <span className="font-medium">{T.rootCauseLabel}: </span>
                      {action.rootCause}
                    </p>
                  )}
                  {action.objective && (
                    <p>
                      <span className="font-medium">{T.objectiveLabel}: </span>
                      {action.objective}
                    </p>
                  )}
                  {action.proposedAction && (
                    <p>
                      <span className="font-medium">{T.actionLabel}: </span>
                      {action.proposedAction}
                    </p>
                  )}
                  {action.expectedImpact && (
                    <p className="text-muted-foreground">
                      {T.expectedImpactLabel}: {action.expectedImpact}
                    </p>
                  )}
                  {action.actualImpact && (
                    <p className="text-muted-foreground">
                      {T.actualImpactLabel}: {action.actualImpact}
                    </p>
                  )}
                  <p className="flex flex-wrap gap-x-3 text-muted-foreground">
                    {owner && <span>{T.ownerLine(owner)}</span>}
                    {action.targetDate && <span>{T.targetLine(action.targetDate)}</span>}
                    {action.completedAt && (
                      <span>{T.completedLine(action.completedAt.slice(0, 10))}</span>
                    )}
                  </p>
                  <ImprovementMetrics state={state} action={action} />
                  {sourceActivity && !action.metricsAfter && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="min-h-10 cursor-pointer"
                      onClick={() =>
                        update(
                          {
                            improvements: state.improvements.map((item) =>
                              item.id === action.id
                                ? captureImprovementAfter(
                                    item,
                                    sourceActivity,
                                    new Date().toISOString(),
                                  )
                                : item,
                            ),
                          },
                          T.saved,
                        )
                      }
                    >
                      <Camera aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                      {T.captureAfter}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <ImprovementDialog
        state={state}
        draft={draft}
        isNew={draftIsNew}
        onClose={() => setDraft(null)}
        onSave={save}
      />
      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={T.deleteTitle}
        description={pendingDelete ? T.deleteDescription(pendingDelete.title) : ""}
        confirmLabel={T.delete}
        cancelLabel={STRINGS.common.cancel}
        onConfirm={() => {
          if (pendingDelete) {
            update(
              {
                improvements: state.improvements.filter((item) => item.id !== pendingDelete.id),
              },
              T.removed,
            );
          }
          setPendingDelete(null);
        }}
      />
    </>
  );

  if (compact) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">{T.description}</p>
          <Button size="sm" className="min-h-10 cursor-pointer" onClick={create}>
            <Plus aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
            {activity ? T.createFromActivity : T.create}
          </Button>
        </div>
        {list}
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp aria-hidden="true" className="h-4 w-4 text-primary" />
              {T.panelTitle}
            </CardTitle>
            <CardDescription>{T.description}</CardDescription>
          </div>
          <Button className="min-h-11 cursor-pointer" onClick={create}>
            <Plus aria-hidden="true" className="mr-1.5 h-4 w-4" />
            {T.create}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">{list}</CardContent>
    </Card>
  );
}
