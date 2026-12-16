import { useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BriefcaseBusiness,
  CircleDot,
  Plus,
  ShieldCheck,
  Trash2,
  Users2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  RESPONSIBILITY_META,
  SUBTASK_STATUS_META,
  WASTE_LABELS,
  warningStyles,
} from "../constants";
import {
  ACTIVITY_EDITOR_SECTIONS,
  DOCUMENTATION_LAYOUT,
  FLOW_STEP_KINDS,
  MEASUREMENT_PERIODS,
  METRIC_LIMITS,
  type ActivityEditorSection,
} from "../../../config/app-config";
import { STRINGS } from "../../../config/i18n-en";
import { deleteActivity, deleteSubtask } from "../deletions";
import { raciIssues, subtaskCompletion } from "../domain";
import { createFlowStep, createSop } from "../documentation";
import { FIVE_S_SECTION_KEYS, type FiveSState } from "../five-s-types";
import { uid } from "../helpers";
import { hasValidationErrors, validateActivity } from "../validation";
import { ConfirmDialog } from "./confirm-dialog";
import { ImprovementDialog, ImprovementsPanel } from "./improvements-panel";
import { TimelineList } from "./history-tab";
import { activityHistory } from "../history";
import { improvementFromWaste } from "../improvements";
import type { ImprovementAction } from "../types";
import type {
  Activity,
  ActivityFlowStep,
  AppState,
  FlowStepKind,
  ResponsibilityLevel,
  Sop,
  Subtask,
  SubtaskStatus,
  WarningLevel,
  WasteKey,
} from "../types";

