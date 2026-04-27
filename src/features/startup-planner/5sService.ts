import { uid } from "./helpers";
import type { FiveSSectionKey, FiveSState, FiveSTask } from "./five-s-types";

export const FIVE_S_STORAGE_KEY = "startup-planner-5s-v1";

export const EMPTY_FIVE_S_STATE: FiveSState = {
  sort: [],
  setInOrder: [],
  shine: [],
  standardize: [],
  sustain: [],
};

function createEmptyState(): FiveSState {
  return {
    sort: [],
    setInOrder: [],
    shine: [],
    standardize: [],
    sustain: [],
  };
}

const SECTION_KEYS: FiveSSectionKey[] = ["sort", "setInOrder", "shine", "standardize", "sustain"];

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
    sourceActivityId:
      typeof raw.sourceActivityId === "string" && raw.sourceActivityId ? raw.sourceActivityId : undefined,
    sourceSubtaskId:
      typeof raw.sourceSubtaskId === "string" && raw.sourceSubtaskId ? raw.sourceSubtaskId : undefined,
  };
}

export function sanitizeFiveSState(data: unknown): FiveSState {
  const raw = (data ?? {}) as Partial<Record<FiveSSectionKey, unknown>>;

  return SECTION_KEYS.reduce<FiveSState>((accumulator, key) => {
    const tasks = Array.isArray(raw[key]) ? raw[key] : [];
    accumulator[key] = tasks.map(sanitizeTask).filter((task): task is FiveSTask => Boolean(task));
    return accumulator;
  }, createEmptyState());
}

export function loadFiveSState(): FiveSState {
  if (typeof window === "undefined") return EMPTY_FIVE_S_STATE;

  try {
    const stored = localStorage.getItem(FIVE_S_STORAGE_KEY);
    return stored ? sanitizeFiveSState(JSON.parse(stored)) : EMPTY_FIVE_S_STATE;
  } catch {
    return EMPTY_FIVE_S_STATE;
  }
}

export function saveFiveSState(state: FiveSState) {
  if (typeof window === "undefined") return;
  localStorage.setItem(FIVE_S_STORAGE_KEY, JSON.stringify(state));
}

export function createFiveSTask(
  title: string,
  metadata?: Partial<Pick<FiveSTask, "completed" | "sourceActivityId" | "sourceSubtaskId">>,
): FiveSTask {
  const now = new Date().toISOString();
  return {
    id: uid(),
    title: title.trim(),
    completed: false,
    createdAt: now,
    updatedAt: now,
    ...metadata,
  };
}

export function updateFiveSTask(task: FiveSTask, patch: Partial<FiveSTask>): FiveSTask {
  return {
    ...task,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
}

export function moveFiveSTask(
  state: FiveSState,
  from: FiveSSectionKey,
  to: FiveSSectionKey,
  taskId: string,
) {
  const sourceTask = state[from].find((task) => task.id === taskId);
  if (!sourceTask) return state;

  return {
    ...state,
    [from]: state[from].filter((task) => task.id !== taskId),
    [to]: [...state[to], updateFiveSTask(sourceTask, {})],
  };
}

export function exportFiveSReport(state: FiveSState) {
  const blob = new Blob([JSON.stringify(state, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "5s-management-report.json";
  link.click();
  URL.revokeObjectURL(url);
}
