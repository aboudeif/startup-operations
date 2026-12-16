import {
  FIVE_S_REPORT,
  LEGACY_WORKSPACE_KEYS,
  STORAGE_KEYS,
  type WorkspaceKeys,
} from "../../config/app-config";
import {
  defaultStorage,
  loadBackupDocument,
  loadStoredDocument,
  parsePayload,
  writeEnvelope,
  type PayloadParseResult,
  type SaveResult,
  type StorageLike,
  type StoredDocumentResult,
} from "./envelope";
import { uid } from "./helpers";
import {
  DEFAULT_FIVE_S_PRIORITY,
  FIVE_S_PRIORITIES,
  FIVE_S_SECTION_KEYS,
  type FiveSPriority,
  type FiveSSectionKey,
  type FiveSState,
  type FiveSTask,
} from "./five-s-types";

export const FIVE_S_STORAGE_KEY = STORAGE_KEYS.fiveS;

export function createEmptyFiveSState(): FiveSState {
  return {
    sort: [],
    setInOrder: [],
    shine: [],
    standardize: [],
    sustain: [],
  };
}

export const EMPTY_FIVE_S_STATE: FiveSState = createEmptyFiveSState();

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Accept only real ISO calendar dates (YYYY-MM-DD); anything else is unset. */
export function sanitizeDueDate(value: unknown): string | null {
  if (typeof value !== "string" || !ISO_DATE_PATTERN.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value
    ? null
    : value;
}

export function sanitizePriority(value: unknown): FiveSPriority {
  return FIVE_S_PRIORITIES.includes(value as FiveSPriority)
    ? (value as FiveSPriority)
    : DEFAULT_FIVE_S_PRIORITY;
}

function sanitizeTimestamp(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function sanitizeOwnerRoleId(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

function sanitizeTask(task: unknown): FiveSTask | null {
  if (!task || typeof task !== "object") return null;

  const raw = task as Partial<FiveSTask>;
  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  if (!title) return null;

  const now = new Date().toISOString();
  const createdAt = typeof raw.createdAt === "string" && raw.createdAt ? raw.createdAt : now;
  const updatedAt = typeof raw.updatedAt === "string" && raw.updatedAt ? raw.updatedAt : now;
  const completed = Boolean(raw.completed);
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : uid(),
    title,
    completed,
    // Schema v5 migration: a legacy completed task has no completedAt;
    // its last update is the best completion estimate. Open tasks never
    // carry a completion timestamp.
    completedAt: completed ? (sanitizeTimestamp(raw.completedAt) ?? updatedAt) : null,
    createdAt,
    updatedAt,
    // Tasks saved before owner/due-date/priority existed get safe defaults.
    ownerRoleId: sanitizeOwnerRoleId(raw.ownerRoleId),
    dueDate: sanitizeDueDate(raw.dueDate),
    priority: sanitizePriority(raw.priority),
    sourceActivityId:
      typeof raw.sourceActivityId === "string" && raw.sourceActivityId
        ? raw.sourceActivityId
        : undefined,
    sourceSubtaskId:
      typeof raw.sourceSubtaskId === "string" && raw.sourceSubtaskId
        ? raw.sourceSubtaskId
        : undefined,
  };
}

export function sanitizeFiveSState(data: unknown): FiveSState {
  const raw = (data ?? {}) as Partial<Record<FiveSSectionKey, unknown>>;

  return FIVE_S_SECTION_KEYS.reduce<FiveSState>((accumulator, key) => {
    const tasks = Array.isArray(raw[key]) ? raw[key] : [];
    accumulator[key] = tasks.map(sanitizeTask).filter((task): task is FiveSTask => Boolean(task));
    return accumulator;
  }, createEmptyFiveSState());
}

/**
 * A payload "looks like" a 5S board when it is an object carrying at
 * least one section array. Anything else is corrupt/wrong-shape.
 */
export function isFiveSShape(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return FIVE_S_SECTION_KEYS.some((key) => Array.isArray(record[key]));
}

/** Classify a raw 5S payload (stored or exported file contents). */
export function parseFiveSPayload(raw: string): PayloadParseResult {
  return parsePayload(raw, isFiveSShape);
}

/**
 * Sanitize untrusted 5S data. Cross-references into the planner
 * (owner/source) are repaired by the workspace integrity layer when
 * the planner is known; duplicate task IDs are fixed here so the
 * board is always internally consistent.
 */
export function toFiveSState(data: unknown): { state: FiveSState; issueCount: number } {
  const sanitized = sanitizeFiveSState(data);
  const seen = new Set<string>();
  let issueCount = 0;
  const state = FIVE_S_SECTION_KEYS.reduce<FiveSState>((accumulator, key) => {
    accumulator[key] = sanitized[key].map((task) => {
      if (!seen.has(task.id)) {
        seen.add(task.id);
        return task;
      }
      issueCount += 1;
      const replacement = { ...task, id: uid() };
      seen.add(replacement.id);
      return replacement;
    });
    return accumulator;
  }, createEmptyFiveSState());
  return { state, issueCount };
}

export type FiveSLoadResult = StoredDocumentResult<FiveSState>;

/**
 * Load the 5S board, distinguishing none / valid / corrupt /
 * unsupported. Corrupt or unsupported data is preserved in the backup
 * slot and reported — never silently replaced with an empty board.
 * Legacy v1.0.0 raw data migrates losslessly (`migrated: true`).
 */
export function loadFiveS(
  storage: StorageLike | null = defaultStorage(),
  keys: WorkspaceKeys = LEGACY_WORKSPACE_KEYS,
): FiveSLoadResult {
  return loadStoredDocument({
    storage,
    key: keys.fiveS,
    backupKey: keys.fiveSBackup,
    parse: parseFiveSPayload,
    toState: toFiveSState,
  });
}

/** Persist the 5S board in the current envelope. Failures are reported. */
export function saveFiveSState(
  state: FiveSState,
  storage: StorageLike | null = defaultStorage(),
  keys: WorkspaceKeys = LEGACY_WORKSPACE_KEYS,
): SaveResult {
  return writeEnvelope(storage, keys.fiveS, state);
}

/** Classify the 5S backup slot (null when no backup exists). */
export function loadFiveSBackup(
  storage: StorageLike | null = defaultStorage(),
  keys: WorkspaceKeys = LEGACY_WORKSPACE_KEYS,
): FiveSLoadResult | null {
  return loadBackupDocument({
    storage,
    backupKey: keys.fiveSBackup,
    parse: parseFiveSPayload,
    toState: toFiveSState,
  });
}

/**
 * Remove the 5S key. `includeBackup` is for the explicit full reset;
 * recovery "start fresh" keeps the backup.
 */
export function clearFiveSStorage(
  storage: StorageLike | null = defaultStorage(),
  options: { includeBackup?: boolean; keys?: WorkspaceKeys } = {},
): boolean {
  if (!storage) return false;
  const workspaceKeys = options.keys ?? LEGACY_WORKSPACE_KEYS;
  let cleared = true;
  const keys = [workspaceKeys.fiveS, ...(options.includeBackup ? [workspaceKeys.fiveSBackup] : [])];
  for (const key of keys) {
    try {
      storage.removeItem(key);
      if (storage.getItem(key) !== null) cleared = false;
    } catch {
      // Report, never claim a reset removed data it could not remove.
      cleared = false;
    }
  }
  return cleared;
}

export type FiveSTaskDraft = Partial<
  Pick<
    FiveSTask,
    | "completed"
    | "completedAt"
    | "ownerRoleId"
    | "dueDate"
    | "priority"
    | "sourceActivityId"
    | "sourceSubtaskId"
  >
>;

export function createFiveSTask(title: string, metadata?: FiveSTaskDraft): FiveSTask {
  const now = new Date().toISOString();
  return {
    id: uid(),
    title: title.trim(),
    completed: metadata?.completed ?? false,
    completedAt: metadata?.completed ? (sanitizeTimestamp(metadata.completedAt) ?? now) : null,
    createdAt: now,
    updatedAt: now,
    ownerRoleId: sanitizeOwnerRoleId(metadata?.ownerRoleId),
    dueDate: sanitizeDueDate(metadata?.dueDate),
    priority: sanitizePriority(metadata?.priority),
    sourceActivityId: metadata?.sourceActivityId,
    sourceSubtaskId: metadata?.sourceSubtaskId,
  };
}

export function updateFiveSTask(task: FiveSTask, patch: Partial<FiveSTask>): FiveSTask {
  const next: FiveSTask = { ...task, ...patch, id: task.id, createdAt: task.createdAt };
  if (patch.title !== undefined) next.title = patch.title.trim() || task.title;
  if (patch.ownerRoleId !== undefined) next.ownerRoleId = sanitizeOwnerRoleId(patch.ownerRoleId);
  if (patch.dueDate !== undefined) next.dueDate = sanitizeDueDate(patch.dueDate);
  if (patch.priority !== undefined) next.priority = sanitizePriority(patch.priority);
  const now = new Date().toISOString();
  if (patch.completed !== undefined && patch.completed !== task.completed) {
    // Completion history: stamp on completion, clear on reopen.
    next.completedAt = patch.completed ? (sanitizeTimestamp(patch.completedAt) ?? now) : null;
  } else if (patch.completedAt !== undefined) {
    next.completedAt = next.completed ? sanitizeTimestamp(patch.completedAt) : null;
  }
  if (!next.completed) next.completedAt = null;
  next.updatedAt = now;
  return next;
}

/**
 * Move a task to another section. A task lives in exactly one section:
 * every copy of the id is removed from every section before the task
 * is appended once to the target, so a move can never duplicate it
 * (even if the board somehow held copies). Moving within the same
 * section, or a missing task, is a no-op returning the same state.
 */
export function moveFiveSTask(
  state: FiveSState,
  from: FiveSSectionKey,
  to: FiveSSectionKey,
  taskId: string,
) {
  const sourceTask =
    state[from].find((task) => task.id === taskId) ??
    FIVE_S_SECTION_KEYS.flatMap((key) => state[key]).find((task) => task.id === taskId);
  if (!sourceTask) return state;
  const copies = FIVE_S_SECTION_KEYS.reduce(
    (count, key) => count + state[key].filter((task) => task.id === taskId).length,
    0,
  );
  if (from === to && copies === 1 && state[to].some((task) => task.id === taskId)) return state;

  const next = FIVE_S_SECTION_KEYS.reduce<FiveSState>((accumulator, key) => {
    accumulator[key] = state[key].filter((task) => task.id !== taskId);
    return accumulator;
  }, createEmptyFiveSState());
  next[to] = [...next[to], updateFiveSTask(sourceTask, {})];
  return next;
}

export interface FiveSSectionSummary {
  key: FiveSSectionKey;
  total: number;
  completed: number;
  percentage: number;
}

export interface FiveSSummary {
  total: number;
  completed: number;
  percentage: number;
  sections: FiveSSectionSummary[];
}

/** Completion totals overall and per section, for Reports and the 5S tab. */
export function summarizeFiveS(state: FiveSState): FiveSSummary {
  const sections = FIVE_S_SECTION_KEYS.map((key) => {
    const tasks = state[key];
    const completed = tasks.filter((task) => task.completed).length;
    return {
      key,
      total: tasks.length,
      completed,
      percentage: tasks.length ? Math.round((completed / tasks.length) * 100) : 0,
    };
  });
  const total = sections.reduce((sum, section) => sum + section.total, 0);
  const completed = sections.reduce((sum, section) => sum + section.completed, 0);
  return {
    total,
    completed,
    percentage: total ? Math.round((completed / total) * 100) : 0,
    sections,
  };
}

/** Local calendar day as YYYY-MM-DD (overdue is a local-day concept). */
export function localTodayISO(now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function isoDayToUtcMs(isoDay: string): number {
  return new Date(`${isoDay}T00:00:00Z`).getTime();
}

/** Whole days from `fromIsoDay` to `toIsoDay` (negative when earlier). */
export function daysBetweenIsoDays(fromIsoDay: string, toIsoDay: string): number {
  return Math.round((isoDayToUtcMs(toIsoDay) - isoDayToUtcMs(fromIsoDay)) / DAY_MS);
}

export type FiveSDueStatus = "overdue" | "due-today" | "upcoming" | "none" | "completed";

/** Due status of one task against a local today (YYYY-MM-DD). */
export function fiveSDueStatus(task: FiveSTask, today: string): FiveSDueStatus {
  if (task.completed) return "completed";
  if (!task.dueDate) return "none";
  if (task.dueDate < today) return "overdue";
  if (task.dueDate === today) return "due-today";
  return "upcoming";
}

/** Days past due (0 when not overdue). */
export function fiveSDaysOverdue(task: FiveSTask, today: string): number {
  return fiveSDueStatus(task, today) === "overdue" && task.dueDate
    ? daysBetweenIsoDays(task.dueDate, today)
    : 0;
}

export type FiveSTaskValidationError =
  "title-required" | "due-date-invalid" | "owner-unknown" | "priority-invalid";

/**
 * Validate a task edit before saving, so bad input is explained in the
 * UI instead of silently sanitized away. `knownRoleIds` is optional:
 * pass the planner roles to catch a deleted owner.
 */
export function validateFiveSTaskInput(
  input: { title: string; dueDate: string | null; ownerRoleId: string | null; priority: string },
  knownRoleIds?: ReadonlySet<string>,
): FiveSTaskValidationError[] {
  const errors: FiveSTaskValidationError[] = [];
  if (!input.title.trim()) errors.push("title-required");
  if (input.dueDate !== null && sanitizeDueDate(input.dueDate) === null) {
    errors.push("due-date-invalid");
  }
  if (input.ownerRoleId !== null && knownRoleIds && !knownRoleIds.has(input.ownerRoleId)) {
    errors.push("owner-unknown");
  }
  if (!FIVE_S_PRIORITIES.includes(input.priority as FiveSPriority)) {
    errors.push("priority-invalid");
  }
  return errors;
}

export interface FiveSOverdueEntry {
  taskId: string;
  title: string;
  section: FiveSSectionKey;
  dueDate: string;
  daysOverdue: number;
  priority: FiveSPriority;
  ownerRoleId: string | null;
}

export interface FiveSPriorityDistributionEntry {
  priority: FiveSPriority;
  total: number;
  open: number;
  completed: number;
}

export interface FiveSTrendWeek {
  /** Monday of the week, YYYY-MM-DD (local). */
  weekStart: string;
  completed: number;
  /** Completed in or before this week, within the trend window. */
  cumulative: number;
}

export interface FiveSReport {
  summary: FiveSSummary;
  overdue: FiveSOverdueEntry[];
  dueTodayCount: number;
  priorityDistribution: FiveSPriorityDistributionEntry[];
  completionTrend: FiveSTrendWeek[];
}

function mondayOfIsoDay(isoDay: string): string {
  const date = new Date(`${isoDay}T00:00:00Z`);
  const day = date.getUTCDay(); // 0 = Sunday
  const offset = day === 0 ? 6 : day - 1;
  return new Date(date.getTime() - offset * DAY_MS).toISOString().slice(0, 10);
}

/**
 * Reporting over the board (M5): overdue summary, priority
 * distribution, section progress (in `summary.sections`), and the
 * completion trend from `completedAt` history over the last
 * `FIVE_S_REPORT.trendWeeks` Monday-start weeks ending this week.
 */
export function fiveSReport(state: FiveSState, today: string = localTodayISO()): FiveSReport {
  const overdue: FiveSOverdueEntry[] = [];
  let dueTodayCount = 0;
  const priorityDistribution = FIVE_S_PRIORITIES.map((priority) => ({
    priority,
    total: 0,
    open: 0,
    completed: 0,
  }));
  const byPriority = new Map(priorityDistribution.map((entry) => [entry.priority, entry]));

  for (const section of FIVE_S_SECTION_KEYS) {
    for (const task of state[section]) {
      const entry = byPriority.get(task.priority)!;
      entry.total += 1;
      if (task.completed) entry.completed += 1;
      else entry.open += 1;
      const status = fiveSDueStatus(task, today);
      if (status === "overdue" && task.dueDate) {
        overdue.push({
          taskId: task.id,
          title: task.title,
          section,
          dueDate: task.dueDate,
          daysOverdue: fiveSDaysOverdue(task, today),
          priority: task.priority,
          ownerRoleId: task.ownerRoleId,
        });
      } else if (status === "due-today") {
        dueTodayCount += 1;
      }
    }
  }
  overdue.sort((a, b) => b.daysOverdue - a.daysOverdue || a.title.localeCompare(b.title));

  const thisMonday = mondayOfIsoDay(today);
  const completionTrend: FiveSTrendWeek[] = [];
  let cumulative = 0;
  for (let index = FIVE_S_REPORT.trendWeeks - 1; index >= 0; index -= 1) {
    const weekStart = new Date(isoDayToUtcMs(thisMonday) - index * 7 * DAY_MS)
      .toISOString()
      .slice(0, 10);
    const weekEnd = new Date(isoDayToUtcMs(weekStart) + 7 * DAY_MS).toISOString().slice(0, 10);
    const completed = FIVE_S_SECTION_KEYS.flatMap((key) => state[key]).filter((task) => {
      if (!task.completedAt) return false;
      const day = localTodayISO(new Date(task.completedAt));
      return day >= weekStart && day < weekEnd;
    }).length;
    cumulative += completed;
    completionTrend.push({ weekStart, completed, cumulative });
  }

  return {
    summary: summarizeFiveS(state),
    overdue,
    dueTodayCount,
    priorityDistribution,
    completionTrend,
  };
}

/**
 * Improved export report (M5): the envelope data keeps the board
 * sections at top level (so the file stays restorable as a 5S board)
 * and adds a `report` block — generated timestamp, summary, overdue
 * tasks, priority distribution, completion trend, and per-section
 * progress — computed by `fiveSReport`.
 */
export function buildFiveSExport(state: FiveSState, today: string = localTodayISO()) {
  const board = sanitizeFiveSState(state);
  return {
    ...board,
    report: {
      generatedAt: new Date().toISOString(),
      ...fiveSReport(board, today),
    },
  };
}
