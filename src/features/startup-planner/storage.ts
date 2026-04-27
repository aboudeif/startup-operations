import { DEFAULT_STATE, LEGACY_STORAGE_KEYS, STORAGE_KEY } from "./constants";
import { uid } from "./helpers";
import { WASTE_LABELS } from "./constants";
import type { Activity, AppState, WasteKey } from "./types";

export function sanitizeState(data: unknown): AppState {
  const raw = (data ?? {}) as Partial<AppState>;
  const types = Array.isArray(raw.types) ? raw.types : DEFAULT_STATE.types;
  const roles =
    Array.isArray(raw.roles) && raw.roles.length > 0
      ? raw.roles.map((role) => ({
          id: role.id || uid(),
          name: role.name || "New Role",
          summary: role.summary || "",
        }))
      : DEFAULT_STATE.roles;
  const pillars =
    Array.isArray(raw.pillars) && raw.pillars.length > 0 ? raw.pillars : DEFAULT_STATE.pillars;
  const activities = Array.isArray(raw.activities)
    ? raw.activities.map((activity) => ({
        id: activity.id || uid(),
        name: activity.name || "Untitled Activity",
        typeId: activity.typeId || types[0]?.id || DEFAULT_STATE.types[0].id,
        description: activity.description || "",
        warning:
          activity.warning === "green" ||
          activity.warning === "yellow" ||
          activity.warning === "red"
            ? activity.warning
            : "green",
        wastes: Array.isArray(activity.wastes)
          ? activity.wastes.filter((w): w is WasteKey => w in WASTE_LABELS)
          : [],
        metrics: {
          time: Number(activity.metrics?.time ?? 1),
          cost: Number(activity.metrics?.cost ?? 0),
          efficiency: Number(activity.metrics?.efficiency ?? 80),
        },
        flow: Array.isArray(activity.flow) ? activity.flow.filter(Boolean) : [],
        roles: Array.isArray((activity as Activity).roles)
          ? (activity as Activity).roles
              .filter((assignment) => assignment?.roleId && assignment?.responsibility)
              .map((assignment) => ({
                roleId: assignment.roleId,
                responsibility: assignment.responsibility,
              }))
          : [],
        subtasks: Array.isArray((activity as Activity).subtasks)
          ? (activity as Activity).subtasks.map((subtask) => ({
              id: subtask.id || uid(),
              title: subtask.title || "Untitled Subtask",
              ownerRoleId: subtask.ownerRoleId || null,
              status:
                subtask.status === "planned" ||
                subtask.status === "active" ||
                subtask.status === "done"
                  ? subtask.status
                  : "planned",
              notes: subtask.notes || "",
            }))
          : [],
      }))
    : [];

  return { types, roles, pillars, activities };
}

export function loadState(): AppState {
  if (typeof window === "undefined") return DEFAULT_STATE;
  try {
    const current = localStorage.getItem(STORAGE_KEY);
    if (current) return sanitizeState(JSON.parse(current));

    for (const legacyKey of LEGACY_STORAGE_KEYS) {
      const legacy = localStorage.getItem(legacyKey);
      if (legacy) return sanitizeState(JSON.parse(legacy));
    }
  } catch {
    return DEFAULT_STATE;
  }
  return DEFAULT_STATE;
}
