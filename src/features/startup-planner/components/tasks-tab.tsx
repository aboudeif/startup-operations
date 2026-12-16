import { cloneElement, isValidElement, useId, useMemo, useState } from "react";
import {
  BellRing,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  History,
  ListChecks,
  Pencil,
  Plus,
  Repeat,
  Trash2,
} from "lucide-react";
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
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  DEFAULT_TASK_VIEW,
  DOCUMENTATION_LAYOUT,
  EXECUTION_OUTCOMES,
  ROUTINE_CADENCES,
  ROUTINE_KINDS,
  TASK_PLANNING,
  TASK_PRIORITIES,
  TASK_RECURRENCES,
  TASK_STATUSES,
  TASK_VIEWS,
  type TaskStatus,
  type TaskView,
} from "../../../config/app-config";
import { STRINGS } from "../../../config/i18n-en";
import { formatMoney, getRoleName, round2, uid } from "../helpers";
import {
  completeTask,
  createExecution,
  createRoutine,
  createTask,
  dependencyCreatesCycle,
  executionDurationMinutes,
  isRoutineDue,
  isTaskClosed,
  isTaskOverdue,
  isTaskUpcoming,
  nextRoutineDate,
  openDependencies,
  operationalReminders,
  plannedVsActual,
  sortTasks,
  taskViewGroups,
  tasksOnDate,
  todayIso,
  toIsoDate,
} from "../tasks";
import type {
  AppState,
  ExecutionRecord,
  ImprovementAction,
  OperationalTask,
  Routine,
} from "../types";
import { improvementFromExecution } from "../improvements";
import { ImprovementDialog } from "./improvements-panel";
import { ConfirmDialog } from "./confirm-dialog";
import { EmptyState, SummaryPill } from "./shared";

const T = STRINGS.tasks;
const selectClass =
  "min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";
const CALENDAR_WEEKDAYS = 7;

/**
 * Operational Tasks & Execution (M14): general tasks independent of
 * 5S, with list/board/calendar/filtered/grouped views over the same
 * source records, activity execution actuals, daily/weekly routines,
 * and local reminders. All state lives in the planner document of
 * the active startup (multi-startup isolation).
 */
