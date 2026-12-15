import { EXPORT_FILENAMES, STORAGE_KEYS } from "../../config/app-config";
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

function sanitizeOwnerRoleId(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

function sanitizeTask(task: unknown): FiveSTask | null {
  if (!task || typeof task !== "object") return null;

  const raw = task as Partial<FiveSTask>;
  const title = typeof raw.title === "string" ? raw.title.trim() : "";
  if (!title) return null;

  const now = new Date().toISOString();
  return {
    id: typeof raw.id === "string" && raw.id ? raw.id : uid(),
    title,
    completed: Boolean(raw.completed),
    createdAt: typeof raw.createdAt === "string" && raw.createdAt ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === "string" && raw.updatedAt ? raw.updatedAt : now,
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

export function loadFiveSState(): FiveSState {
  if (typeof window === "undefined") return createEmptyFiveSState();

  try {
    const stored = localStorage.getItem(FIVE_S_STORAGE_KEY);
    return stored ? sanitizeFiveSState(JSON.parse(stored)) : createEmptyFiveSState();
  } catch {
    return createEmptyFiveSState();
  }
}

export function saveFiveSState(state: FiveSState) {
  if (typeof window === "undefined") return;
  localStorage.setItem(FIVE_S_STORAGE_KEY, JSON.stringify(state));
}

export type FiveSTaskDraft = Partial<
  Pick<
    FiveSTask,
    "completed" | "ownerRoleId" | "dueDate" | "priority" | "sourceActivityId" | "sourceSubtaskId"
  >
>;

export function createFiveSTask(title: string, metadata?: FiveSTaskDraft): FiveSTask {
  const now = new Date().toISOString();
  return {
    id: uid(),
    title: title.trim(),
    completed: metadata?.completed ?? false,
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
  next.updatedAt = new Date().toISOString();
  return next;
}

export function moveFiveSTask(
  state: FiveSState,
  from: FiveSSectionKey,
  to: FiveSSectionKey,
  taskId: string,
) {
  const sourceTask = state[from].find((task) => task.id === taskId);
  if (!sourceTask || from === to) return state;

  return {
    ...state,
    [from]: state[from].filter((task) => task.id !== taskId),
    [to]: [...state[to], updateFiveSTask(sourceTask, {})],
  };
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

export function exportFiveSReport(state: FiveSState) {
  // Sanitize first so the export always carries owner/due-date/priority,
  // even for tasks created before those fields existed.
  const blob = new Blob([JSON.stringify(sanitizeFiveSState(state), null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = EXPORT_FILENAMES.fiveS;
  link.click();
  URL.revokeObjectURL(url);
}
