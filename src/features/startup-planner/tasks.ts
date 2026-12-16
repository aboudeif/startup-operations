import {
  DEFAULT_EXECUTION_OUTCOME,
  DEFAULT_TASK_PRIORITY,
  DEFAULT_TASK_STATUS,
  EXECUTION_LIMITS,
  MINUTES_PER_HOUR,
  TASK_CLOSED_STATUSES,
  TASK_PLANNING,
  TASK_PRIORITY_WEIGHT,
  TASK_RECURRENCE_LIMITS,
  WEEKDAY_INDEX,
  type TaskView,
} from "../../config/app-config";
import { uid } from "./helpers";
import type { Activity, AppState, ExecutionRecord, OperationalTask, Routine } from "./types";

/**
 * Operational Tasks & Execution domain logic (M14, docs/TASK_MODEL.md).
 * Pure and React-free: task planning views, dependency/recurrence
 * rules, routine due dates, local reminders, and planned-vs-actual
 * aggregation over execution records. Dates are local ISO calendar
 * dates (YYYY-MM-DD); "today" is always injected so rules are
 * testable and timezone behaviour is explicit (local day, like 5S).
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MS_PER_MINUTE = 60 * 1000;

/** Local ISO calendar date for a Date (never UTC-shifted). */
export function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function todayIso(now: Date = new Date()): string {
  return toIsoDate(now);
}

/** Parse an ISO calendar date as a local date; null when invalid. */
export function parseIsoDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return toIsoDate(date) === value ? date : null;
}

