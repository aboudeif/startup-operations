import { DEFAULT_STATE, LEGACY_STORAGE_KEYS, STORAGE_KEY, WASTE_LABELS } from "./constants";
import { uid } from "./helpers";
import { sanitizeMetrics, sanitizeName } from "./validation";
import type {
  Activity,
  AppState,
  ResponsibilityLevel,
  SubtaskStatus,
  WarningLevel,
  WasteKey,
} from "./types";

const WARNING_LEVELS: WarningLevel[] = ["green", "yellow", "red"];
const RESPONSIBILITY_LEVELS: ResponsibilityLevel[] = [
  "accountable",
  "responsible",
  "consulted",
  "informed",
];
const SUBTASK_STATUSES: SubtaskStatus[] = ["planned", "active", "done"];
const DEFAULT_LANE_COLOR = "#6366f1";

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object";
}

/**
 * Coerce untrusted data (imported JSON, older storage) into a valid
 * AppState: names are trimmed, invalid metrics are clamped or replaced
 * with defaults, and unknown enum values fall back safely.
 */
export function sanitizeState(data: unknown): AppState {
  const raw = (isRecord(data) ? data : {}) as Partial<AppState>;

  const types = Array.isArray(raw.types)
    ? raw.types.filter(isRecord).map((type) => ({
        id: typeof type.id === "string" && type.id ? type.id : uid(),
        name: sanitizeName(type.name, "New Lane"),
        color: typeof type.color === "string" && type.color ? type.color : DEFAULT_LANE_COLOR,
      }))
    : DEFAULT_STATE.types;

  const roles = Array.isArray(raw.roles)
    ? raw.roles.filter(isRecord).map((role) => ({
        id: typeof role.id === "string" && role.id ? role.id : uid(),
        name: sanitizeName(role.name, "New Role"),
        summary: typeof role.summary === "string" ? role.summary.trim() : "",
      }))
    : DEFAULT_STATE.roles;

  const pillars = Array.isArray(raw.pillars)
    ? raw.pillars.filter(
        (pillar): pillar is string => typeof pillar === "string" && Boolean(pillar.trim()),
      )
    : DEFAULT_STATE.pillars;

  const activities = Array.isArray(raw.activities)
    ? raw.activities.filter(isRecord).map((activity) => {
        const id = typeof activity.id === "string" && activity.id ? activity.id : uid();
        return {
          id,
          name: sanitizeName(activity.name, "Untitled Activity"),
          typeId:
            typeof activity.typeId === "string" && types.some((type) => type.id === activity.typeId)
              ? activity.typeId
              : (types[0]?.id ?? DEFAULT_STATE.types[0].id),
          description: typeof activity.description === "string" ? activity.description : "",
          warning: WARNING_LEVELS.includes(activity.warning as WarningLevel)
            ? (activity.warning as WarningLevel)
            : "green",
          wastes: Array.isArray(activity.wastes)
            ? activity.wastes.filter(
                (w): w is WasteKey => typeof w === "string" && w in WASTE_LABELS,
              )
            : [],
          metrics: sanitizeMetrics(activity.metrics),
          flow: Array.isArray(activity.flow)
            ? [
                ...new Set(
                  activity.flow.filter(
                    (flowId): flowId is string => typeof flowId === "string" && flowId !== id,
                  ),
                ),
              ]
            : [],
          roles: Array.isArray(activity.roles)
            ? activity.roles
                .filter(isRecord)
                .filter(
                  (assignment) =>
                    typeof assignment.roleId === "string" &&
                    RESPONSIBILITY_LEVELS.includes(
                      assignment.responsibility as ResponsibilityLevel,
                    ),
                )
                .map((assignment) => ({
                  roleId: assignment.roleId as string,
                  responsibility: assignment.responsibility as ResponsibilityLevel,
                }))
            : [],
          subtasks: Array.isArray(activity.subtasks)
            ? activity.subtasks.filter(isRecord).map((subtask) => ({
                id: typeof subtask.id === "string" && subtask.id ? subtask.id : uid(),
                title: sanitizeName(subtask.title, "Untitled Subtask"),
                ownerRoleId:
                  typeof subtask.ownerRoleId === "string" && subtask.ownerRoleId
                    ? subtask.ownerRoleId
                    : null,
                status: SUBTASK_STATUSES.includes(subtask.status as SubtaskStatus)
                  ? (subtask.status as SubtaskStatus)
                  : "planned",
                notes: typeof subtask.notes === "string" ? subtask.notes : "",
              }))
            : [],
        } satisfies Activity;
      })
    : [];

  return { types, roles, pillars, activities };
}

export function loadState(): AppState {
  if (typeof window === "undefined") return structuredClone(DEFAULT_STATE);
  try {
    const current = localStorage.getItem(STORAGE_KEY);
    if (current) return sanitizeState(JSON.parse(current));

    for (const legacyKey of LEGACY_STORAGE_KEYS) {
      const legacy = localStorage.getItem(legacyKey);
      if (legacy) return sanitizeState(JSON.parse(legacy));
    }
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
  return structuredClone(DEFAULT_STATE);
}