export function ActivityModal({
  activity,
  state,
  fiveSState,
  fiveSUnavailable,
  onClose,
  onSave,
  onDelete,
  onOpenRole,
  updatePlanner,
}: {
  activity: Activity;
  state: AppState;
  /** Improvement Actions commit immediately (M16), draft untouched. */
  updatePlanner: (patch: Partial<AppState>, successMessage?: string) => boolean;
  fiveSState: FiveSState;
  fiveSUnavailable: boolean;
  onClose: () => void;
  /** Saves the activity plus any SOPs created/linked in the editor. */
  onSave: (a: Activity, sops: Sop[]) => void;
  onDelete: (id: string) => void;
  /** Navigate to a role's central documentation, keeping this draft. */
  onOpenRole: (roleId: string, draft: Activity) => void;
}) {
  const [a, setA] = useState<Activity>(activity);
  // SOP records as edited here (creation); links live on the activity.
  const [sops, setSops] = useState<Sop[]>(state.sops);
  const [newSopTitle, setNewSopTitle] = useState("");
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [pendingSubtaskId, setPendingSubtaskId] = useState<string | null>(null);
  const [wasteDraft, setWasteDraft] = useState<ImprovementAction | null>(null);
  const errors = validateActivity(a);
  const saveBlocked = hasValidationErrors(errors);
  const pendingSubtask = a.subtasks.find((subtask) => subtask.id === pendingSubtaskId);
  // Preview centralized deletions so the warnings state the full impact,
  // including linked 5S tasks that will be kept but unlinked.
  const activityImpact = deleteActivity({ planner: state, fiveS: fiveSState }, a.id).impact;
  const subtaskImpact = pendingSubtaskId
    ? deleteSubtask({ planner: state, fiveS: fiveSState }, a.id, pendingSubtaskId).impact
    : null;

  const toggleWaste = (waste: WasteKey) =>
    setA((current) => ({
      ...current,
      wastes: current.wastes.includes(waste)
        ? current.wastes.filter((item) => item !== waste)
        : [...current.wastes, waste],
    }));

  const toggleValueLink = (field: "customerOutcomeIds" | "productPillarIds", id: string) =>
    setA((current) => ({
      ...current,
      [field]: current[field].includes(id)
        ? current[field].filter((item) => item !== id)
        : [...current[field], id],
    }));

  const toggleFlow = (id: string) =>
    setA((current) => ({
      ...current,
      flow: current.flow.includes(id)
        ? current.flow.filter((item) => item !== id)
        : [...current.flow, id],
    }));

  const updateRoleAssignment = (roleId: string, enabled: boolean) =>
    setA((current) => ({
      ...current,
      roles: enabled
        ? [...current.roles, { roleId, responsibility: "responsible" }]
        : current.roles.filter((assignment) => assignment.roleId !== roleId),
    }));

  const updateResponsibility = (roleId: string, responsibility: ResponsibilityLevel) =>
    setA((current) => ({
      ...current,
      roles: current.roles.map((assignment) =>
        assignment.roleId === roleId ? { ...assignment, responsibility } : assignment,
      ),
    }));

  const addSubtask = () =>
    setA((current) => ({
      ...current,
      subtasks: [
        ...current.subtasks,
        {
          id: uid(),
          title: "",
          ownerRoleId: current.roles[0]?.roleId ?? null,
          status: "planned",
          expectedOutput: "",
          notes: "",
        },
      ],
    }));

  const updateSubtask = (id: string, patch: Partial<Subtask>) =>
    setA((current) => ({
      ...current,
      subtasks: current.subtasks.map((subtask) =>
        subtask.id === id ? { ...subtask, ...patch } : subtask,
      ),
    }));

  const removeSubtask = (id: string) =>
    setA((current) => ({
      ...current,
      subtasks: current.subtasks.filter((subtask) => subtask.id !== id),
    }));

  const toggleSop = (id: string) =>
    setA((current) => ({
      ...current,
      sopIds: current.sopIds.includes(id)
        ? current.sopIds.filter((item) => item !== id)
        : [...current.sopIds, id],
    }));

  const addSop = () => {
    const title = newSopTitle.trim();
    if (!title) return;
    const sop = createSop(uid(), title);
    setSops((current) => [...current, sop]);
    setA((current) => ({ ...current, sopIds: [...current.sopIds, sop.id] }));
    setNewSopTitle("");
  };

  const updateFlowStep = (id: string, patch: Partial<ActivityFlowStep>) =>
    setA((current) => ({
      ...current,
      flowSteps: current.flowSteps.map((step) => (step.id === id ? { ...step, ...patch } : step)),
    }));

  const moveFlowStep = (index: number, direction: -1 | 1) =>
    setA((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.flowSteps.length) return current;
      const flowSteps = [...current.flowSteps];
      const [moved] = flowSteps.splice(index, 1);
      flowSteps.splice(target, 0, moved);
      return { ...current, flowSteps };
    });

  const toggleFlowStepDependency = (step: ActivityFlowStep, activityId: string) =>
    updateFlowStep(step.id, {
      dependencyActivityIds: step.dependencyActivityIds.includes(activityId)
        ? step.dependencyActivityIds.filter((item) => item !== activityId)
        : [...step.dependencyActivityIds, activityId],
    });

  // Real linked work: 5S tasks sourced from this activity (M13).
  // Improvement Actions (M16) have their own section below.
  const linkedWork = FIVE_S_SECTION_KEYS.flatMap((key) =>
    fiveSState[key].filter((task) => task.sourceActivityId === a.id),
  );

  const scrollToSection = (section: ActivityEditorSection) => {
    document
      .getElementById(`activity-section-${section}`)
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const roleIdsInUse = new Set(a.roles.map((assignment) => assignment.roleId));
  const raci = raciIssues(a);
  const completion = subtaskCompletion(a);
  const currency = state.settings.currency;
  const nullableNumber = (value: string) => (value.trim() === "" ? null : Number(value));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-4xl flex-col gap-0 overflow-hidden p-0 sm:max-h-[calc(100dvh-2rem)] sm:w-full">
        <DialogHeader className="shrink-0 px-4 pt-4 sm:px-6 sm:pt-6">
          <DialogTitle className="flex items-center gap-2">
            <CircleDot aria-hidden="true" className="h-4 w-4 text-primary" />
            {STRINGS.activityEditor.title}
          </DialogTitle>
          <DialogDescription>{STRINGS.activityEditor.description}</DialogDescription>
        </DialogHeader>

        <nav
          aria-label={STRINGS.activityEditor.sectionsLabel}
          className="flex shrink-0 gap-1.5 overflow-x-auto px-4 py-3 sm:px-6"
        >
          {ACTIVITY_EDITOR_SECTIONS.map((section) => (
            <Button
              key={section}
              type="button"
              variant="outline"
              size="sm"
              className="min-h-9 shrink-0"
              onClick={() => scrollToSection(section)}
            >
              {STRINGS.activityEditor.sections[section]}
            </Button>
          ))}
        </nav>

        <div className="min-h-0 flex-1 space-y-8 overflow-y-auto px-4 pb-6 sm:px-6">
          <section id="activity-section-overview" className="scroll-mt-2 space-y-4">
            <h3 className="text-base font-semibold">
              {STRINGS.activityEditor.sections["overview"]}
            </h3>
            <div className="grid gap-4 lg:grid-cols-[1.3fr_0.7fr]">
              <div className="space-y-2">
                <Label htmlFor="activity-name">{STRINGS.activityEditor.name}</Label>
                <Input
                  id="activity-name"
                  value={a.name}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? "activity-name-error" : undefined}
                  onChange={(e) => setA({ ...a, name: e.target.value })}
                />
                {errors.name && (
                  <p id="activity-name-error" role="alert" className="text-xs text-destructive">
                    {errors.name}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label>{STRINGS.activityEditor.businessLane}</Label>
                <div className="flex min-h-10 items-center rounded-md border border-border px-3 py-2 text-sm">
                  {state.types.find((type) => type.id === a.typeId)?.name ??
                    STRINGS.common.unassigned}
                </div>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="activity-purpose">{STRINGS.activity.purpose}</Label>
                <Textarea
                  id="activity-purpose"
                  value={a.description}
                  onChange={(e) => setA({ ...a, description: e.target.value })}
                  rows={2}
                  placeholder={STRINGS.activity.purposePlaceholder}
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="activity-objective">{STRINGS.activity.objective}</Label>
                <Textarea
                  id="activity-objective"
                  value={a.objective}
                  onChange={(e) => setA({ ...a, objective: e.target.value })}
                  rows={DOCUMENTATION_LAYOUT.shortRows}
                  placeholder={STRINGS.activity.objectivePlaceholder}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="activity-trigger">{STRINGS.activity.trigger}</Label>
                <Textarea
                  id="activity-trigger"
                  value={a.trigger}
                  onChange={(e) => setA({ ...a, trigger: e.target.value })}
                  rows={2}
                  placeholder={STRINGS.activity.triggerPlaceholder}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="activity-expectedOutcome">{STRINGS.activity.expectedOutcome}</Label>
                <Textarea
                  id="activity-expectedOutcome"
                  value={a.expectedOutcome}
                  onChange={(e) => setA({ ...a, expectedOutcome: e.target.value })}
                  rows={2}
                  placeholder={STRINGS.activity.expectedOutcomePlaceholder}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="activity-nextExecutionDate">
                  {STRINGS.activity.nextExecutionDate}
                </Label>
                <Input
                  id="activity-nextExecutionDate"
                  type="date"
                  value={a.nextExecutionDate}
                  onChange={(e) => setA({ ...a, nextExecutionDate: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="activity-reviewDate">{STRINGS.activity.reviewDate}</Label>
                <Input
                  id="activity-reviewDate"
                  type="date"
                  value={a.reviewDate}
                  onChange={(e) => setA({ ...a, reviewDate: e.target.value })}
                />
              </div>
            </div>
          </section>

          <section id="activity-section-inputs-outputs" className="scroll-mt-2 space-y-4">
            <h3 className="text-base font-semibold">
              {STRINGS.activityEditor.sections["inputs-outputs"]}
            </h3>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="activity-inputs">{STRINGS.activity.inputs}</Label>
                <Textarea
                  id="activity-inputs"
                  value={a.inputs}
                  onChange={(e) => setA({ ...a, inputs: e.target.value })}
                  rows={2}
                  placeholder={STRINGS.activity.inputsPlaceholder}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="activity-outputs">{STRINGS.activity.outputs}</Label>
                <Textarea
                  id="activity-outputs"
                  value={a.outputs}
                  onChange={(e) => setA({ ...a, outputs: e.target.value })}
                  rows={2}
                  placeholder={STRINGS.activity.outputsPlaceholder}
                />
              </div>
            </div>
          </section>

          <section id="activity-section-execution" className="scroll-mt-2 space-y-4">
            <h3 className="text-base font-semibold">
              {STRINGS.activityEditor.sections["execution"]}
            </h3>
            <div className="grid gap-4">
              <div className="space-y-2">
                <Label htmlFor="activity-executionSteps">{STRINGS.activity.executionSteps}</Label>
                <Textarea
                  id="activity-executionSteps"
                  value={a.executionSteps}
                  onChange={(e) => setA({ ...a, executionSteps: e.target.value })}
                  rows={2}
                  placeholder={STRINGS.activity.executionStepsPlaceholder}
                />
              </div>
            </div>
            <div className="space-y-3 rounded-xl border border-border p-4">
              <div className="flex items-center gap-2">
                <BriefcaseBusiness className="h-4 w-4 text-primary" />
                <div>
                  <h3 className="text-sm font-semibold">{STRINGS.subtasks.title}</h3>
                  <p className="text-xs text-muted-foreground">{STRINGS.subtasks.subtitle}</p>
                  <p className="mt-1 text-[11px] font-medium">
                    {completion.percent === null
                      ? STRINGS.subtasks.completionNone
                      : STRINGS.subtasks.completion(
                          completion.done,
                          completion.total,
                          completion.percent,
                        )}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {a.subtasks.map((subtask, index) => (
                  <div key={subtask.id} className="rounded-lg border border-border p-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-muted-foreground">
                        {STRINGS.activityEditor.step(index + 1)}
                      </p>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={STRINGS.activityEditor.removeSubtask(subtask.title)}
                        onClick={() =>
                          subtask.title.trim()
                            ? setPendingSubtaskId(subtask.id)
                            : removeSubtask(subtask.id)
                        }
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>

                    <div className="mt-2 space-y-2">
                      <Input
                        id={`subtask-title-${subtask.id}`}
                        value={subtask.title}
                        aria-invalid={Boolean(errors.subtasks?.[subtask.id])}
                        onChange={(e) => updateSubtask(subtask.id, { title: e.target.value })}
                        placeholder={STRINGS.activityEditor.subtaskTitlePlaceholder}
                      />
                      {errors.subtasks?.[subtask.id] && (
                        <p className="text-xs text-destructive">{errors.subtasks[subtask.id]}</p>
                      )}

                      <div className="grid gap-2 md:grid-cols-2">
                        <div className="space-y-1">
                          <Label className="text-[11px]" htmlFor={`subtask-owner-${subtask.id}`}>
                            {STRINGS.subtasks.ownerRole}
                          </Label>
                          <select
                            id={`subtask-owner-${subtask.id}`}
                            value={subtask.ownerRoleId ?? ""}
                            onChange={(e) =>
                              updateSubtask(subtask.id, { ownerRoleId: e.target.value || null })
                            }
                            className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
                          >
                            <option value="">{STRINGS.subtasks.noOwnerRole}</option>
                            {state.roles
                              .filter(
                                (role) => roleIdsInUse.size === 0 || roleIdsInUse.has(role.id),
                              )
                              .map((role) => (
                                <option key={role.id} value={role.id}>
                                  {role.name}
                                </option>
                              ))}
                          </select>
                        </div>

                        <div className="space-y-1">
                          <Label className="text-[11px]">{STRINGS.subtasks.status}</Label>
                          <div className="grid grid-cols-1 gap-1 sm:grid-cols-3">
                            {(Object.keys(SUBTASK_STATUS_META) as SubtaskStatus[]).map((status) => (
                              <button
                                key={status}
                                type="button"
                                aria-pressed={subtask.status === status}
                                onClick={() => updateSubtask(subtask.id, { status })}
                                className={cn(
                                  "min-h-11 rounded-md border px-2 py-2 text-[11px] transition",
                                  subtask.status === status
                                    ? "border-primary bg-primary/8"
                                    : "border-border hover:bg-accent/40",
                                )}
                              >
                                {SUBTASK_STATUS_META[status].label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <Label className="text-[11px]" htmlFor={`subtask-output-${subtask.id}`}>
                          {STRINGS.subtasks.expectedOutput}
                        </Label>
                        <Textarea
                          id={`subtask-output-${subtask.id}`}
                          value={subtask.expectedOutput}
                          onChange={(e) =>
                            updateSubtask(subtask.id, { expectedOutput: e.target.value })
                          }
                          rows={2}
                          placeholder={STRINGS.subtasks.expectedOutputPlaceholder}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]" htmlFor={`subtask-notes-${subtask.id}`}>
                          {STRINGS.subtasks.notes}
                        </Label>
                        <Textarea
                          id={`subtask-notes-${subtask.id}`}
                          value={subtask.notes}
                          onChange={(e) => updateSubtask(subtask.id, { notes: e.target.value })}
                          rows={2}
                          placeholder={STRINGS.subtasks.notesPlaceholder}
                        />
                      </div>
                    </div>
                  </div>
                ))}

                <Button variant="outline" onClick={addSubtask} className="min-h-11 w-full">
                  <Plus aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />{" "}
                  {STRINGS.activityEditor.addSubtask}
                </Button>
              </div>
            </div>
          </section>

          <section id="activity-section-metrics" className="scroll-mt-2 space-y-4">
            <h3 className="text-base font-semibold">
              {STRINGS.activityEditor.sections["metrics"]}
            </h3>
            <div className="space-y-3">
              <div>
                <Label className="text-xs">{STRINGS.metrics.title}</Label>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {STRINGS.metrics.definitions}
                </p>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                <div className="space-y-2">
                  <Label className="text-xs" htmlFor="activity-metric-time">
                    {STRINGS.metrics.time}
                  </Label>
                  <Input
                    id="activity-metric-time"
                    type="number"
                    min={METRIC_LIMITS.time.min}
                    value={a.metrics.time}
                    aria-invalid={Boolean(errors.time)}
                    onChange={(e) =>
                      setA({ ...a, metrics: { ...a.metrics, time: Number(e.target.value) } })
                    }
                  />
                  {errors.time && <p className="text-xs text-destructive">{errors.time}</p>}
                </div>
                <div className="space-y-2">
                  <Label className="text-xs" htmlFor="activity-metric-expectedTime">
                    {STRINGS.metrics.expectedTime}
                  </Label>
                  <Input
                    id="activity-metric-expectedTime"
                    type="number"
                    min={METRIC_LIMITS.expectedTime.min}
                    value={a.metrics.expectedTime ?? ""}
                    placeholder={STRINGS.metrics.expectedTimePlaceholder}
                    aria-invalid={Boolean(errors.expectedTime)}
                    onChange={(e) =>
                      setA({
                        ...a,
                        metrics: { ...a.metrics, expectedTime: nullableNumber(e.target.value) },
                      })
                    }
                  />
                  {errors.expectedTime && (
                    <p className="text-xs text-destructive">{errors.expectedTime}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label className="text-xs" htmlFor="activity-metric-cost">
                    {STRINGS.metrics.cost(currency)}
                  </Label>
                  <Input
                    id="activity-metric-cost"
                    type="number"
                    min={METRIC_LIMITS.cost.min}
                    value={a.metrics.cost}
                    aria-invalid={Boolean(errors.cost)}
                    onChange={(e) =>
                      setA({ ...a, metrics: { ...a.metrics, cost: Number(e.target.value) } })
                    }
                  />
                  {errors.cost && <p className="text-xs text-destructive">{errors.cost}</p>}
                </div>
                <div className="space-y-2">
                  <Label className="text-xs" htmlFor="activity-metric-efficiency">
                    {STRINGS.metrics.efficiency}
                  </Label>
                  <Input
                    id="activity-metric-efficiency"
                    type="number"
                    min={METRIC_LIMITS.efficiency.min}
                    max={METRIC_LIMITS.efficiency.max}
                    value={a.metrics.efficiency}
                    aria-invalid={Boolean(errors.efficiency)}
                    onChange={(e) =>
                      setA({ ...a, metrics: { ...a.metrics, efficiency: Number(e.target.value) } })
                    }
                  />
                  {errors.efficiency && (
                    <p className="text-xs text-destructive">{errors.efficiency}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label className="text-xs" htmlFor="activity-metric-frequency">
                    {STRINGS.metrics.frequency}
                  </Label>
                  <Input
                    id="activity-metric-frequency"
                    type="number"
                    min={METRIC_LIMITS.frequency.min}
                    value={a.metrics.frequency ?? ""}
                    placeholder={STRINGS.metrics.frequencyPlaceholder}
                    aria-invalid={Boolean(errors.frequency)}
                    onChange={(e) =>
                      setA({
                        ...a,
                        metrics: { ...a.metrics, frequency: nullableNumber(e.target.value) },
                      })
                    }
                  />
                  {errors.frequency && (
                    <p className="text-xs text-destructive">{errors.frequency}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label className="text-xs" htmlFor="activity-metric-period">
                    {STRINGS.metrics.measurementPeriod}
                  </Label>
                  <select
                    id="activity-metric-period"
                    value={a.metrics.measurementPeriod}
                    onChange={(e) =>
                      setA({
                        ...a,
                        metrics: {
                          ...a.metrics,
                          measurementPeriod: e.target
                            .value as Activity["metrics"]["measurementPeriod"],
                        },
                      })
                    }
                    className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    {MEASUREMENT_PERIODS.map((period) => (
                      <option key={period} value={period}>
                        {STRINGS.metrics.periods[period]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs">{STRINGS.activity.riskStatus}</Label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {(["green", "yellow", "red"] as WarningLevel[]).map((warning) => {
                  const on = a.warning === warning;
                  const style = warningStyles[warning];
                  return (
                    <button
                      key={warning}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setA({ ...a, warning })}
                      className={cn(
                        "flex min-h-11 items-center justify-center gap-2 rounded-lg border-2 px-3 py-2 text-xs font-medium transition",
                        on ? "border-foreground bg-accent" : "border-border hover:bg-accent/50",
                      )}
                    >
                      <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", style.dot)} />
                      {style.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <Label className="flex items-center gap-1.5 text-xs">
                <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5" />{" "}
                {STRINGS.activityEditor.leanWaste}
              </Label>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(WASTE_LABELS) as WasteKey[]).map((waste) => {
                  const on = a.wastes.includes(waste);
                  return (
                    <button
                      key={waste}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleWaste(waste)}
                      className={cn(
                        "min-h-10 rounded-full border px-3 py-1 text-xs transition",
                        on
                          ? "border-destructive bg-destructive/10 text-destructive"
                          : "border-border hover:bg-accent/50",
                      )}
                    >
                      {WASTE_LABELS[waste]}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <section id="activity-section-roles" className="scroll-mt-2 space-y-4">
            <h3 className="text-base font-semibold">{STRINGS.activityEditor.sections["roles"]}</h3>
            <div>
              <div className="space-y-3 rounded-xl border border-border p-4">
                <div className="flex items-center gap-2">
                  <Users2 className="h-4 w-4 text-primary" />
                  <div>
                    <h3 className="text-sm font-semibold">{STRINGS.raci.title}</h3>
                    <p className="text-xs text-muted-foreground">{STRINGS.raci.subtitle}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {STRINGS.raci.accountableVsResponsible}
                    </p>
                  </div>
                </div>

                {raci.length > 0 && (
                  <div className="space-y-1" role="alert">
                    {raci.map((issue) => (
                      <p
                        key={issue.code}
                        className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs text-destructive"
                      >
                        {issue.code === "missing-accountable" && STRINGS.raci.missingAccountable}
                        {issue.code === "multiple-accountable" &&
                          STRINGS.raci.multipleAccountable(issue.count)}
                        {issue.code === "missing-responsible" && STRINGS.raci.missingResponsible}
                      </p>
                    ))}
                  </div>
                )}
                <div className="space-y-3">
                  {state.roles.length === 0 && (
                    <p className="text-xs text-muted-foreground">
                      {STRINGS.activityEditor.addRolesFirst}
                    </p>
                  )}

                  {state.roles.map((role) => {
                    const assignment = a.roles.find((item) => item.roleId === role.id);
                    return (
                      <div key={role.id} className="rounded-lg border border-border p-3">
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={!!assignment}
                            onChange={(e) => updateRoleAssignment(role.id, e.target.checked)}
                            aria-label={STRINGS.activityEditor.assignRole(role.name)}
                            className="mt-0.5 h-6 w-6 shrink-0 rounded border-border"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <div>
                                <p className="text-sm font-medium">{role.name}</p>
                                <p className="text-xs text-muted-foreground">
                                  {role.purpose.trim() ||
                                    role.summary ||
                                    STRINGS.activityEditor.noRoleSummary}
                                </p>
                                <button
                                  type="button"
                                  className="mt-1 min-h-9 text-xs font-medium text-primary underline-offset-2 hover:underline"
                                  aria-label={STRINGS.activityEditor.openRole(role.name)}
                                  onClick={() => onOpenRole(role.id, a)}
                                >
                                  {STRINGS.activityEditor.openRoleHint}
                                </button>
                              </div>
                              {assignment && (
                                <Badge
                                  variant="secondary"
                                  className={cn(
                                    "border-0 text-[10px]",
                                    RESPONSIBILITY_META[assignment.responsibility].tone,
                                  )}
                                >
                                  {RESPONSIBILITY_META[assignment.responsibility].short}
                                </Badge>
                              )}
                            </div>

                            {assignment && (
                              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                                {(Object.keys(RESPONSIBILITY_META) as ResponsibilityLevel[]).map(
                                  (responsibility) => {
                                    const on = assignment.responsibility === responsibility;
                                    return (
                                      <button
                                        key={responsibility}
                                        type="button"
                                        aria-pressed={on}
                                        onClick={() =>
                                          updateResponsibility(role.id, responsibility)
                                        }
                                        className={cn(
                                          "min-h-11 rounded-lg border px-3 py-2 text-left text-xs transition",
                                          on
                                            ? "border-primary bg-primary/8"
                                            : "border-border hover:bg-accent/40",
                                        )}
                                      >
                                        <div className="flex items-center gap-2">
                                          <span
                                            className={cn(
                                              "inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold",
                                              RESPONSIBILITY_META[responsibility].tone,
                                            )}
                                          >
                                            {RESPONSIBILITY_META[responsibility].short}
                                          </span>
                                          <span className="font-medium">
                                            {RESPONSIBILITY_META[responsibility].label}
                                          </span>
                                        </div>
                                        <p className="mt-1 text-[11px] text-muted-foreground">
                                          {RESPONSIBILITY_META[responsibility].description}
                                        </p>
                                      </button>
                                    );
                                  },
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>

          <section id="activity-section-products" className="scroll-mt-2 space-y-4">
            <h3 className="text-base font-semibold">
              {STRINGS.activityEditor.sections["products"]}
            </h3>
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5 text-xs">
                <BriefcaseBusiness aria-hidden="true" className="h-3.5 w-3.5" />{" "}
                {STRINGS.activityValueLinks.title}
              </Label>
              <p className="text-xs text-muted-foreground">
                {STRINGS.activityValueLinks.description}
              </p>
              <fieldset className="space-y-1.5">
                <legend className="text-xs font-medium">
                  {STRINGS.activityEditor.relatedProducts}
                </legend>
                {state.products.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {STRINGS.activityEditor.noProducts}
                  </p>
                ) : (
                  state.products.map((product) => (
                    <label
                      key={product.id}
                      className="flex min-h-9 cursor-pointer items-center gap-2 text-xs"
                    >
                      <input
                        type="checkbox"
                        className="h-4 w-4 shrink-0 accent-primary"
                        checked={a.productIds.includes(product.id)}
                        onChange={() =>
                          setA((current) => ({
                            ...current,
                            productIds: current.productIds.includes(product.id)
                              ? current.productIds.filter((item) => item !== product.id)
                              : [...current.productIds, product.id],
                          }))
                        }
                      />
                      <span>{product.name}</span>
                    </label>
                  ))
                )}
              </fieldset>
              {state.customerOutcomes.length === 0 && state.productPillars.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  {STRINGS.activityValueLinks.noneDefined}
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <fieldset className="space-y-1.5">
                    <legend className="text-xs font-medium">
                      {STRINGS.activityValueLinks.outcomes}
                    </legend>
                    {state.customerOutcomes.map((outcome) => {
                      const product = state.products.find((item) => item.id === outcome.productId);
                      const label = STRINGS.activityValueLinks.outcomeOption(
                        product?.name ?? "",
                        outcome.title,
                      );
                      return (
                        <label
                          key={outcome.id}
                          className="flex min-h-9 cursor-pointer items-center gap-2 text-xs"
                        >
                          <input
                            type="checkbox"
                            className="h-4 w-4 shrink-0 accent-primary"
                            checked={a.customerOutcomeIds.includes(outcome.id)}
                            onChange={() => toggleValueLink("customerOutcomeIds", outcome.id)}
                          />
                          <span>{label}</span>
                        </label>
                      );
                    })}
                  </fieldset>
                  <fieldset className="space-y-1.5">
                    <legend className="text-xs font-medium">
                      {STRINGS.activityValueLinks.pillars}
                    </legend>
                    {state.productPillars.map((pillar) => {
                      const outcome = state.customerOutcomes.find(
                        (item) => item.id === pillar.outcomeId,
                      );
                      const label = STRINGS.activityValueLinks.pillarOption(
                        outcome?.title ?? "",
                        pillar.name,
                      );
                      return (
                        <label
                          key={pillar.id}
                          className="flex min-h-9 cursor-pointer items-center gap-2 text-xs"
                        >
                          <input
                            type="checkbox"
                            className="h-4 w-4 shrink-0 accent-primary"
                            checked={a.productPillarIds.includes(pillar.id)}
                            onChange={() => toggleValueLink("productPillarIds", pillar.id)}
                          />
                          <span>{label}</span>
                        </label>
                      );
                    })}
                  </fieldset>
                </div>
              )}
            </div>
          </section>

          <section id="activity-section-sops" className="scroll-mt-2 space-y-4">
            <h3 className="text-base font-semibold">{STRINGS.activityEditor.sections["sops"]}</h3>
            <p className="text-xs text-muted-foreground">
              {STRINGS.activityEditor.sopsDescription}
            </p>
            {sops.length === 0 ? (
              <p className="text-xs text-muted-foreground">{STRINGS.activityEditor.noSops}</p>
            ) : (
              <div className="space-y-1.5">
                {sops.map((sop) => (
                  <label
                    key={sop.id}
                    className="flex min-h-9 cursor-pointer items-center gap-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      className="h-4 w-4 shrink-0 accent-primary"
                      checked={a.sopIds.includes(sop.id)}
                      onChange={() => toggleSop(sop.id)}
                      aria-label={STRINGS.activityEditor.linkSop(sop.title)}
                    />
                    <span>{sop.title}</span>
                    {sop.purpose.trim() && (
                      <span className="text-xs text-muted-foreground">{sop.purpose.trim()}</span>
                    )}
                  </label>
                ))}
              </div>
            )}
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input
                value={newSopTitle}
                placeholder={STRINGS.activityEditor.newSopPlaceholder}
                aria-label={STRINGS.activityEditor.newSopTitle}
                onChange={(e) => setNewSopTitle(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addSop()}
              />
              <Button
                type="button"
                variant="outline"
                className="min-h-11 shrink-0"
                disabled={!newSopTitle.trim()}
                onClick={addSop}
              >
                <Plus aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
                {STRINGS.activityEditor.addSop}
              </Button>
            </div>
          </section>

          <section id="activity-section-flow-map" className="scroll-mt-2 space-y-4">
            <h3 className="text-base font-semibold">
              {STRINGS.activityEditor.sections["flow-map"]}
            </h3>
            <p className="text-xs text-muted-foreground">
              {STRINGS.activityEditor.flowMapDescription}
            </p>
            {a.flowSteps.length === 0 && (
              <p className="text-xs text-muted-foreground">{STRINGS.activityEditor.noFlowSteps}</p>
            )}
            <ol className="space-y-0">
              {a.flowSteps.map((step, index) => (
                <li key={step.id}>
                  {index > 0 && (
                    <div aria-hidden="true" className="flex justify-center py-1">
                      <ArrowDown className="h-4 w-4 text-muted-foreground" />
                    </div>
                  )}
                  <div
                    className={cn(
                      "space-y-3 border border-border p-3",
                      step.kind === "start" || step.kind === "end"
                        ? "rounded-full px-5"
                        : step.kind === "decision"
                          ? "rounded-xl border-dashed"
                          : "rounded-xl",
                    )}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary" className="border-0 text-[10px]">
                        {STRINGS.activityEditor.flowStepKinds[step.kind]}
                      </Badge>
                      <span className="text-xs text-muted-foreground">
                        {STRINGS.activityEditor.step(index + 1)}
                      </span>
                      <span className="ml-auto flex gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="min-h-9 min-w-9"
                          aria-label={STRINGS.activityEditor.moveFlowStepUp}
                          disabled={index === 0}
                          onClick={() => moveFlowStep(index, -1)}
                        >
                          <ArrowUp aria-hidden="true" className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="min-h-9 min-w-9"
                          aria-label={STRINGS.activityEditor.moveFlowStepDown}
                          disabled={index === a.flowSteps.length - 1}
                          onClick={() => moveFlowStep(index, 1)}
                        >
                          <ArrowDown aria-hidden="true" className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="min-h-9 min-w-9"
                          aria-label={STRINGS.activityEditor.removeFlowStep(step.title)}
                          onClick={() =>
                            setA((current) => ({
                              ...current,
                              flowSteps: current.flowSteps.filter((item) => item.id !== step.id),
                            }))
                          }
                        >
                          <X aria-hidden="true" className="h-3.5 w-3.5" />
                        </Button>
                      </span>
                    </div>
                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="space-y-1">
                        <Label className="text-[11px]" htmlFor={`flow-kind-${step.id}`}>
                          {STRINGS.activityEditor.flowStepKind}
                        </Label>
                        <select
                          id={`flow-kind-${step.id}`}
                          value={step.kind}
                          onChange={(e) =>
                            updateFlowStep(step.id, { kind: e.target.value as FlowStepKind })
                          }
                          className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
                        >
                          {FLOW_STEP_KINDS.map((kind) => (
                            <option key={kind} value={kind}>
                              {STRINGS.activityEditor.flowStepKinds[kind]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]" htmlFor={`flow-title-${step.id}`}>
                          {STRINGS.activityEditor.flowStepTitle}
                        </Label>
                        <Input
                          id={`flow-title-${step.id}`}
                          value={step.title}
                          placeholder={STRINGS.activityEditor.flowStepTitlePlaceholder}
                          onChange={(e) => updateFlowStep(step.id, { title: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1 md:col-span-2">
                        <Label className="text-[11px]" htmlFor={`flow-desc-${step.id}`}>
                          {STRINGS.activityEditor.flowStepDescription}
                        </Label>
                        <Textarea
                          id={`flow-desc-${step.id}`}
                          rows={DOCUMENTATION_LAYOUT.shortRows}
                          value={step.description}
                          onChange={(e) => updateFlowStep(step.id, { description: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]" htmlFor={`flow-role-${step.id}`}>
                          {STRINGS.activityEditor.flowStepRole}
                        </Label>
                        <select
                          id={`flow-role-${step.id}`}
                          value={step.roleId ?? ""}
                          onChange={(e) =>
                            updateFlowStep(step.id, { roleId: e.target.value || null })
                          }
                          className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
                        >
                          <option value="">{STRINGS.activityEditor.flowStepNoRole}</option>
                          {state.roles.map((role) => (
                            <option key={role.id} value={role.id}>
                              {role.name}
                            </option>
                          ))}
                        </select>
                        {step.roleId && (
                          <button
                            type="button"
                            className="min-h-9 text-xs font-medium text-primary underline-offset-2 hover:underline"
                            onClick={() => step.roleId && onOpenRole(step.roleId, a)}
                          >
                            {STRINGS.activityEditor.openRoleHint}
                          </button>
                        )}
                      </div>
                      <fieldset className="space-y-1">
                        <legend className="text-[11px] font-medium">
                          {STRINGS.activityEditor.flowStepDependencies}
                        </legend>
                        {state.activities
                          .filter((item) => item.id !== a.id)
                          .map((item) => (
                            <label
                              key={item.id}
                              className="flex min-h-9 cursor-pointer items-center gap-2 text-xs"
                            >
                              <input
                                type="checkbox"
                                className="h-4 w-4 shrink-0 accent-primary"
                                checked={step.dependencyActivityIds.includes(item.id)}
                                onChange={() => toggleFlowStepDependency(step, item.id)}
                              />
                              <span>{item.name}</span>
                            </label>
                          ))}
                      </fieldset>
                      <div className="space-y-1">
                        <Label className="text-[11px]" htmlFor={`flow-inputs-${step.id}`}>
                          {STRINGS.activityEditor.flowStepInputs}
                        </Label>
                        <Textarea
                          id={`flow-inputs-${step.id}`}
                          rows={DOCUMENTATION_LAYOUT.shortRows}
                          value={step.inputs}
                          onChange={(e) => updateFlowStep(step.id, { inputs: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-[11px]" htmlFor={`flow-outputs-${step.id}`}>
                          {STRINGS.activityEditor.flowStepOutputs}
                        </Label>
                        <Textarea
                          id={`flow-outputs-${step.id}`}
                          rows={DOCUMENTATION_LAYOUT.shortRows}
                          value={step.outputs}
                          onChange={(e) => updateFlowStep(step.id, { outputs: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 w-full"
              onClick={() =>
                setA((current) => ({
                  ...current,
                  flowSteps: [
                    ...current.flowSteps,
                    createFlowStep(uid(), current.flowSteps.length === 0 ? "start" : "action"),
                  ],
                }))
              }
            >
              <Plus aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />
              {STRINGS.activityEditor.addFlowStep}
            </Button>
          </section>

          <section id="activity-section-links" className="scroll-mt-2 space-y-4">
            <h3 className="text-base font-semibold">{STRINGS.activityEditor.sections["links"]}</h3>
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5 text-xs">
                <ArrowRight className="h-3 w-3" /> {STRINGS.activity.dependencies}
              </Label>
              <ScrollArea className="h-40 rounded-md border border-border p-2">
                <div className="space-y-1">
                  {state.activities.filter((item) => item.id !== a.id).length === 0 && (
                    <p className="py-4 text-center text-xs text-muted-foreground">
                      {STRINGS.activityEditor.addMoreForFlow}
                    </p>
                  )}
                  {state.activities
                    .filter((item) => item.id !== a.id)
                    .map((item) => {
                      const on = a.flow.includes(item.id);
                      const type = state.types.find((candidate) => candidate.id === item.typeId);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={on}
                          aria-label={STRINGS.activityEditor.connectsTo(
                            item.name,
                            type?.name ?? "",
                          )}
                          onClick={() => toggleFlow(item.id)}
                          className={cn(
                            "flex min-h-11 w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition",
                            on ? "bg-primary/10" : "hover:bg-accent/50",
                          )}
                        >
                          <span
                            className={cn(
                              "flex h-4 w-4 items-center justify-center rounded border-2",
                              on
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border",
                            )}
                          >
                            {on && (
                              <span aria-hidden="true" className="text-[9px]">
                                ✓
                              </span>
                            )}
                          </span>
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ background: type?.color }}
                          />
                          <span className="font-medium">{item.name}</span>
                          <span className="text-muted-foreground">· {type?.name}</span>
                        </button>
                      );
                    })}
                </div>
              </ScrollArea>
            </div>
            <div className="space-y-2">
              <h4 className="text-sm font-semibold">{STRINGS.activityEditor.linkedWorkTitle}</h4>
              <p className="text-xs text-muted-foreground">
                {STRINGS.activityEditor.linkedWorkDescription}
              </p>
              {fiveSUnavailable ? (
                <p className="text-xs text-muted-foreground">
                  {STRINGS.activityEditor.linkedWorkUnavailable}
                </p>
              ) : linkedWork.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  {STRINGS.activityEditor.noLinkedWork}
                </p>
              ) : (
                <ul className="space-y-1">
                  {linkedWork.map((task) => (
                    <li key={task.id} className="rounded-lg border border-border px-3 py-2 text-sm">
                      {task.title}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

          <section id="activity-section-improvements" className="scroll-mt-2 space-y-4">
            <h3 className="text-base font-semibold">
              {STRINGS.activityEditor.sections["improvements"]}
            </h3>
            {a.wastes.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {a.wastes.map((waste) => (
                  <Button
                    key={waste}
                    type="button"
                    size="sm"
                    variant="outline"
                    className="min-h-10 cursor-pointer"
                    onClick={() =>
                      setWasteDraft(
                        improvementFromWaste(
                          a,
                          waste,
                          {
                            title: STRINGS.improvements.defaultTitles.waste(
                              WASTE_LABELS[waste],
                              a.name,
                            ),
                            problem: STRINGS.improvements.wasteProblem(WASTE_LABELS[waste], a.name),
                          },
                          new Date().toISOString(),
                        ),
                      )
                    }
                  >
                    {STRINGS.improvements.createFromWaste(WASTE_LABELS[waste])}
                  </Button>
                ))}
              </div>
            )}
            <ImprovementsPanel state={state} update={updatePlanner} activityId={a.id} compact />
          </section>

          <section id="activity-section-history" className="scroll-mt-2 space-y-4">
            <h3 className="text-base font-semibold">
              {STRINGS.activityEditor.sections["history"]}
            </h3>
            {activityHistory(state, a.id).length === 0 ? (
              <p className="text-xs text-muted-foreground">
                {STRINGS.history.activityHistoryEmpty}
              </p>
            ) : (
              <TimelineList entries={activityHistory(state, a.id)} />
            )}
          </section>
        </div>

        <DialogFooter className="w-full shrink-0 gap-2 border-t border-border bg-background px-4 py-3 sm:justify-between sm:px-6">
          <Button
            variant="outline"
            onClick={() => setConfirmingDelete(true)}
            className="min-h-11 w-full text-destructive hover:text-destructive sm:w-auto"
          >
            <Trash2 aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" /> {STRINGS.common.delete}
          </Button>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Button variant="ghost" onClick={onClose} className="min-h-11 w-full sm:w-auto">
              {STRINGS.common.cancel}
            </Button>
            <Button
              onClick={() =>
                !saveBlocked &&
                onSave(
                  {
                    ...a,
                    name: a.name.trim(),
                    subtasks: a.subtasks.map((subtask) => ({
                      ...subtask,
                      title: subtask.title.trim(),
                    })),
                    flowSteps: a.flowSteps.map((step) => ({
                      ...step,
                      title: step.title.trim(),
                    })),
                  },
                  sops,
                )
              }
              disabled={saveBlocked}
              className="w-full sm:w-auto"
            >
              {STRINGS.activityEditor.saveChanges}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>

      <ConfirmDialog
        open={confirmingDelete}
        onOpenChange={setConfirmingDelete}
        title={STRINGS.deleteActivity.title}
        description={[
          STRINGS.deleteActivity.description(a.name.trim() || STRINGS.activityEditor.thisActivity),
          activityImpact.subtasksRemoved > 0 &&
            STRINGS.deletionImpact.subtasksRemoved(activityImpact.subtasksRemoved),
          activityImpact.flowLinksRemoved > 0 &&
            STRINGS.deletionImpact.flowLinksRemoved(activityImpact.flowLinksRemoved),
          activityImpact.fiveSTasksUnlinked > 0 &&
            STRINGS.deletionImpact.fiveSTasksUnlinked(activityImpact.fiveSTasksUnlinked),
          fiveSUnavailable && STRINGS.deletionImpact.fiveSUnavailable,
        ]
          .filter((line): line is string => Boolean(line))
          .join("\n")}
        confirmLabel={STRINGS.deleteActivity.confirm}
        cancelLabel={STRINGS.deleteActivity.cancel}
        onConfirm={() => onDelete(a.id)}
      />
      <ImprovementDialog
        state={state}
        draft={wasteDraft}
        isNew
        onClose={() => setWasteDraft(null)}
        onSave={(action) => {
          updatePlanner(
            { improvements: [...state.improvements, action] },
            STRINGS.improvements.created,
          );
          setWasteDraft(null);
        }}
      />
      <ConfirmDialog
        open={pendingSubtaskId !== null}
        onOpenChange={(open) => !open && setPendingSubtaskId(null)}
        title={STRINGS.deleteSubtask.title}
        description={[
          STRINGS.deleteSubtask.description(pendingSubtask?.title.trim() ?? ""),
          subtaskImpact && subtaskImpact.fiveSTasksUnlinked > 0
            ? STRINGS.deletionImpact.fiveSTasksUnlinked(subtaskImpact.fiveSTasksUnlinked)
            : null,
          fiveSUnavailable ? STRINGS.deletionImpact.fiveSUnavailable : null,
        ]
          .filter((line): line is string => Boolean(line))
          .join("\n")}
        confirmLabel={STRINGS.deleteSubtask.confirm}
        cancelLabel={STRINGS.deleteSubtask.cancel}
        onConfirm={() => {
          if (pendingSubtaskId) removeSubtask(pendingSubtaskId);
          setPendingSubtaskId(null);
        }}
      />
    </Dialog>
  );
}