/** Shift an ISO date by whole days (DST-safe via local calendar math). */
export function addDays(isoDate: string, days: number): string {
  const date = parseIsoDate(isoDate);
  if (!date) return isoDate;
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number | null {
  const start = parseIsoDate(from);
  const end = parseIsoDate(to);
  if (!start || !end) return null;
  return Math.round((end.getTime() - start.getTime()) / MS_PER_DAY);
}

export function createTask(now: Date = new Date()): OperationalTask {
  const timestamp = now.toISOString();
  return {
    id: uid(),
    title: "",
    description: "",
    status: DEFAULT_TASK_STATUS,
    priority: DEFAULT_TASK_PRIORITY,
    startDate: "",
    dueDate: "",
    completedAt: null,
    assignedRoleId: null,
    assignedPersonName: "",
    contactId: null,
    activityId: null,
    productId: null,
    roadmapItemId: null,
    dependencyTaskIds: [],
    recurrence: "none",
    recurrenceInterval: TASK_RECURRENCE_LIMITS.interval.default,
    recurrenceEndDate: "",
    attachments: [],
    checklist: [],
    comments: [],
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function createExecution(
  activity: Activity | null,
  now: Date = new Date(),
): ExecutionRecord {
  return {
    id: uid(),
    activityId: activity?.id ?? null,
    activityNameSnapshot: activity?.name ?? "",
    taskId: null,
    startedAt: now.toISOString(),
    endedAt: "",
    executorRoleId: null,
    executorName: "",
    executorContactId: null,
    actualDurationMinutes: null,
    actualCost: EXECUTION_LIMITS.cost.default,
    outcome: DEFAULT_EXECUTION_OUTCOME,
    outcomeNotes: "",
    blockers: "",
    notes: "",
    handoffs: [],
    createdAt: now.toISOString(),
  };
}

export function createRoutine(now: Date = new Date()): Routine {
  const timestamp = now.toISOString();
  return {
    id: uid(),
    title: "",
    kind: "daily-task",
    cadence: "daily",
    weekday: WEEKDAY_INDEX.default,
    activityId: null,
    roleId: null,
    checklist: [],
    reminderTime: "",
    notes: "",
    enabled: true,
    lastCompletedDate: "",
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function isTaskClosed(task: OperationalTask): boolean {
  return TASK_CLOSED_STATUSES.includes(task.status);
}

/** Open task whose due date is before today (due today is not overdue). */
export function isTaskOverdue(task: OperationalTask, today: string): boolean {
  return !isTaskClosed(task) && task.dueDate !== "" && task.dueDate < today;
}

/** Open task due today or within the configured upcoming window. */
export function isTaskUpcoming(
  task: OperationalTask,
  today: string,
  windowDays: number = TASK_PLANNING.upcomingWindowDays,
): boolean {
  if (isTaskClosed(task) || task.dueDate === "") return false;
  const delta = daysBetween(today, task.dueDate);
  return delta !== null && delta >= 0 && delta <= windowDays;
}

/** Dependencies that are not done yet (missing ones never block). */
export function openDependencies(
  task: OperationalTask,
  tasks: OperationalTask[],
): OperationalTask[] {
  const byId = new Map(tasks.map((item) => [item.id, item]));
  return task.dependencyTaskIds
    .map((id) => byId.get(id))
    .filter((item): item is OperationalTask => item !== undefined && item.status !== "done");
}

export function isTaskBlockedByDependencies(
  task: OperationalTask,
  tasks: OperationalTask[],
): boolean {
  return openDependencies(task, tasks).length > 0;
}

/**
 * Would making `taskId` depend on `dependencyIds` create a cycle?
 * Walks the dependency graph from each candidate; reaching `taskId`
 * (or the task depending on itself) is a cycle.
 */
export function dependencyCreatesCycle(
  tasks: OperationalTask[],
  taskId: string,
  dependencyIds: string[],
): boolean {
  if (dependencyIds.includes(taskId)) return true;
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const visited = new Set<string>();
  const stack = [...dependencyIds];
  while (stack.length > 0) {
    const current = stack.pop() as string;
    if (current === taskId) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    stack.push(...(byId.get(current)?.dependencyTaskIds ?? []));
  }
  return false;
}

/** Next occurrence date for a recurring task, or null when it ends. */
export function nextRecurrenceDate(task: OperationalTask): string | null {
  if (task.recurrence === "none") return null;
  const base = task.dueDate || task.startDate;
  if (!base || !parseIsoDate(base)) return null;
  const interval = Math.min(
    TASK_RECURRENCE_LIMITS.interval.max,
    Math.max(TASK_RECURRENCE_LIMITS.interval.min, task.recurrenceInterval),
  );
  let next: string;
  if (task.recurrence === "daily") next = addDays(base, interval);
  else if (task.recurrence === "weekly") next = addDays(base, interval * 7);
  else {
    const date = parseIsoDate(base) as Date;
    const day = date.getDate();
    date.setDate(1);
    date.setMonth(date.getMonth() + interval);
    // Clamp to the target month's last day (Jan 31 -> Feb 28).
    const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    date.setDate(Math.min(day, lastDay));
    next = toIsoDate(date);
  }
  if (task.recurrenceEndDate && next > task.recurrenceEndDate) return null;
  return next;
}

/**
 * Complete a task. A recurring task also spawns its next occurrence
 * (fresh checklist/comments state, shifted dates, same links) unless
 * the recurrence has ended. Returns the full next task list.
 */
export function completeTask(
  tasks: OperationalTask[],
  taskId: string,
  now: Date = new Date(),
): OperationalTask[] {
  const task = tasks.find((item) => item.id === taskId);
  if (!task) return tasks;
  const timestamp = now.toISOString();
  const completed: OperationalTask = {
    ...task,
    status: "done",
    completedAt: timestamp,
    updatedAt: timestamp,
  };
  const nextDate = nextRecurrenceDate(task);
  const next = tasks.map((item) => (item.id === taskId ? completed : item));
  if (!nextDate) return next;
  const shift = task.dueDate && task.startDate ? daysBetween(task.startDate, task.dueDate) : null;
  const occurrence: OperationalTask = {
    ...task,
    id: uid(),
    status: DEFAULT_TASK_STATUS,
    completedAt: null,
    dueDate: task.dueDate ? nextDate : "",
    startDate: task.startDate
      ? task.dueDate && shift !== null
        ? addDays(nextDate, -shift)
        : nextDate
      : "",
    checklist: task.checklist.map((item) => ({ ...item, id: uid(), done: false })),
    comments: [],
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  return [...next, occurrence];
}

/** Sort for planning lists: overdue first, then due date, priority. */
export function sortTasks(tasks: OperationalTask[], today: string): OperationalTask[] {
  return [...tasks].sort((a, b) => {
    const closedDelta = Number(isTaskClosed(a)) - Number(isTaskClosed(b));
    if (closedDelta !== 0) return closedDelta;
    const overdueDelta = Number(isTaskOverdue(b, today)) - Number(isTaskOverdue(a, today));
    if (overdueDelta !== 0) return overdueDelta;
    const dueA = a.dueDate || "9999-12-31";
    const dueB = b.dueDate || "9999-12-31";
    if (dueA !== dueB) return dueA < dueB ? -1 : 1;
    const priorityDelta = TASK_PRIORITY_WEIGHT[b.priority] - TASK_PRIORITY_WEIGHT[a.priority];
    if (priorityDelta !== 0) return priorityDelta;
    return a.createdAt < b.createdAt ? -1 : 1;
  });
}

export interface TaskGroup {
  /** Group key: entity ID, or "" for unassigned/none. */
  key: string;
  tasks: OperationalTask[];
}

function groupBy(tasks: OperationalTask[], keyOf: (task: OperationalTask) => string): TaskGroup[] {
  const groups = new Map<string, OperationalTask[]>();
  for (const task of tasks) {
    const key = keyOf(task);
    groups.set(key, [...(groups.get(key) ?? []), task]);
  }
  return [...groups.entries()]
    .map(([key, grouped]) => ({ key, tasks: grouped }))
    .sort((a, b) => (a.key === "" ? 1 : b.key === "" ? -1 : a.key < b.key ? -1 : 1));
}

export interface TaskViewContext {
  today: string;
  /** Role "My Tasks" filters by (settings.myRoleId). */
  myRoleId: string | null;
  /** Current startup's name for the By Startup grouping. */
  startupName: string;
}

/**
 * Resolve one Tasks-tab view. List/board/calendar show every task
 * (the component arranges them); the filtered views return subsets;
 * grouped views return groups. By Startup is a single group: tasks
 * live inside one startup's isolated workspace document, so other
 * startups' tasks are never read here (multi-startup isolation).
 */
export function taskViewGroups(
  view: TaskView,
  tasks: OperationalTask[],
  context: TaskViewContext,
): TaskGroup[] {
  const sorted = sortTasks(tasks, context.today);
  switch (view) {
    case "my-tasks":
      return [
        {
          key: context.myRoleId ?? "",
          tasks: context.myRoleId
            ? sorted.filter((task) => task.assignedRoleId === context.myRoleId)
            : [],
        },
      ];
    case "overdue":
      return [{ key: "overdue", tasks: sorted.filter((t) => isTaskOverdue(t, context.today)) }];
    case "upcoming":
      return [{ key: "upcoming", tasks: sorted.filter((t) => isTaskUpcoming(t, context.today)) }];
    case "by-activity":
      return groupBy(sorted, (task) => task.activityId ?? "");
    case "by-role":
      return groupBy(sorted, (task) => task.assignedRoleId ?? "");
    case "by-startup":
      return [{ key: context.startupName, tasks: sorted }];
    default:
      return [{ key: "all", tasks: sorted }];
  }
}

/** Tasks shown on one calendar day (by due date, else start date). */
export function tasksOnDate(tasks: OperationalTask[], isoDate: string): OperationalTask[] {
  return tasks.filter((task) => (task.dueDate || task.startDate) === isoDate);
}

/** Actual minutes for an execution: explicit value wins, else span. */
export function executionDurationMinutes(record: ExecutionRecord): number | null {
  if (record.actualDurationMinutes !== null) return record.actualDurationMinutes;
  if (!record.startedAt || !record.endedAt) return null;
  const start = Date.parse(record.startedAt);
  const end = Date.parse(record.endedAt);
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return null;
  return Math.round((end - start) / MS_PER_MINUTE);
}

export interface PlannedVsActual {
  activityId: string;
  executionCount: number;
  /** Planned per-run hours (expectedTime, falling back to time). */
  plannedHoursPerRun: number;
  plannedCostPerRun: number;
  /** Averages over executions that recorded the value; null = none. */
  actualHoursPerRun: number | null;
  actualCostPerRun: number | null;
  successCount: number;
}

/**
 * Planned (activity definition metrics) vs actual (execution
 * records) per activity. The definition is never overwritten by
 * actuals — this is a read-only comparison (M14 acceptance).
 */
export function plannedVsActual(state: AppState): PlannedVsActual[] {
  return state.activities
    .map((activity) => {
      const records = state.executions.filter((record) => record.activityId === activity.id);
      const durations = records
        .map(executionDurationMinutes)
        .filter((value): value is number => value !== null);
      return {
        activityId: activity.id,
        executionCount: records.length,
        plannedHoursPerRun: activity.metrics.expectedTime ?? activity.metrics.time,
        plannedCostPerRun: activity.metrics.cost,
        actualHoursPerRun:
          durations.length > 0
            ? durations.reduce((sum, value) => sum + value, 0) / durations.length / MINUTES_PER_HOUR
            : null,
        actualCostPerRun:
          records.length > 0
            ? records.reduce((sum, record) => sum + record.actualCost, 0) / records.length
            : null,
        successCount: records.filter((record) => record.outcome === "success").length,
      };
    })
    .filter((row) => row.executionCount > 0);
}

/** Is a routine due on `today` (cadence day, not yet completed)? */
export function isRoutineDue(routine: Routine, today: string): boolean {
  if (!routine.enabled || routine.lastCompletedDate === today) return false;
  if (routine.cadence === "daily") return true;
  const date = parseIsoDate(today);
  return date !== null && date.getDay() === routine.weekday;
}

/** Next date a routine falls due (today when already due). */
export function nextRoutineDate(routine: Routine, today: string): string {
  if (routine.cadence === "daily") {
    return routine.lastCompletedDate === today ? addDays(today, 1) : today;
  }
  for (let offset = 0; offset <= 7; offset += 1) {
    const candidate = addDays(today, offset);
    if (isRoutineDue(routine, candidate)) return candidate;
  }
  return today;
}

export interface OperationalReminder {
  kind: "overdue-task" | "due-task" | "routine";
  /** Task or routine ID. */
  id: string;
  title: string;
  /** ISO date the reminder refers to. */
  date: string;
  /** Local reminder time "HH:MM" when set (routines). */
  time: string;
}

/**
 * Local operational reminders (M14): overdue tasks, tasks due within
 * the reminder window, and routines due today/tomorrow. Computed
 * from source data on-device — no server, no copies.
 */
export function operationalReminders(
  state: AppState,
  today: string,
  windowDays: number = TASK_PLANNING.reminderWindowDays,
): OperationalReminder[] {
  const reminders: OperationalReminder[] = [];
  for (const task of sortTasks(state.tasks, today)) {
    if (isTaskOverdue(task, today)) {
      reminders.push({
        kind: "overdue-task",
        id: task.id,
        title: task.title,
        date: task.dueDate,
        time: "",
      });
    } else if (isTaskUpcoming(task, today, windowDays)) {
      reminders.push({
        kind: "due-task",
        id: task.id,
        title: task.title,
        date: task.dueDate,
        time: "",
      });
    }
  }
  for (const routine of state.routines) {
    const next = nextRoutineDate(routine, today);
    const delta = daysBetween(today, next);
    if (routine.enabled && delta !== null && delta >= 0 && delta <= windowDays) {
      reminders.push({
        kind: "routine",
        id: routine.id,
        title: routine.title,
        date: next,
        time: routine.reminderTime,
      });
    }
  }
  return reminders;
}