export function TasksTab({
  state,
  startupName,
  update,
  onDeleteTask,
  onDeleteExecution,
  onDeleteRoutine,
}: {
  state: AppState;
  startupName: string;
  update: (patch: Partial<AppState>, successMessage?: string) => boolean;
  onDeleteTask: (taskId: string) => void;
  onDeleteExecution: (executionId: string) => void;
  onDeleteRoutine: (routineId: string) => void;
}) {
  const today = todayIso();
  const [view, setView] = useState<TaskView>(DEFAULT_TASK_VIEW);
  const [taskDraft, setTaskDraft] = useState<OperationalTask | null>(null);
  const [executionDraft, setExecutionDraft] = useState<ExecutionRecord | null>(null);
  const [improvementDraft, setImprovementDraft] = useState<ImprovementAction | null>(null);
  const [routineDraft, setRoutineDraft] = useState<Routine | null>(null);
  const [pendingTaskDelete, setPendingTaskDelete] = useState<OperationalTask | null>(null);
  const [pendingExecutionDelete, setPendingExecutionDelete] = useState<ExecutionRecord | null>(
    null,
  );
  const [pendingRoutineDelete, setPendingRoutineDelete] = useState<Routine | null>(null);
  const [calendarCursor, setCalendarCursor] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const groups = useMemo(
    () =>
      taskViewGroups(view, state.tasks, {
        today,
        myRoleId: state.settings.myRoleId,
        startupName,
      }),
    [view, state.tasks, state.settings.myRoleId, startupName, today],
  );
  const reminders = useMemo(() => operationalReminders(state, today), [state, today]);
  const comparisons = useMemo(() => plannedVsActual(state), [state]);
  const openCount = state.tasks.filter((task) => !isTaskClosed(task)).length;
  const overdueCount = state.tasks.filter((task) => isTaskOverdue(task, today)).length;
  const upcomingCount = state.tasks.filter((task) => isTaskUpcoming(task, today)).length;
  const routinesDue = state.routines.filter((routine) => isRoutineDue(routine, today)).length;

  const patchTask = (taskId: string, patch: Partial<OperationalTask>, message?: string) =>
    update(
      {
        tasks: state.tasks.map((task) =>
          task.id === taskId ? { ...task, ...patch, updatedAt: new Date().toISOString() } : task,
        ),
      },
      message,
    );

  const saveTask = () => {
    if (!taskDraft) return;
    if (!taskDraft.title.trim()) {
      toast.error(T.titleRequired);
      return;
    }
    if (
      taskDraft.attachments.some(
        (attachment) =>
          attachment.url.trim() !== "" &&
          !TASK_PLANNING.attachmentProtocols.some((protocol) =>
            attachment.url.trim().toLowerCase().startsWith(protocol),
          ),
      )
    ) {
      toast.error(T.attachmentInvalid);
      return;
    }
    if (dependencyCreatesCycle(state.tasks, taskDraft.id, taskDraft.dependencyTaskIds)) {
      toast.error(T.dependencyCycle);
      return;
    }
    const cleaned: OperationalTask = {
      ...taskDraft,
      title: taskDraft.title.trim(),
      attachments: taskDraft.attachments.filter((attachment) => attachment.url.trim() !== ""),
      checklist: taskDraft.checklist.filter((item) => item.title.trim() !== ""),
      completedAt:
        taskDraft.status === "done"
          ? (taskDraft.completedAt ?? new Date().toISOString())
          : taskDraft.status === "cancelled"
            ? taskDraft.completedAt
            : null,
      updatedAt: new Date().toISOString(),
    };
    const exists = state.tasks.some((task) => task.id === cleaned.id);
    update(
      {
        tasks: exists
          ? state.tasks.map((task) => (task.id === cleaned.id ? cleaned : task))
          : [...state.tasks, cleaned],
      },
      exists ? T.saved : T.added,
    );
    setTaskDraft(null);
  };

  const complete = (task: OperationalTask) => {
    const next = completeTask(state.tasks, task.id);
    update({ tasks: next }, next.length > state.tasks.length ? T.completedRecurring : T.completed);
  };

  const enableNotifications = async () => {
    if (!("Notification" in window)) {
      toast.error(T.notificationsDenied);
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      toast.success(T.notificationsEnabled);
      for (const reminder of reminders) {
        new Notification(startupName, { body: reminderText(reminder) });
      }
    } else {
      toast.error(T.notificationsDenied);
    }
  };

  const groupLabel = (key: string): string => {
    if (view === "by-activity") {
      return state.activities.find((a) => a.id === key)?.name ?? T.noActivityGroup;
    }
    if (view === "by-role" || view === "my-tasks") {
      return key ? getRoleName(state.roles, key) : T.unassignedGroup;
    }
    if (view === "by-startup") return key;
    return T.views[view];
  };

  const renderTask = (task: OperationalTask) => {
    const blockers = openDependencies(task, state.tasks);
    const checklistDone = task.checklist.filter((item) => item.done).length;
    const activity = state.activities.find((item) => item.id === task.activityId);
    return (
      <li
        key={task.id}
        className="rounded-xl border border-border/80 bg-card p-3 shadow-[var(--shadow-soft)]"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p
              className={cn(
                "text-sm font-semibold",
                isTaskClosed(task) && "text-muted-foreground line-through",
              )}
            >
              {task.title}
            </p>
            {task.description && (
              <p className="mt-0.5 text-xs text-muted-foreground">{task.description}</p>
            )}
          </div>
          <div className="flex flex-wrap gap-1">
            <Badge variant="secondary">{T.priority[task.priority]}</Badge>
            {isTaskOverdue(task, today) && <Badge variant="destructive">{T.overdueBadge}</Badge>}
            {task.recurrence !== "none" && (
              <Badge variant="outline">
                <Repeat aria-hidden="true" className="mr-1 h-3 w-3" />
                {T.recurrence[task.recurrence]}
              </Badge>
            )}
          </div>
        </div>
        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {task.dueDate && <span>{T.dueLabel(task.dueDate)}</span>}
          {task.startDate && <span>{T.startLabel(task.startDate)}</span>}
          <span>
            {task.assignedPersonName ||
              (task.assignedRoleId ? getRoleName(state.roles, task.assignedRoleId) : "")}
          </span>
          {activity && <span>{activity.name}</span>}
          {task.checklist.length > 0 && (
            <span>{T.checklistProgress(checklistDone, task.checklist.length)}</span>
          )}
          {task.comments.length > 0 && <span>{T.commentsCount(task.comments.length)}</span>}
        </p>
        {blockers.length > 0 && !isTaskClosed(task) && (
          <p className="mt-1 text-xs text-destructive">
            {T.blockedBy(blockers.map((item) => item.title).join(", "))}
          </p>
        )}
        {task.checklist.length > 0 && (
          <ul className="mt-2 space-y-1">
            {task.checklist.map((item) => (
              <li key={item.id}>
                <label className="flex min-h-8 cursor-pointer items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={item.done}
                    onChange={() =>
                      patchTask(task.id, {
                        checklist: task.checklist.map((entry) =>
                          entry.id === item.id ? { ...entry, done: !entry.done } : entry,
                        ),
                      })
                    }
                    className="h-4 w-4"
                  />
                  <span className={cn(item.done && "text-muted-foreground line-through")}>
                    {item.title}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
        {task.attachments.length > 0 && (
          <p className="mt-2 flex flex-wrap gap-2 text-xs">
            {task.attachments.map((attachment) => (
              <a
                key={attachment.id}
                href={attachment.url}
                target="_blank"
                rel="noreferrer"
                className="text-primary underline"
              >
                {attachment.label || attachment.url}
              </a>
            ))}
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor={`task-status-${task.id}`}>
            {T.moveToStatus(task.title)}
          </label>
          <select
            id={`task-status-${task.id}`}
            className="min-h-10 rounded-md border border-input bg-background px-2 text-xs"
            value={task.status}
            onChange={(event) => {
              const status = event.target.value as TaskStatus;
              if (status === "done") complete(task);
              else patchTask(task.id, { status, completedAt: null });
            }}
          >
            {TASK_STATUSES.map((status) => (
              <option key={status} value={status}>
                {T.status[status]}
              </option>
            ))}
          </select>
          {task.status !== "done" ? (
            <Button
              size="sm"
              variant="outline"
              className="min-h-10 cursor-pointer"
              onClick={() => complete(task)}
            >
              <CheckCircle2 aria-hidden="true" className="mr-1 h-3.5 w-3.5" /> {T.complete}
            </Button>
          ) : (
            <Button
              size="sm"
              variant="outline"
              className="min-h-10 cursor-pointer"
              onClick={() => patchTask(task.id, { status: "todo", completedAt: null })}
            >
              {T.reopen}
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="min-h-10 cursor-pointer"
            aria-label={T.edit(task.title)}
            onClick={() => setTaskDraft(structuredClone(task))}
          >
            <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="min-h-10 cursor-pointer text-destructive"
            aria-label={T.fields.delete}
            onClick={() => setPendingTaskDelete(task)}
          >
            <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
          </Button>
        </div>
      </li>
    );
  };

  const reminderText = (reminder: (typeof reminders)[number]): string =>
    reminder.kind === "overdue-task"
      ? T.reminderOverdue(reminder.title, reminder.date)
      : reminder.kind === "due-task"
        ? T.reminderDue(reminder.title, reminder.date)
        : T.reminderRoutine(reminder.title, reminder.date, reminder.time);

  const calendarDays = useMemo(() => {
    const first = new Date(calendarCursor.year, calendarCursor.month, 1);
    const start = new Date(first);
    start.setDate(first.getDate() - first.getDay());
    const daysInMonth = new Date(calendarCursor.year, calendarCursor.month + 1, 0).getDate();
    const cells = Math.ceil((first.getDay() + daysInMonth) / CALENDAR_WEEKDAYS) * CALENDAR_WEEKDAYS;
    return Array.from({ length: cells }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return { iso: toIsoDate(date), inMonth: date.getMonth() === calendarCursor.month };
    });
  }, [calendarCursor]);
  const undatedTasks = sortTasks(
    state.tasks.filter((task) => !task.dueDate && !task.startDate),
    today,
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ClipboardList aria-hidden="true" className="h-4 w-4 text-primary" />
            {T.title}
          </CardTitle>
          <CardDescription>{T.description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <SummaryPill label={T.summaryOpen} value={openCount} />
            <SummaryPill label={T.summaryOverdue} value={overdueCount} />
            <SummaryPill label={T.summaryUpcoming} value={upcomingCount} />
            <SummaryPill label={T.summaryRoutinesDue} value={routinesDue} />
          </div>

          <div className="rounded-xl border border-border/80 bg-muted/20 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <BellRing aria-hidden="true" className="h-4 w-4 text-primary" />
                {T.remindersTitle}
              </h3>
              <Button
                size="sm"
                variant="outline"
                className="min-h-10 cursor-pointer"
                onClick={enableNotifications}
              >
                {T.enableNotifications}
              </Button>
            </div>
            {reminders.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">{T.remindersEmpty}</p>
            ) : (
              <ul className="mt-2 space-y-1 text-xs">
                {reminders.map((reminder) => (
                  <li key={`${reminder.kind}-${reminder.id}`}>{reminderText(reminder)}</li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap gap-1" role="group" aria-label={T.title}>
              {TASK_VIEWS.map((item) => (
                <Button
                  key={item}
                  size="sm"
                  variant={view === item ? "default" : "outline"}
                  className="min-h-10 cursor-pointer"
                  aria-pressed={view === item}
                  onClick={() => setView(item)}
                >
                  {T.views[item]}
                </Button>
              ))}
            </div>
            <Button className="min-h-11 cursor-pointer" onClick={() => setTaskDraft(createTask())}>
              <Plus aria-hidden="true" className="mr-1 h-4 w-4" /> {T.addTask}
            </Button>
          </div>

          <div className="max-w-xs space-y-1">
            <Label htmlFor="my-role">{T.myRoleLabel}</Label>
            <select
              id="my-role"
              className={selectClass}
              value={state.settings.myRoleId ?? ""}
              onChange={(event) =>
                update({
                  settings: { ...state.settings, myRoleId: event.target.value || null },
                })
              }
            >
              <option value="">{T.myRoleNone}</option>
              {state.roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>
          </div>
          {view === "by-startup" && (
            <p className="text-xs text-muted-foreground">{T.byStartupNote}</p>
          )}

          {state.tasks.length === 0 ? (
            <EmptyState
              icon={<ListChecks className="h-6 w-6" />}
              title={T.noTasks}
              description={T.description}
            />
          ) : view === "board" ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              {TASK_STATUSES.map((status) => (
                <section key={status} aria-label={T.status[status]} className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    {T.status[status]} (
                    {state.tasks.filter((task) => task.status === status).length})
                  </h3>
                  <ul className="space-y-2">
                    {sortTasks(
                      state.tasks.filter((task) => task.status === status),
                      today,
                    ).map(renderTask)}
                  </ul>
                </section>
              ))}
            </div>
          ) : view === "calendar" ? (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="min-h-10 cursor-pointer"
                  aria-label={T.calendarPrev}
                  onClick={() =>
                    setCalendarCursor((cursor) => {
                      const date = new Date(cursor.year, cursor.month - 1, 1);
                      return { year: date.getFullYear(), month: date.getMonth() };
                    })
                  }
                >
                  ‹
                </Button>
                <h3 className="flex items-center gap-2 text-sm font-semibold">
                  <CalendarDays aria-hidden="true" className="h-4 w-4 text-primary" />
                  {new Date(calendarCursor.year, calendarCursor.month, 1).toLocaleDateString(
                    undefined,
                    { month: "long", year: "numeric" },
                  )}
                </h3>
                <Button
                  size="sm"
                  variant="outline"
                  className="min-h-10 cursor-pointer"
                  aria-label={T.calendarNext}
                  onClick={() =>
                    setCalendarCursor((cursor) => {
                      const date = new Date(cursor.year, cursor.month + 1, 1);
                      return { year: date.getFullYear(), month: date.getMonth() };
                    })
                  }
                >
                  ›
                </Button>
              </div>
              <div className="grid grid-cols-7 gap-1 text-xs">
                {T.weekdays.map((day) => (
                  <div key={day} className="p-1 text-center font-semibold text-muted-foreground">
                    {day.slice(0, 3)}
                  </div>
                ))}
                {calendarDays.map((day) => (
                  <div
                    key={day.iso}
                    className={cn(
                      "min-h-20 rounded-lg border border-border/60 p-1",
                      !day.inMonth && "opacity-40",
                      day.iso === today && "border-primary",
                    )}
                  >
                    <div className="font-semibold">{Number(day.iso.slice(8))}</div>
                    <ul className="mt-1 space-y-1">
                      {tasksOnDate(state.tasks, day.iso).map((task) => (
                        <li key={task.id}>
                          <button
                            type="button"
                            className="w-full cursor-pointer rounded bg-primary/10 px-1 py-0.5 text-left text-[11px] text-primary"
                            onClick={() => setTaskDraft(structuredClone(task))}
                          >
                            {task.title}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              {undatedTasks.length > 0 && (
                <div>
                  <h4 className="text-xs font-semibold text-muted-foreground">
                    {T.calendarNoDate}
                  </h4>
                  <ul className="mt-2 space-y-2">{undatedTasks.map(renderTask)}</ul>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {groups.map((group) => (
                <section key={group.key || "none"} aria-label={groupLabel(group.key)}>
                  {(view === "by-activity" || view === "by-role" || view === "by-startup") && (
                    <h3 className="mb-2 text-sm font-semibold">
                      {groupLabel(group.key)} ({group.tasks.length})
                    </h3>
                  )}
                  {group.tasks.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      {view === "my-tasks" && !state.settings.myRoleId
                        ? T.myRoleNone
                        : view === "my-tasks"
                          ? T.myTasksEmpty
                          : T.noTasksInView}
                    </p>
                  ) : (
                    <ul className="space-y-2">{group.tasks.map(renderTask)}</ul>
                  )}
                </section>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History aria-hidden="true" className="h-4 w-4 text-primary" />
            {T.executionsTitle}
          </CardTitle>
          <CardDescription>{T.executionsDescription}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button
            className="min-h-11 cursor-pointer"
            onClick={() => setExecutionDraft(createExecution(state.activities[0] ?? null))}
          >
            <Plus aria-hidden="true" className="mr-1 h-4 w-4" /> {T.recordExecution}
          </Button>
          {state.executions.length === 0 ? (
            <p className="text-xs text-muted-foreground">{T.noExecutions}</p>
          ) : (
            <ul className="space-y-2">
              {[...state.executions]
                .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))
                .map((record) => {
                  const minutes = executionDurationMinutes(record);
                  const activityName =
                    state.activities.find((a) => a.id === record.activityId)?.name ??
                    record.activityNameSnapshot;
                  return (
                    <li
                      key={record.id}
                      className="rounded-xl border border-border/80 bg-card p-3 text-xs shadow-[var(--shadow-soft)]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-semibold">
                          {T.executionLine(activityName, T.outcome[record.outcome])}
                        </span>
                        <span className="flex gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="min-h-10 cursor-pointer"
                            aria-label={T.executionFields.save}
                            onClick={() => setExecutionDraft(structuredClone(record))}
                          >
                            <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="min-h-10 cursor-pointer"
                            onClick={() =>
                              setImprovementDraft(
                                improvementFromExecution(
                                  record,
                                  state.activities.find((a) => a.id === record.activityId) ?? null,
                                  {
                                    title:
                                      STRINGS.improvements.defaultTitles.execution(activityName),
                                    problem: STRINGS.improvements.executionProblem(
                                      T.outcome[record.outcome],
                                      record.blockers,
                                    ),
                                    sourceExecutionLabel: T.executionLine(
                                      activityName,
                                      T.outcome[record.outcome],
                                    ),
                                  },
                                  new Date().toISOString(),
                                ),
                              )
                            }
                          >
                            {STRINGS.improvements.createFromExecution}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="min-h-10 cursor-pointer text-destructive"
                            aria-label={T.executionFields.delete}
                            onClick={() => setPendingExecutionDelete(record)}
                          >
                            <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                          </Button>
                        </span>
                      </div>
                      <p className="mt-1 flex flex-wrap gap-x-3 text-muted-foreground">
                        <span>{record.startedAt.slice(0, 16).replace("T", " ")}</span>
                        {minutes !== null && <span>{T.durationLabel(minutes)}</span>}
                        <span>
                          {T.costLabel(formatMoney(record.actualCost, state.settings.currency))}
                        </span>
                        <span>
                          {record.executorName ||
                            (record.executorRoleId
                              ? getRoleName(state.roles, record.executorRoleId)
                              : "")}
                        </span>
                      </p>
                      {record.outcomeNotes && <p className="mt-1">{record.outcomeNotes}</p>}
                      {record.blockers && (
                        <p className="mt-1 text-destructive">{record.blockers}</p>
                      )}
                      {record.notes && <p className="mt-1 text-muted-foreground">{record.notes}</p>}
                      {record.handoffs.length > 0 && (
                        <ul className="mt-1 space-y-0.5 text-muted-foreground">
                          {record.handoffs.map((handoff) => (
                            <li key={handoff.id}>
                              →{" "}
                              {handoff.toPersonName ||
                                (handoff.toRoleId
                                  ? getRoleName(state.roles, handoff.toRoleId)
                                  : "")}
                              {handoff.note ? `: ${handoff.note}` : ""}
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  );
                })}
            </ul>
          )}
          <div>
            <h3 className="text-sm font-semibold">{T.plannedVsActualTitle}</h3>
            {comparisons.length === 0 ? (
              <p className="mt-1 text-xs text-muted-foreground">{T.plannedVsActualEmpty}</p>
            ) : (
              <ul className="mt-2 space-y-1 text-xs">
                {comparisons.map((row) => (
                  <li key={row.activityId}>
                    {T.plannedVsActualLine(
                      state.activities.find((a) => a.id === row.activityId)?.name ?? "",
                      row.executionCount,
                      String(row.plannedHoursPerRun),
                      row.actualHoursPerRun === null ? "—" : `${round2(row.actualHoursPerRun)}h`,
                      formatMoney(row.plannedCostPerRun, state.settings.currency),
                      row.actualCostPerRun === null
                        ? "—"
                        : formatMoney(round2(row.actualCostPerRun), state.settings.currency),
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Repeat aria-hidden="true" className="h-4 w-4 text-primary" />
            {T.routinesTitle}
          </CardTitle>
          <CardDescription>{T.routinesDescription}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button
            className="min-h-11 cursor-pointer"
            onClick={() => setRoutineDraft(createRoutine())}
          >
            <Plus aria-hidden="true" className="mr-1 h-4 w-4" /> {T.addRoutine}
          </Button>
          {state.routines.length === 0 ? (
            <p className="text-xs text-muted-foreground">{T.noRoutines}</p>
          ) : (
            <ul className="space-y-2">
              {state.routines.map((routine) => {
                const due = isRoutineDue(routine, today);
                return (
                  <li
                    key={routine.id}
                    className="rounded-xl border border-border/80 bg-card p-3 shadow-[var(--shadow-soft)]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{routine.title}</span>
                      <span className="flex flex-wrap gap-1">
                        <Badge variant="secondary">{T.routineKind[routine.kind]}</Badge>
                        <Badge variant="outline">
                          {T.routineCadence[routine.cadence]}
                          {routine.cadence === "weekly" ? ` · ${T.weekdays[routine.weekday]}` : ""}
                        </Badge>
                        {due && <Badge>{T.routineDue}</Badge>}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {T.routineNext(nextRoutineDate(routine, today))}
                      {routine.reminderTime ? ` · ${routine.reminderTime}` : ""}
                      {routine.roleId ? ` · ${getRoleName(state.roles, routine.roleId)}` : ""}
                    </p>
                    {routine.checklist.length > 0 && (
                      <ul className="mt-2 space-y-1">
                        {routine.checklist.map((item) => (
                          <li key={item.id}>
                            <label className="flex min-h-8 cursor-pointer items-center gap-2 text-xs">
                              <input
                                type="checkbox"
                                checked={item.done}
                                className="h-4 w-4"
                                onChange={() =>
                                  update({
                                    routines: state.routines.map((entry) =>
                                      entry.id === routine.id
                                        ? {
                                            ...entry,
                                            checklist: entry.checklist.map((check) =>
                                              check.id === item.id
                                                ? { ...check, done: !check.done }
                                                : check,
                                            ),
                                          }
                                        : entry,
                                    ),
                                  })
                                }
                              />
                              <span
                                className={cn(item.done && "text-muted-foreground line-through")}
                              >
                                {item.title}
                              </span>
                            </label>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="min-h-10 cursor-pointer"
                        disabled={routine.lastCompletedDate === today}
                        onClick={() =>
                          update(
                            {
                              routines: state.routines.map((entry) =>
                                entry.id === routine.id
                                  ? {
                                      ...entry,
                                      lastCompletedDate: today,
                                      checklist: entry.checklist.map((check) => ({
                                        ...check,
                                        done: false,
                                      })),
                                      updatedAt: new Date().toISOString(),
                                    }
                                  : entry,
                              ),
                            },
                            T.routineCompleted,
                          )
                        }
                      >
                        <CheckCircle2 aria-hidden="true" className="mr-1 h-3.5 w-3.5" />
                        {T.routineComplete}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="min-h-10 cursor-pointer"
                        aria-label={T.editRoutine}
                        onClick={() => setRoutineDraft(structuredClone(routine))}
                      >
                        <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="min-h-10 cursor-pointer text-destructive"
                        aria-label={T.routineFields.delete}
                        onClick={() => setPendingRoutineDelete(routine)}
                      >
                        <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      {taskDraft && (
        <TaskEditor
          draft={taskDraft}
          state={state}
          onChange={setTaskDraft}
          onSave={saveTask}
          onClose={() => setTaskDraft(null)}
        />
      )}
      <ImprovementDialog
        state={state}
        draft={improvementDraft}
        isNew
        onClose={() => setImprovementDraft(null)}
        onSave={(action) => {
          update({ improvements: [...state.improvements, action] }, STRINGS.improvements.created);
          setImprovementDraft(null);
        }}
      />
      {executionDraft && (
        <ExecutionEditor
          draft={executionDraft}
          state={state}
          onChange={setExecutionDraft}
          onClose={() => setExecutionDraft(null)}
          onSave={() => {
            const exists = state.executions.some((r) => r.id === executionDraft.id);
            const activity = state.activities.find((a) => a.id === executionDraft.activityId);
            const record = {
              ...executionDraft,
              activityNameSnapshot: activity?.name ?? executionDraft.activityNameSnapshot,
            };
            update(
              {
                executions: exists
                  ? state.executions.map((r) => (r.id === record.id ? record : r))
                  : [...state.executions, record],
              },
              T.executionSaved,
            );
            setExecutionDraft(null);
          }}
        />
      )}
      {routineDraft && (
        <RoutineEditor
          draft={routineDraft}
          state={state}
          onChange={setRoutineDraft}
          onClose={() => setRoutineDraft(null)}
          onSave={() => {
            if (!routineDraft.title.trim()) {
              toast.error(T.titleRequired);
              return;
            }
            const cleaned = {
              ...routineDraft,
              title: routineDraft.title.trim(),
              checklist: routineDraft.checklist.filter((item) => item.title.trim() !== ""),
              updatedAt: new Date().toISOString(),
            };
            const exists = state.routines.some((r) => r.id === cleaned.id);
            update(
              {
                routines: exists
                  ? state.routines.map((r) => (r.id === cleaned.id ? cleaned : r))
                  : [...state.routines, cleaned],
              },
              T.routineSaved,
            );
            setRoutineDraft(null);
          }}
        />
      )}

      <ConfirmDialog
        open={pendingTaskDelete !== null}
        onOpenChange={(open) => !open && setPendingTaskDelete(null)}
        title={T.deleteTitle}
        description={pendingTaskDelete ? T.deleteDescription(pendingTaskDelete.title) : ""}
        confirmLabel={T.deleteConfirm}
        cancelLabel={STRINGS.common.cancel}
        onConfirm={() => {
          if (pendingTaskDelete) onDeleteTask(pendingTaskDelete.id);
          setPendingTaskDelete(null);
        }}
      />
      <ConfirmDialog
        open={pendingExecutionDelete !== null}
        onOpenChange={(open) => !open && setPendingExecutionDelete(null)}
        title={T.executionDeleteTitle}
        description={T.executionDeleteDescription}
        confirmLabel={T.executionFields.delete}
        cancelLabel={STRINGS.common.cancel}
        onConfirm={() => {
          if (pendingExecutionDelete) onDeleteExecution(pendingExecutionDelete.id);
          setPendingExecutionDelete(null);
        }}
      />
      <ConfirmDialog
        open={pendingRoutineDelete !== null}
        onOpenChange={(open) => !open && setPendingRoutineDelete(null)}
        title={T.routineDeleteTitle}
        description={
          pendingRoutineDelete ? T.routineDeleteDescription(pendingRoutineDelete.title) : ""
        }
        confirmLabel={T.routineFields.delete}
        cancelLabel={STRINGS.common.cancel}
        onConfirm={() => {
          if (pendingRoutineDelete) onDeleteRoutine(pendingRoutineDelete.id);
          setPendingRoutineDelete(null);
        }}
      />
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const id = useId();
  const control =
    isValidElement<{ id?: string }>(children) && !children.props.id
      ? cloneElement(children, { id })
      : children;
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      {control}
    </div>
  );
}

function TaskEditor({
  draft,
  state,
  onChange,
  onSave,
  onClose,
}: {
  draft: OperationalTask;
  state: AppState;
  onChange: (draft: OperationalTask) => void;
  onSave: () => void;
  onClose: () => void;
}) {
  const [commentBody, setCommentBody] = useState("");
  const [commentAuthor, setCommentAuthor] = useState("");
  const patch = (values: Partial<OperationalTask>) => onChange({ ...draft, ...values });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {state.tasks.some((t) => t.id === draft.id) ? T.editTask : T.addTask}
          </DialogTitle>
          <DialogDescription>{T.description}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label={T.fields.title}>
              <Input
                value={draft.title}
                placeholder={T.fields.titlePlaceholder}
                onChange={(e) => patch({ title: e.target.value })}
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label={T.fields.description}>
              <Textarea
                rows={DOCUMENTATION_LAYOUT.shortRows}
                value={draft.description}
                onChange={(e) => patch({ description: e.target.value })}
              />
            </Field>
          </div>
          <Field label={T.fields.status}>
            <select
              className={selectClass}
              value={draft.status}
              onChange={(e) => patch({ status: e.target.value as TaskStatus })}
            >
              {TASK_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {T.status[status]}
                </option>
              ))}
            </select>
          </Field>
          <Field label={T.fields.priority}>
            <select
              className={selectClass}
              value={draft.priority}
              onChange={(e) => patch({ priority: e.target.value as OperationalTask["priority"] })}
            >
              {TASK_PRIORITIES.map((priority) => (
                <option key={priority} value={priority}>
                  {T.priority[priority]}
                </option>
              ))}
            </select>
          </Field>
          <Field label={T.fields.startDate}>
            <Input
              type="date"
              value={draft.startDate}
              onChange={(e) => patch({ startDate: e.target.value })}
            />
          </Field>
          <Field label={T.fields.dueDate}>
            <Input
              type="date"
              value={draft.dueDate}
              onChange={(e) => patch({ dueDate: e.target.value })}
            />
          </Field>
          <Field label={T.fields.assignedRole}>
            <select
              className={selectClass}
              value={draft.assignedRoleId ?? ""}
              onChange={(e) => patch({ assignedRoleId: e.target.value || null })}
            >
              <option value="">{T.fields.none}</option>
              {state.roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={T.fields.assignedPerson}>
            <Input
              value={draft.assignedPersonName}
              placeholder={T.fields.assignedPersonPlaceholder}
              onChange={(e) => patch({ assignedPersonName: e.target.value })}
            />
          </Field>
          <Field label={T.fields.activity}>
            <select
              className={selectClass}
              value={draft.activityId ?? ""}
              onChange={(e) => patch({ activityId: e.target.value || null })}
            >
              <option value="">{T.fields.none}</option>
              {state.activities.map((activity) => (
                <option key={activity.id} value={activity.id}>
                  {activity.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={T.fields.product}>
            <select
              className={selectClass}
              value={draft.productId ?? ""}
              onChange={(e) => patch({ productId: e.target.value || null })}
            >
              <option value="">{T.fields.none}</option>
              {state.products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={T.fields.contact}>
            <select
              className={selectClass}
              value={draft.contactId ?? ""}
              onChange={(e) => patch({ contactId: e.target.value || null })}
            >
              <option value="">{T.fields.none}</option>
              {state.contacts.map((contact) => (
                <option key={contact.id} value={contact.id}>
                  {contact.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={T.fields.roadmapItem}>
            <select
              className={selectClass}
              value={draft.roadmapItemId ?? ""}
              onChange={(e) => patch({ roadmapItemId: e.target.value || null })}
            >
              <option value="">{T.fields.none}</option>
              {state.roadmapMilestones.map((milestone) => (
                <option key={milestone.id} value={milestone.id}>
                  {milestone.title}
                </option>
              ))}
              {state.roadmapInitiatives.map((initiative) => (
                <option key={initiative.id} value={initiative.id}>
                  {initiative.title}
                </option>
              ))}
            </select>
          </Field>
          <Field label={T.fields.recurrence}>
            <select
              className={selectClass}
              value={draft.recurrence}
              onChange={(e) =>
                patch({ recurrence: e.target.value as OperationalTask["recurrence"] })
              }
            >
              {TASK_RECURRENCES.map((recurrence) => (
                <option key={recurrence} value={recurrence}>
                  {T.recurrence[recurrence]}
                </option>
              ))}
            </select>
          </Field>
          {draft.recurrence !== "none" && (
            <>
              <Field label={T.fields.recurrenceInterval}>
                <Input
                  type="number"
                  min={1}
                  value={draft.recurrenceInterval}
                  onChange={(e) => patch({ recurrenceInterval: Number(e.target.value) || 1 })}
                />
              </Field>
              <Field label={T.fields.recurrenceEndDate}>
                <Input
                  type="date"
                  value={draft.recurrenceEndDate}
                  onChange={(e) => patch({ recurrenceEndDate: e.target.value })}
                />
              </Field>
            </>
          )}
          <div className="sm:col-span-2">
            <Field label={T.fields.dependencies}>
              <div className="space-y-1">
                {state.tasks
                  .filter((task) => task.id !== draft.id)
                  .map((task) => (
                    <label
                      key={task.id}
                      className="flex min-h-8 cursor-pointer items-center gap-2 text-xs"
                    >
                      <input
                        type="checkbox"
                        className="h-4 w-4"
                        checked={draft.dependencyTaskIds.includes(task.id)}
                        onChange={() =>
                          patch({
                            dependencyTaskIds: draft.dependencyTaskIds.includes(task.id)
                              ? draft.dependencyTaskIds.filter((id) => id !== task.id)
                              : [...draft.dependencyTaskIds, task.id],
                          })
                        }
                      />
                      {task.title}
                    </label>
                  ))}
              </div>
            </Field>
          </div>
          <div className="sm:col-span-2 space-y-2">
            <Label>{T.fields.checklist}</Label>
            {draft.checklist.map((item) => (
              <div key={item.id} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  checked={item.done}
                  aria-label={item.title}
                  onChange={() =>
                    patch({
                      checklist: draft.checklist.map((entry) =>
                        entry.id === item.id ? { ...entry, done: !entry.done } : entry,
                      ),
                    })
                  }
                />
                <Input
                  value={item.title}
                  placeholder={T.fields.checklistPlaceholder}
                  onChange={(e) =>
                    patch({
                      checklist: draft.checklist.map((entry) =>
                        entry.id === item.id ? { ...entry, title: e.target.value } : entry,
                      ),
                    })
                  }
                />
                <Button
                  size="sm"
                  variant="ghost"
                  className="min-h-10 cursor-pointer"
                  aria-label={STRINGS.common.delete}
                  onClick={() =>
                    patch({ checklist: draft.checklist.filter((entry) => entry.id !== item.id) })
                  }
                >
                  <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
            <Button
              size="sm"
              variant="outline"
              className="min-h-10 cursor-pointer"
              onClick={() =>
                patch({ checklist: [...draft.checklist, { id: uid(), title: "", done: false }] })
              }
            >
              <Plus aria-hidden="true" className="mr-1 h-3.5 w-3.5" /> {T.fields.addChecklistItem}
            </Button>
          </div>
          <div className="sm:col-span-2 space-y-2">
            <Label>{T.fields.attachments}</Label>
            {draft.attachments.map((attachment) => (
              <div key={attachment.id} className="grid gap-2 sm:grid-cols-2">
                <Input
                  value={attachment.label}
                  placeholder={T.fields.attachmentLabel}
                  aria-label={T.fields.attachmentLabel}
                  onChange={(e) =>
                    patch({
                      attachments: draft.attachments.map((entry) =>
                        entry.id === attachment.id ? { ...entry, label: e.target.value } : entry,
                      ),
                    })
                  }
                />
                <Input
                  value={attachment.url}
                  placeholder={T.fields.attachmentUrl}
                  aria-label={T.fields.attachmentUrl}
                  onChange={(e) =>
                    patch({
                      attachments: draft.attachments.map((entry) =>
                        entry.id === attachment.id ? { ...entry, url: e.target.value } : entry,
                      ),
                    })
                  }
                />
              </div>
            ))}
            <Button
              size="sm"
              variant="outline"
              className="min-h-10 cursor-pointer"
              onClick={() =>
                patch({ attachments: [...draft.attachments, { id: uid(), label: "", url: "" }] })
              }
            >
              <Plus aria-hidden="true" className="mr-1 h-3.5 w-3.5" /> {T.fields.addAttachment}
            </Button>
          </div>
          <div className="sm:col-span-2 space-y-2">
            <Label>{T.fields.comments}</Label>
            {draft.comments.map((comment) => (
              <p key={comment.id} className="rounded-lg bg-muted/40 p-2 text-xs">
                {comment.authorName ? `${comment.authorName}: ` : ""}
                {comment.body}
                <span className="block text-muted-foreground">
                  {comment.createdAt.slice(0, 16).replace("T", " ")}
                </span>
              </p>
            ))}
            <Input
              value={commentAuthor}
              placeholder={T.fields.commentAuthor}
              aria-label={T.fields.commentAuthor}
              onChange={(e) => setCommentAuthor(e.target.value)}
            />
            <Textarea
              rows={DOCUMENTATION_LAYOUT.shortRows}
              value={commentBody}
              placeholder={T.fields.commentPlaceholder}
              aria-label={T.fields.comments}
              onChange={(e) => setCommentBody(e.target.value)}
            />
            <Button
              size="sm"
              variant="outline"
              className="min-h-10 cursor-pointer"
              disabled={!commentBody.trim()}
              onClick={() => {
                patch({
                  comments: [
                    ...draft.comments,
                    {
                      id: uid(),
                      authorName: commentAuthor.trim(),
                      body: commentBody.trim(),
                      createdAt: new Date().toISOString(),
                    },
                  ],
                });
                setCommentBody("");
              }}
            >
              {T.fields.addComment}
            </Button>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" className="min-h-11 cursor-pointer" onClick={onClose}>
            {T.fields.cancel}
          </Button>
          <Button className="min-h-11 cursor-pointer" onClick={onSave}>
            {T.fields.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ExecutionEditor({
  draft,
  state,
  onChange,
  onSave,
  onClose,
}: {
  draft: ExecutionRecord;
  state: AppState;
  onChange: (draft: ExecutionRecord) => void;
  onSave: () => void;
  onClose: () => void;
}) {
  const patch = (values: Partial<ExecutionRecord>) => onChange({ ...draft, ...values });
  const localValue = (iso: string) => (iso ? iso.slice(0, 16) : "");
  const fromLocal = (value: string) => (value ? new Date(value).toISOString() : "");
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{T.recordExecution}</DialogTitle>
          <DialogDescription>{T.executionsDescription}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={T.executionFields.activity}>
            <select
              className={selectClass}
              value={draft.activityId ?? ""}
              onChange={(e) => patch({ activityId: e.target.value || null })}
            >
              <option value="">{T.fields.none}</option>
              {state.activities.map((activity) => (
                <option key={activity.id} value={activity.id}>
                  {activity.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={T.executionFields.task}>
            <select
              className={selectClass}
              value={draft.taskId ?? ""}
              onChange={(e) => patch({ taskId: e.target.value || null })}
            >
              <option value="">{T.fields.none}</option>
              {state.tasks.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.title}
                </option>
              ))}
            </select>
          </Field>
          <Field label={T.executionFields.startedAt}>
            <Input
              type="datetime-local"
              value={localValue(draft.startedAt)}
              onChange={(e) => patch({ startedAt: fromLocal(e.target.value) })}
            />
          </Field>
          <Field label={T.executionFields.endedAt}>
            <Input
              type="datetime-local"
              value={localValue(draft.endedAt)}
              onChange={(e) => patch({ endedAt: fromLocal(e.target.value) })}
            />
          </Field>
          <Field label={T.executionFields.executorRole}>
            <select
              className={selectClass}
              value={draft.executorRoleId ?? ""}
              onChange={(e) => patch({ executorRoleId: e.target.value || null })}
            >
              <option value="">{T.fields.none}</option>
              {state.roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={T.executionFields.executorName}>
            <Input
              value={draft.executorName}
              onChange={(e) => patch({ executorName: e.target.value })}
            />
          </Field>
          <Field label={T.executionFields.executorContact}>
            <select
              className={selectClass}
              value={draft.executorContactId ?? ""}
              onChange={(e) => patch({ executorContactId: e.target.value || null })}
            >
              <option value="">{T.fields.none}</option>
              {state.contacts.map((contact) => (
                <option key={contact.id} value={contact.id}>
                  {contact.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={T.executionFields.durationMinutes}>
            <Input
              type="number"
              min={0}
              value={draft.actualDurationMinutes ?? ""}
              onChange={(e) =>
                patch({
                  actualDurationMinutes: e.target.value === "" ? null : Number(e.target.value),
                })
              }
            />
          </Field>
          <Field label={T.executionFields.actualCost}>
            <Input
              type="number"
              min={0}
              value={draft.actualCost}
              onChange={(e) => patch({ actualCost: Number(e.target.value) || 0 })}
            />
          </Field>
          <Field label={T.executionFields.outcome}>
            <select
              className={selectClass}
              value={draft.outcome}
              onChange={(e) => patch({ outcome: e.target.value as ExecutionRecord["outcome"] })}
            >
              {EXECUTION_OUTCOMES.map((outcome) => (
                <option key={outcome} value={outcome}>
                  {T.outcome[outcome]}
                </option>
              ))}
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Field label={T.executionFields.outcomeNotes}>
              <Textarea
                rows={DOCUMENTATION_LAYOUT.shortRows}
                value={draft.outcomeNotes}
                onChange={(e) => patch({ outcomeNotes: e.target.value })}
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label={T.executionFields.blockers}>
              <Textarea
                rows={DOCUMENTATION_LAYOUT.shortRows}
                value={draft.blockers}
                onChange={(e) => patch({ blockers: e.target.value })}
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label={T.executionFields.notes}>
              <Textarea
                rows={DOCUMENTATION_LAYOUT.shortRows}
                value={draft.notes}
                onChange={(e) => patch({ notes: e.target.value })}
              />
            </Field>
          </div>
          <div className="sm:col-span-2 space-y-2">
            <Label>{T.executionFields.handoffs}</Label>
            {draft.handoffs.map((handoff) => (
              <div key={handoff.id} className="grid gap-2 sm:grid-cols-3">
                <select
                  className={selectClass}
                  aria-label={T.executionFields.handoffToRole}
                  value={handoff.toRoleId ?? ""}
                  onChange={(e) =>
                    patch({
                      handoffs: draft.handoffs.map((entry) =>
                        entry.id === handoff.id
                          ? { ...entry, toRoleId: e.target.value || null }
                          : entry,
                      ),
                    })
                  }
                >
                  <option value="">{T.fields.none}</option>
                  {state.roles.map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.name}
                    </option>
                  ))}
                </select>
                <Input
                  value={handoff.toPersonName}
                  placeholder={T.executionFields.handoffToPerson}
                  aria-label={T.executionFields.handoffToPerson}
                  onChange={(e) =>
                    patch({
                      handoffs: draft.handoffs.map((entry) =>
                        entry.id === handoff.id
                          ? { ...entry, toPersonName: e.target.value }
                          : entry,
                      ),
                    })
                  }
                />
                <Input
                  value={handoff.note}
                  placeholder={T.executionFields.handoffNote}
                  aria-label={T.executionFields.handoffNote}
                  onChange={(e) =>
                    patch({
                      handoffs: draft.handoffs.map((entry) =>
                        entry.id === handoff.id ? { ...entry, note: e.target.value } : entry,
                      ),
                    })
                  }
                />
              </div>
            ))}
            <Button
              size="sm"
              variant="outline"
              className="min-h-10 cursor-pointer"
              onClick={() =>
                patch({
                  handoffs: [
                    ...draft.handoffs,
                    {
                      id: uid(),
                      toRoleId: null,
                      toPersonName: "",
                      note: "",
                      at: new Date().toISOString(),
                    },
                  ],
                })
              }
            >
              <Plus aria-hidden="true" className="mr-1 h-3.5 w-3.5" />{" "}
              {T.executionFields.addHandoff}
            </Button>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" className="min-h-11 cursor-pointer" onClick={onClose}>
            {T.fields.cancel}
          </Button>
          <Button className="min-h-11 cursor-pointer" onClick={onSave}>
            {T.executionFields.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RoutineEditor({
  draft,
  state,
  onChange,
  onSave,
  onClose,
}: {
  draft: Routine;
  state: AppState;
  onChange: (draft: Routine) => void;
  onSave: () => void;
  onClose: () => void;
}) {
  const patch = (values: Partial<Routine>) => onChange({ ...draft, ...values });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {state.routines.some((r) => r.id === draft.id) ? T.editRoutine : T.addRoutine}
          </DialogTitle>
          <DialogDescription>{T.routinesDescription}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field label={T.routineFields.title}>
              <Input value={draft.title} onChange={(e) => patch({ title: e.target.value })} />
            </Field>
          </div>
          <Field label={T.routineFields.kind}>
            <select
              className={selectClass}
              value={draft.kind}
              onChange={(e) => patch({ kind: e.target.value as Routine["kind"] })}
            >
              {ROUTINE_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {T.routineKind[kind]}
                </option>
              ))}
            </select>
          </Field>
          <Field label={T.routineFields.cadence}>
            <select
              className={selectClass}
              value={draft.cadence}
              onChange={(e) => patch({ cadence: e.target.value as Routine["cadence"] })}
            >
              {ROUTINE_CADENCES.map((cadence) => (
                <option key={cadence} value={cadence}>
                  {T.routineCadence[cadence]}
                </option>
              ))}
            </select>
          </Field>
          {draft.cadence === "weekly" && (
            <Field label={T.routineFields.weekday}>
              <select
                className={selectClass}
                value={draft.weekday}
                onChange={(e) => patch({ weekday: Number(e.target.value) })}
              >
                {T.weekdays.map((day, index) => (
                  <option key={day} value={index}>
                    {day}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label={T.routineFields.activity}>
            <select
              className={selectClass}
              value={draft.activityId ?? ""}
              onChange={(e) => patch({ activityId: e.target.value || null })}
            >
              <option value="">{T.fields.none}</option>
              {state.activities.map((activity) => (
                <option key={activity.id} value={activity.id}>
                  {activity.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={T.routineFields.role}>
            <select
              className={selectClass}
              value={draft.roleId ?? ""}
              onChange={(e) => patch({ roleId: e.target.value || null })}
            >
              <option value="">{T.fields.none}</option>
              {state.roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label={T.routineFields.reminderTime}>
            <Input
              type="time"
              value={draft.reminderTime}
              onChange={(e) => patch({ reminderTime: e.target.value })}
            />
          </Field>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={draft.enabled}
              onChange={() => patch({ enabled: !draft.enabled })}
            />
            {T.routineFields.enabled}
          </label>
          <div className="sm:col-span-2">
            <Field label={T.routineFields.notes}>
              <Textarea
                rows={DOCUMENTATION_LAYOUT.shortRows}
                value={draft.notes}
                onChange={(e) => patch({ notes: e.target.value })}
              />
            </Field>
          </div>
          <div className="sm:col-span-2 space-y-2">
            <Label>{T.fields.checklist}</Label>
            {draft.checklist.map((item) => (
              <div key={item.id} className="flex items-center gap-2">
                <Input
                  value={item.title}
                  placeholder={T.fields.checklistPlaceholder}
                  aria-label={T.fields.checklist}
                  onChange={(e) =>
                    patch({
                      checklist: draft.checklist.map((entry) =>
                        entry.id === item.id ? { ...entry, title: e.target.value } : entry,
                      ),
                    })
                  }
                />
                <Button
                  size="sm"
                  variant="ghost"
                  className="min-h-10 cursor-pointer"
                  aria-label={STRINGS.common.delete}
                  onClick={() =>
                    patch({ checklist: draft.checklist.filter((entry) => entry.id !== item.id) })
                  }
                >
                  <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
            <Button
              size="sm"
              variant="outline"
              className="min-h-10 cursor-pointer"
              onClick={() =>
                patch({ checklist: [...draft.checklist, { id: uid(), title: "", done: false }] })
              }
            >
              <Plus aria-hidden="true" className="mr-1 h-3.5 w-3.5" /> {T.fields.addChecklistItem}
            </Button>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" className="min-h-11 cursor-pointer" onClick={onClose}>
            {T.fields.cancel}
          </Button>
          <Button className="min-h-11 cursor-pointer" onClick={onSave}>
            {T.routineFields.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
