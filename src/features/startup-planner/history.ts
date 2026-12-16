import {
  HISTORY_UI,
  MINUTES_PER_HOUR,
  type AuditEntityKind,
  type AuditEventKind,
  type AuditSource,
  type SnapshotKind,
  type TimelineCategory,
} from "../../config/app-config";
import { localTodayISO } from "./5sService";
import { uid } from "./helpers";
import { compareImprovementMetrics } from "./improvements";
import { executionDurationMinutes } from "./tasks";
import type { Activity, AppState, AuditEvent, ExecutionRecord, HistoricalSnapshot } from "./types";

/**
 * Operational History & Audit Trail domain (M17,
 * docs/HISTORY_MODEL.md). Pure, React-free.
 *
 * Two separate records, merged only in derived views:
 * - Audit events: important changes, produced by diffing the planner
 *   state before/after a commit (`recordHistory`), so every module
 *   is covered by one mechanism instead of each component remembering
 *   to log. Execution creation/editing is NOT audited — the execution
 *   record itself is the history (who/when/result/duration/handoffs);
 *   only execution deletion leaves an audit trace.
 * - Historical snapshots: immutable deep copies taken on important
 *   changes. Current edits never mutate them; restoring copies out.
 *
 * Identity in history (actor/executor/receiver names) is recorded
 * data entered by the user — never an authentication claim.
 */

function deepClone<T>(value: T): T {
  return value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function changedFields<T extends object>(prev: T, next: T, fields: (keyof T)[]): string[] {
  return fields.filter((field) => !sameValue(prev[field], next[field])).map(String);
}

export interface AuditEventInput {
  kind: AuditEventKind;
  entityKind: AuditEntityKind;
  entityId: string | null;
  entityNameSnapshot: string;
  activityId?: string | null;
  activityNameSnapshot?: string;
  summary?: string;
  changedFields?: string[];
  actorName?: string;
  snapshotId?: string | null;
  source?: AuditSource;
}

export function makeAuditEvent(input: AuditEventInput, now: string): AuditEvent {
  const fields = input.changedFields ?? [];
  const summary = input.summary ?? "";
  return {
    id: uid(),
    at: now,
    kind: input.kind,
    source: input.source ?? "ui",
    entityKind: input.entityKind,
    entityId: input.entityId,
    entityNameSnapshot: input.entityNameSnapshot,
    activityId: input.activityId ?? null,
    activityNameSnapshot: input.activityNameSnapshot ?? "",
    summary,
    changedFields: fields,
    actorName: input.actorName ?? "",
    snapshotId: input.snapshotId ?? null,
    dedupeKey: [input.kind, input.entityId ?? "", now, fields.join(","), summary].join("|"),
    incomplete: !now,
  };
}

/**
 * Capture an immutable snapshot. Version counts up per (kind,
 * entity) across existing + already-captured snapshots. The data is
 * deep-cloned and frozen: later edits to the live entity (or to the
 * object passed in) cannot reach into history.
 */
export function captureSnapshot(
  kind: SnapshotKind,
  entityId: string | null,
  entityNameSnapshot: string,
  data: unknown,
  existing: HistoricalSnapshot[],
  now: string,
  reason: string,
): HistoricalSnapshot {
  const version =
    existing
      .filter((snapshot) => snapshot.kind === kind && snapshot.entityId === entityId)
      .reduce((max, snapshot) => Math.max(max, snapshot.version), 0) + 1;
  return deepFreeze({
    id: uid(),
    at: now,
    kind,
    entityId,
    entityNameSnapshot,
    version,
    reason,
    data: deepClone(data),
  });
}

/**
 * Append events/snapshots, dropping duplicates (same id, or same
 * dedupeKey for events). Re-recording the same commit is a no-op,
 * which is what makes the commit-diff mechanism safe to run on
 * every save path.
 */
export function appendHistory(
  state: AppState,
  events: AuditEvent[],
  snapshots: HistoricalSnapshot[],
): AppState {
  const eventIds = new Set(state.auditEvents.map((event) => event.id));
  const dedupeKeys = new Set(state.auditEvents.map((event) => event.dedupeKey));
  const freshEvents = events.filter((event) => {
    if (eventIds.has(event.id) || dedupeKeys.has(event.dedupeKey)) return false;
    eventIds.add(event.id);
    dedupeKeys.add(event.dedupeKey);
    return true;
  });
  const snapshotIds = new Set(state.snapshots.map((snapshot) => snapshot.id));
  const freshSnapshots = snapshots.filter((snapshot) => !snapshotIds.has(snapshot.id));
  if (freshEvents.length === 0 && freshSnapshots.length === 0) return state;
  return {
    ...state,
    auditEvents: [...state.auditEvents, ...freshEvents],
    snapshots: [...state.snapshots, ...freshSnapshots],
  };
}

const ACTIVITY_DOC_FIELDS: (keyof Activity)[] = [
  "name",
  "typeId",
  "description",
  "objective",
  "trigger",
  "inputs",
  "outputs",
  "expectedOutcome",
  "executionSteps",
  "warning",
  "wastes",
  "subtasks",
  "customerOutcomeIds",
  "productPillarIds",
  "productIds",
  "sopIds",
  "nextExecutionDate",
  "reviewDate",
];
const ACTIVITY_FLOW_FIELDS: (keyof Activity)[] = ["flow", "flowSteps"];

function operatingModelData(state: AppState) {
  return {
    types: deepClone(state.types),
    activities: state.activities.map((activity) => ({
      id: activity.id,
      name: activity.name,
      typeId: activity.typeId,
      flow: [...activity.flow],
    })),
  };
}

export interface HistoryDiff {
  events: AuditEvent[];
  snapshots: HistoricalSnapshot[];
}

/**
 * Diff two planner states into audit events + snapshots. Snapshots
 * capture the PREVIOUS version on change/delete (so the old version
 * stays viewable/restorable) and the new version on creation (v1).
 * Audit/snapshot collections themselves are ignored, so recording
 * history never recursively records itself.
 */
export function diffHistory(
  prev: AppState,
  next: AppState,
  now: string,
  source: AuditSource = "ui",
): HistoryDiff {
  const events: AuditEvent[] = [];
  const snapshots: HistoricalSnapshot[] = [];
  const existing = [...prev.snapshots];
  const snap = (
    kind: SnapshotKind,
    entityId: string | null,
    name: string,
    data: unknown,
    reason: string,
  ): HistoricalSnapshot => {
    const snapshot = captureSnapshot(kind, entityId, name, data, existing, now, reason);
    existing.push(snapshot);
    snapshots.push(snapshot);
    return snapshot;
  };
  const event = (input: AuditEventInput) => events.push(makeAuditEvent({ ...input, source }, now));

  const diffCollection = <T extends { id: string }>(
    prevItems: T[],
    nextItems: T[],
    handlers: {
      created: (item: T) => void;
      deleted: (item: T) => void;
      changed: (before: T, after: T) => void;
    },
  ) => {
    const nextById = new Map(nextItems.map((item) => [item.id, item]));
    const prevIds = new Set(prevItems.map((item) => item.id));
    for (const item of nextItems) {
      if (!prevIds.has(item.id)) handlers.created(item);
    }
    for (const item of prevItems) {
      const after = nextById.get(item.id);
      if (!after) handlers.deleted(item);
      else if (!sameValue(item, after)) handlers.changed(item, after);
    }
  };

  // Activities: creation / documentation / flow / roles / performance.
  diffCollection(prev.activities, next.activities, {
    created: (activity) => {
      const snapshot = snap(
        "activity-documentation",
        activity.id,
        activity.name,
        activity,
        "created",
      );
      snap(
        "activity-flow",
        activity.id,
        activity.name,
        { flow: activity.flow, flowSteps: activity.flowSteps },
        "created",
      );
      event({
        kind: "activity-created",
        entityKind: "activity",
        entityId: activity.id,
        entityNameSnapshot: activity.name,
        activityId: activity.id,
        activityNameSnapshot: activity.name,
        snapshotId: snapshot.id,
      });
    },
    deleted: (activity) => {
      const snapshot = snap(
        "activity-documentation",
        activity.id,
        activity.name,
        activity,
        "deleted",
      );
      snap(
        "activity-flow",
        activity.id,
        activity.name,
        { flow: activity.flow, flowSteps: activity.flowSteps },
        "deleted",
      );
      event({
        kind: "activity-deleted",
        entityKind: "activity",
        entityId: activity.id,
        entityNameSnapshot: activity.name,
        activityId: activity.id,
        activityNameSnapshot: activity.name,
        snapshotId: snapshot.id,
      });
    },
    changed: (before, after) => {
      const base = {
        entityKind: "activity" as const,
        entityId: after.id,
        entityNameSnapshot: after.name,
        activityId: after.id,
        activityNameSnapshot: after.name,
      };
      const docFields = changedFields(before, after, ACTIVITY_DOC_FIELDS);
      if (docFields.length > 0) {
        const snapshot = snap("activity-documentation", before.id, before.name, before, "changed");
        event({
          ...base,
          kind: "activity-documentation-changed",
          changedFields: docFields,
          snapshotId: snapshot.id,
        });
      }
      const flowFields = changedFields(before, after, ACTIVITY_FLOW_FIELDS);
      if (flowFields.length > 0) {
        const snapshot = snap(
          "activity-flow",
          before.id,
          before.name,
          { flow: before.flow, flowSteps: before.flowSteps },
          "changed",
        );
        snap("operating-model", null, prev.profile.name, operatingModelData(prev), "changed");
        event({
          ...base,
          kind: "activity-flow-changed",
          changedFields: flowFields,
          snapshotId: snapshot.id,
        });
      }
      if (!sameValue(before.roles, after.roles)) {
        const snapshot = snap(
          "activity-roles",
          before.id,
          before.name,
          { roles: before.roles },
          "changed",
        );
        event({
          ...base,
          kind: "activity-roles-changed",
          changedFields: ["roles"],
          snapshotId: snapshot.id,
        });
      }
      if (!sameValue(before.metrics, after.metrics)) {
        event({
          ...base,
          kind: "activity-performance-changed",
          changedFields: changedFields(before.metrics, after.metrics, [
            "time",
            "expectedTime",
            "cost",
            "efficiency",
            "frequency",
            "measurementPeriod",
          ]),
        });
      }
    },
  });

  // Roles (central documentation).
  diffCollection(prev.roles, next.roles, {
    created: (role) => {
      const snapshot = snap("role", role.id, role.name, role, "created");
      event({
        kind: "role-created",
        entityKind: "role",
        entityId: role.id,
        entityNameSnapshot: role.name,
        snapshotId: snapshot.id,
      });
    },
    deleted: (role) => {
      const snapshot = snap("role", role.id, role.name, role, "deleted");
      event({
        kind: "role-deleted",
        entityKind: "role",
        entityId: role.id,
        entityNameSnapshot: role.name,
        snapshotId: snapshot.id,
      });
    },
    changed: (before, after) => {
      const snapshot = snap("role", before.id, before.name, before, "changed");
      event({
        kind: "role-changed",
        entityKind: "role",
        entityId: after.id,
        entityNameSnapshot: after.name,
        changedFields: changedFields(before, after, [
          "name",
          "summary",
          "purpose",
          "responsibilities",
          "skills",
          "authority",
          "reportsToRoleId",
          "kpiIds",
          "sopIds",
          "manualDescription",
        ]),
        snapshotId: snapshot.id,
      });
    },
  });

  // SOPs.
  diffCollection(prev.sops, next.sops, {
    created: (sop) => {
      const snapshot = snap("sop", sop.id, sop.title, sop, "created");
      event({
        kind: "sop-created",
        entityKind: "sop",
        entityId: sop.id,
        entityNameSnapshot: sop.title,
        snapshotId: snapshot.id,
      });
    },
    deleted: (sop) => {
      const snapshot = snap("sop", sop.id, sop.title, sop, "deleted");
      event({
        kind: "sop-deleted",
        entityKind: "sop",
        entityId: sop.id,
        entityNameSnapshot: sop.title,
        snapshotId: snapshot.id,
      });
    },
    changed: (before, after) => {
      const snapshot = snap("sop", before.id, before.title, before, "changed");
      event({
        kind: "sop-changed",
        entityKind: "sop",
        entityId: after.id,
        entityNameSnapshot: after.title,
        changedFields: changedFields(before, after, [
          "title",
          "purpose",
          "steps",
          "reviewDate",
          "ownerRoleId",
        ]),
        snapshotId: snapshot.id,
      });
    },
  });

  // Operating model: lanes.
  const laneFields = sameValue(prev.types, next.types) ? [] : ["types"];
  if (laneFields.length > 0) {
    const snapshot = snap(
      "operating-model",
      null,
      prev.profile.name,
      operatingModelData(prev),
      "changed",
    );
    event({
      kind: "operating-model-changed",
      entityKind: "operating-model",
      entityId: null,
      entityNameSnapshot: next.profile.name,
      changedFields: laneFields,
      snapshotId: snapshot.id,
    });
  }

  // Tasks.
  diffCollection(prev.tasks, next.tasks, {
    created: (task) =>
      event({
        kind: "task-created",
        entityKind: "task",
        entityId: task.id,
        entityNameSnapshot: task.title,
        activityId: task.activityId,
        activityNameSnapshot:
          next.activities.find((activity) => activity.id === task.activityId)?.name ?? "",
      }),
    deleted: (task) =>
      event({
        kind: "task-deleted",
        entityKind: "task",
        entityId: task.id,
        entityNameSnapshot: task.title,
        activityId: task.activityId,
        activityNameSnapshot:
          prev.activities.find((activity) => activity.id === task.activityId)?.name ?? "",
      }),
    changed: (before, after) => {
      const fields = changedFields(before, after, [
        "title",
        "status",
        "priority",
        "dueDate",
        "assignedRoleId",
        "assignedPersonName",
        "activityId",
        "completedAt",
      ]);
      if (fields.length === 0) return;
      event({
        kind:
          after.status === "done" && before.status !== "done" ? "task-completed" : "task-changed",
        entityKind: "task",
        entityId: after.id,
        entityNameSnapshot: after.title,
        activityId: after.activityId,
        activityNameSnapshot:
          next.activities.find((activity) => activity.id === after.activityId)?.name ?? "",
        changedFields: fields,
      });
    },
  });

  // Improvement Actions.
  diffCollection(prev.improvements, next.improvements, {
    created: (action) =>
      event({
        kind: "improvement-created",
        entityKind: "improvement",
        entityId: action.id,
        entityNameSnapshot: action.title,
        activityId: action.sourceActivityId,
        activityNameSnapshot: action.sourceActivityNameSnapshot,
        summary: action.sourceKind,
      }),
    deleted: (action) =>
      event({
        kind: "improvement-deleted",
        entityKind: "improvement",
        entityId: action.id,
        entityNameSnapshot: action.title,
        activityId: action.sourceActivityId,
        activityNameSnapshot: action.sourceActivityNameSnapshot,
      }),
    changed: (before, after) => {
      const fields = changedFields(before, after, [
        "title",
        "status",
        "priority",
        "targetDate",
        "completedAt",
        "ownerRoleId",
        "ownerName",
        "actualImpact",
        "sourceActivityId",
      ]);
      if (fields.length === 0) return;
      event({
        kind:
          after.status === "done" && before.status !== "done"
            ? "improvement-completed"
            : "improvement-changed",
        entityKind: "improvement",
        entityId: after.id,
        entityNameSnapshot: after.title,
        activityId: after.sourceActivityId,
        activityNameSnapshot: after.sourceActivityNameSnapshot,
        changedFields: fields,
      });
    },
  });

  // Executions: records are their own history; only deletion is audited.
  const nextExecutionIds = new Set(next.executions.map((record) => record.id));
  for (const record of prev.executions) {
    if (!nextExecutionIds.has(record.id)) {
      event({
        kind: "execution-deleted",
        entityKind: "execution",
        entityId: record.id,
        entityNameSnapshot: record.activityNameSnapshot,
        activityId: record.activityId,
        activityNameSnapshot: record.activityNameSnapshot,
        actorName: record.executorName,
      });
    }
  }

  // Products + startup profile.
  diffCollection(prev.products, next.products, {
    created: (product) =>
      event({
        kind: "product-created",
        entityKind: "product",
        entityId: product.id,
        entityNameSnapshot: product.name,
      }),
    deleted: (product) =>
      event({
        kind: "product-deleted",
        entityKind: "product",
        entityId: product.id,
        entityNameSnapshot: product.name,
      }),
    changed: (before, after) =>
      event({
        kind: "product-changed",
        entityKind: "product",
        entityId: after.id,
        entityNameSnapshot: after.name,
        changedFields: changedFields(before, after, [
          "name",
          "kind",
          "description",
          "valueProposition",
          "segmentIds",
        ]),
      }),
  });

  // Live Roadmap (M18): every create/change/delete is audited, so an
  // item's historical changes survive in the M17 trail.
  diffCollection(prev.roadmapInitiatives, next.roadmapInitiatives, {
    created: (item) =>
      event({
        kind: "roadmap-initiative-created",
        entityKind: "roadmap-initiative",
        entityId: item.id,
        entityNameSnapshot: item.title,
      }),
    deleted: (item) =>
      event({
        kind: "roadmap-initiative-deleted",
        entityKind: "roadmap-initiative",
        entityId: item.id,
        entityNameSnapshot: item.title,
      }),
    changed: (before, after) =>
      event({
        kind: "roadmap-initiative-changed",
        entityKind: "roadmap-initiative",
        entityId: after.id,
        entityNameSnapshot: after.title,
        changedFields: changedFields(before, after, [
          "title",
          "description",
          "objectiveIds",
          "productPillarIds",
          "productIds",
          "activityIds",
          "improvementIds",
          "measurementRule",
          "manualProgress",
          "plannedStart",
          "plannedEnd",
          "actualStart",
          "actualEnd",
          "cancelled",
        ]),
      }),
  });
  diffCollection(prev.roadmapMilestones, next.roadmapMilestones, {
    created: (item) =>
      event({
        kind: "roadmap-milestone-created",
        entityKind: "roadmap-milestone",
        entityId: item.id,
        entityNameSnapshot: item.title,
      }),
    deleted: (item) =>
      event({
        kind: "roadmap-milestone-deleted",
        entityKind: "roadmap-milestone",
        entityId: item.id,
        entityNameSnapshot: item.title,
      }),
    changed: (before, after) =>
      event({
        kind:
          after.actualEnd && !before.actualEnd
            ? "roadmap-milestone-completed"
            : "roadmap-milestone-changed",
        entityKind: "roadmap-milestone",
        entityId: after.id,
        entityNameSnapshot: after.title,
        changedFields: changedFields(before, after, [
          "title",
          "description",
          "initiativeId",
          "activityIds",
          "improvementIds",
          "dependencyMilestoneIds",
          "measurementRule",
          "manualProgress",
          "plannedStart",
          "plannedEnd",
          "actualStart",
          "actualEnd",
          "cancelled",
        ]),
      }),
  });
  diffCollection(prev.expectedOutcomes, next.expectedOutcomes, {
    created: (item) =>
      event({
        kind: "expected-outcome-created",
        entityKind: "expected-outcome",
        entityId: item.id,
        entityNameSnapshot: item.title,
      }),
    deleted: (item) =>
      event({
        kind: "expected-outcome-deleted",
        entityKind: "expected-outcome",
        entityId: item.id,
        entityNameSnapshot: item.title,
      }),
    changed: (before, after) =>
      event({
        kind: "expected-outcome-changed",
        entityKind: "expected-outcome",
        entityId: after.id,
        entityNameSnapshot: after.title,
        changedFields: changedFields(before, after, [
          "title",
          "description",
          "initiativeId",
          "milestoneId",
          "metricName",
          "unit",
          "targetValue",
          "actualValue",
          "activityIds",
        ]),
      }),
  });

  // Standalone calendar events (M19).
  diffCollection(prev.calendarEvents, next.calendarEvents, {
    created: (item) =>
      event({
        kind: "calendar-event-created",
        entityKind: "calendar-event",
        entityId: item.id,
        entityNameSnapshot: item.title,
      }),
    deleted: (item) =>
      event({
        kind: "calendar-event-deleted",
        entityKind: "calendar-event",
        entityId: item.id,
        entityNameSnapshot: item.title,
      }),
    changed: (before, after) =>
      event({
        kind: "calendar-event-changed",
        entityKind: "calendar-event",
        entityId: after.id,
        entityNameSnapshot: after.title,
        changedFields: changedFields(before, after, [
          "title",
          "description",
          "kind",
          "startAt",
          "endAt",
          "allDay",
          "timeZone",
          "location",
          "activityIds",
          "roleIds",
          "contactIds",
          "productIds",
          "roadmapMilestoneId",
          "recurrence",
          "reminderMinutesBefore",
        ]),
      }),
  });

  if (!sameValue(prev.profile, next.profile)) {
    event({
      kind: "startup-profile-changed",
      entityKind: "startup",
      entityId: null,
      entityNameSnapshot: next.profile.name,
      changedFields: changedFields(prev.profile, next.profile, [
        "name",
        "industry",
        "businessModel",
        "stage",
        "foundingDate",
        "description",
        "vision",
        "mission",
        "valueProposition",
        "objectives",
      ]),
    });
  }

  return { events, snapshots };
}

/**
 * Record a commit's history: diff prev -> next and append to next.
 * History already present in `next` (e.g. imported) is preserved;
 * duplicates are dropped by appendHistory.
 */
export function recordHistory(
  prev: AppState,
  next: AppState,
  now: string,
  source: AuditSource = "ui",
): AppState {
  if (prev === next) return next;
  const { events, snapshots } = diffHistory(prev, next, now, source);
  return appendHistory(next, events, snapshots);
}

/** Snapshots for one entity (or operating model), newest first. */
export function snapshotsFor(
  state: AppState,
  kind: SnapshotKind,
  entityId: string | null,
): HistoricalSnapshot[] {
  return state.snapshots
    .filter((snapshot) => snapshot.kind === kind && snapshot.entityId === entityId)
    .sort((a, b) => b.version - a.version);
}

export type RestoreResult =
  | { restored: true; state: AppState }
  | { restored: false; reason: "snapshot-missing" | "entity-missing" | "view-only" };

/**
 * Restore a snapshot's values into the live entity. Documentation
 * restore keeps the current flow/roles; flow restore keeps current
 * documentation; dangling references inside the snapshot are
 * filtered against the current workspace. The snapshot itself is
 * never mutated. Callers commit the result through the normal path,
 * so the restore is audited and the pre-restore state is snapshotted
 * by the diff. Operating-model snapshots are view-only (restoring a
 * whole topology would silently delete newer work).
 */
export function restoreSnapshot(state: AppState, snapshotId: string): RestoreResult {
  const snapshot = state.snapshots.find((item) => item.id === snapshotId);
  if (!snapshot) return { restored: false, reason: "snapshot-missing" };
  const data = deepClone(snapshot.data) as Record<string, unknown> | null;
  if (!data || typeof data !== "object") return { restored: false, reason: "view-only" };

  if (snapshot.kind === "operating-model") return { restored: false, reason: "view-only" };

  if (snapshot.kind === "sop") {
    if (!state.sops.some((sop) => sop.id === snapshot.entityId)) {
      return { restored: false, reason: "entity-missing" };
    }
    return {
      restored: true,
      state: {
        ...state,
        sops: state.sops.map((sop) =>
          sop.id === snapshot.entityId
            ? {
                ...sop,
                title: String(data.title ?? sop.title),
                purpose: String(data.purpose ?? sop.purpose),
                steps: String(data.steps ?? sop.steps),
              }
            : sop,
        ),
      },
    };
  }

  if (snapshot.kind === "role") {
    if (!state.roles.some((role) => role.id === snapshot.entityId)) {
      return { restored: false, reason: "entity-missing" };
    }
    const roleIds = new Set(state.roles.map((role) => role.id));
    return {
      restored: true,
      state: {
        ...state,
        roles: state.roles.map((role) => {
          if (role.id !== snapshot.entityId) return role;
          const restored = { ...role, ...(data as object), id: role.id } as typeof role;
          if (
            restored.reportsToRoleId &&
            (restored.reportsToRoleId === role.id || !roleIds.has(restored.reportsToRoleId))
          ) {
            restored.reportsToRoleId = null;
          }
          return restored;
        }),
      },
    };
  }

  // Activity snapshots.
  const activity = state.activities.find((item) => item.id === snapshot.entityId);
  if (!activity) return { restored: false, reason: "entity-missing" };
  const activityIds = new Set(state.activities.map((item) => item.id));
  const roleIds = new Set(state.roles.map((role) => role.id));

  const restoredActivity: Activity = { ...activity };
  if (snapshot.kind === "activity-documentation") {
    for (const field of ACTIVITY_DOC_FIELDS) {
      if (field in data) {
        (restoredActivity as unknown as Record<string, unknown>)[field] = data[field];
      }
    }
    if (data.metrics && typeof data.metrics === "object") {
      restoredActivity.metrics = data.metrics as Activity["metrics"];
    }
    if (!state.types.some((type) => type.id === restoredActivity.typeId)) {
      restoredActivity.typeId = activity.typeId;
    }
  } else if (snapshot.kind === "activity-flow") {
    const flow = Array.isArray(data.flow) ? (data.flow as string[]) : [];
    restoredActivity.flow = flow.filter((id) => activityIds.has(id) && id !== activity.id);
    const steps = Array.isArray(data.flowSteps) ? (data.flowSteps as Activity["flowSteps"]) : [];
    restoredActivity.flowSteps = steps.map((step) => ({
      ...step,
      roleId: step.roleId && roleIds.has(step.roleId) ? step.roleId : null,
      dependencyActivityIds: step.dependencyActivityIds.filter(
        (id) => activityIds.has(id) && id !== activity.id,
      ),
    }));
  } else if (snapshot.kind === "activity-roles") {
    const roles = Array.isArray(data.roles) ? (data.roles as Activity["roles"]) : [];
    restoredActivity.roles = roles.filter((assignment) => roleIds.has(assignment.roleId));
  }

  return {
    restored: true,
    state: {
      ...state,
      activities: state.activities.map((item) =>
        item.id === activity.id ? restoredActivity : item,
      ),
    },
  };
}

/** One derived timeline entry (audit event or execution record). */
export interface TimelineEntry {
  id: string;
  at: string;
  category: TimelineCategory;
  kind: AuditEventKind | "execution";
  entityName: string;
  activityId: string | null;
  activityName: string;
  summary: string;
  changedFields: string[];
  actorName: string;
  source: AuditSource | "execution-record";
  snapshotId: string | null;
  incomplete: boolean;
  execution?: ExecutionRecord;
}

const CATEGORY_BY_KIND: Record<AuditEventKind, TimelineCategory> = {
  "activity-created": "process",
  "activity-documentation-changed": "process",
  "activity-flow-changed": "process",
  "activity-roles-changed": "role",
  "activity-performance-changed": "process",
  "activity-deleted": "process",
  "role-created": "role",
  "role-changed": "role",
  "role-deleted": "role",
  "sop-created": "process",
  "sop-changed": "process",
  "sop-deleted": "process",
  "operating-model-changed": "process",
  "task-created": "task",
  "task-changed": "task",
  "task-completed": "achievement",
  "task-deleted": "task",
  "improvement-created": "improvement",
  "improvement-changed": "improvement",
  "improvement-completed": "achievement",
  "improvement-deleted": "improvement",
  "execution-deleted": "execution",
  "product-created": "product",
  "product-changed": "product",
  "product-deleted": "product",
  "startup-profile-changed": "product",
  "roadmap-milestone": "roadmap",
  "roadmap-initiative-created": "roadmap",
  "roadmap-initiative-changed": "roadmap",
  "roadmap-initiative-deleted": "roadmap",
  "roadmap-milestone-created": "roadmap",
  "roadmap-milestone-changed": "roadmap",
  "roadmap-milestone-deleted": "roadmap",
  "roadmap-milestone-completed": "achievement",
  "expected-outcome-created": "roadmap",
  "expected-outcome-changed": "roadmap",
  "expected-outcome-deleted": "roadmap",
  "calendar-event-created": "process",
  "calendar-event-changed": "process",
  "calendar-event-deleted": "process",
  "history-restored": "process",
};

function sortEntries(entries: TimelineEntry[]): TimelineEntry[] {
  return entries.sort((a, b) => {
    if (!a.at && b.at) return 1;
    if (a.at && !b.at) return -1;
    return a.at < b.at ? 1 : a.at > b.at ? -1 : 0;
  });
}

function executionEntry(state: AppState, record: ExecutionRecord): TimelineEntry {
  const activityName =
    state.activities.find((activity) => activity.id === record.activityId)?.name ??
    record.activityNameSnapshot;
  return {
    id: `execution:${record.id}`,
    at: record.startedAt || record.createdAt,
    category: "execution",
    kind: "execution",
    entityName: activityName,
    activityId: record.activityId,
    activityName,
    summary: record.outcome,
    changedFields: [],
    actorName: record.executorName,
    source: "execution-record",
    snapshotId: null,
    incomplete: !record.startedAt,
    execution: record,
  };
}

/**
 * Startup timeline: audit events merged with execution records
 * (separate sources, one derived view). Roadmap milestones are a
 * ready category — M18 will produce `roadmap-milestone` events.
 * Newest first; incomplete entries (no timestamp) sort last.
 */
export function startupTimeline(state: AppState): TimelineEntry[] {
  const auditEntries: TimelineEntry[] = state.auditEvents.map((event) => ({
    id: event.id,
    at: event.at,
    category: CATEGORY_BY_KIND[event.kind],
    kind: event.kind,
    entityName: event.entityNameSnapshot,
    activityId: event.activityId,
    activityName: event.activityNameSnapshot,
    summary: event.summary,
    changedFields: event.changedFields,
    actorName: event.actorName,
    source: event.source,
    snapshotId: event.snapshotId,
    incomplete: event.incomplete,
  }));
  const executions = state.executions.map((record) => executionEntry(state, record));
  return sortEntries([...auditEntries, ...executions]);
}

/**
 * Per-activity history: creation, documentation/flow/role changes,
 * executions (with handoffs), performance changes, tasks,
 * improvements — everything whose audit entry or execution record
 * points at this activity, including after it is deleted (the ID is
 * historical and never cleared).
 */
export function activityHistory(state: AppState, activityId: string): TimelineEntry[] {
  return startupTimeline(state).filter((entry) => entry.activityId === activityId);
}

export interface ExecutionHistoryRow {
  record: ExecutionRecord;
  activityName: string;
  executorLabel: string;
  durationMinutes: number | null;
  expectedMinutes: number | null;
  /** Recorded status: still running (no end) vs finished. */
  status: "running" | "finished";
  handoffReceivers: string[];
}

/** Execution history: who/when/result/duration/problem/receiver/status. */
export function executionHistory(state: AppState, activityId?: string): ExecutionHistoryRow[] {
  return state.executions
    .filter((record) => !activityId || record.activityId === activityId)
    .map((record) => {
      const activity = state.activities.find((item) => item.id === record.activityId);
      const executorRole = state.roles.find((role) => role.id === record.executorRoleId);
      const executorContact = state.contacts.find(
        (contact) => contact.id === record.executorContactId,
      );
      return {
        record,
        activityName: activity?.name ?? record.activityNameSnapshot,
        executorLabel: record.executorName || executorContact?.name || executorRole?.name || "",
        durationMinutes: executionDurationMinutes(record),
        expectedMinutes:
          activity?.metrics.expectedTime != null
            ? activity.metrics.expectedTime * MINUTES_PER_HOUR
            : null,
        status: record.endedAt ? ("finished" as const) : ("running" as const),
        handoffReceivers: record.handoffs.map(
          (handoff) =>
            handoff.toPersonName ||
            state.roles.find((role) => role.id === handoff.toRoleId)?.name ||
            "",
        ),
      };
    })
    .sort((a, b) =>
      (a.record.startedAt || a.record.createdAt) < (b.record.startedAt || b.record.createdAt)
        ? 1
        : -1,
    );
}

export interface HistoricalPerformanceRow {
  activityId: string;
  activityName: string;
  executionCount: number;
  /** Average actual duration, hours/run; null when unrecorded. */
  actualHoursPerRun: number | null;
  expectedHoursPerRun: number | null;
  varianceHours: number | null;
  successRatePercent: number | null;
  /** Weekly average actual hours (oldest first), null = no data. */
  trend: { weekStart: string; actualHoursPerRun: number | null; executions: number }[];
  /** Done improvements for this activity with measured time delta. */
  improvementResults: { id: string; title: string; timeDeltaHours: number | null }[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

function mondayOf(dayIso: string): string {
  const date = new Date(`${dayIso}T00:00:00Z`);
  const offset = date.getUTCDay() === 0 ? 6 : date.getUTCDay() - 1;
  return new Date(date.getTime() - offset * DAY_MS).toISOString().slice(0, 10);
}

/**
 * Historical performance from execution records (actual vs expected,
 * weekly trend) plus measured improvement results. Only recorded
 * values are averaged; missing data stays null, never invented.
 */
export function historicalPerformance(
  state: AppState,
  today: string = localTodayISO(),
): HistoricalPerformanceRow[] {
  const thisMonday = mondayOf(today);
  const weeks = Array.from({ length: HISTORY_UI.performanceTrendWeeks }, (_, index) => {
    const start = new Date(
      new Date(`${thisMonday}T00:00:00Z`).getTime() -
        (HISTORY_UI.performanceTrendWeeks - 1 - index) * 7 * DAY_MS,
    )
      .toISOString()
      .slice(0, 10);
    const end = new Date(new Date(`${start}T00:00:00Z`).getTime() + 7 * DAY_MS)
      .toISOString()
      .slice(0, 10);
    return { start, end };
  });

  return state.activities
    .map((activity) => {
      const records = state.executions.filter((record) => record.activityId === activity.id);
      const durations = records
        .map(executionDurationMinutes)
        .filter((value): value is number => value !== null);
      const actualHoursPerRun =
        durations.length > 0
          ? durations.reduce((sum, value) => sum + value, 0) / durations.length / MINUTES_PER_HOUR
          : null;
      const expectedHoursPerRun = activity.metrics.expectedTime;
      return {
        activityId: activity.id,
        activityName: activity.name,
        executionCount: records.length,
        actualHoursPerRun,
        expectedHoursPerRun,
        varianceHours:
          actualHoursPerRun !== null && expectedHoursPerRun !== null
            ? actualHoursPerRun - expectedHoursPerRun
            : null,
        successRatePercent:
          records.length > 0
            ? Math.round(
                (records.filter((record) => record.outcome === "success").length / records.length) *
                  100,
              )
            : null,
        trend: weeks.map((week) => {
          const inWeek = records.filter((record) => {
            const at = record.startedAt || record.createdAt;
            if (!at) return false;
            const day = localTodayISO(new Date(at));
            return day >= week.start && day < week.end;
          });
          const weekDurations = inWeek
            .map(executionDurationMinutes)
            .filter((value): value is number => value !== null);
          return {
            weekStart: week.start,
            actualHoursPerRun:
              weekDurations.length > 0
                ? weekDurations.reduce((sum, value) => sum + value, 0) /
                  weekDurations.length /
                  MINUTES_PER_HOUR
                : null,
            executions: inWeek.length,
          };
        }),
        improvementResults: state.improvements
          .filter((action) => action.sourceActivityId === activity.id && action.status === "done")
          .map((action) => ({
            id: action.id,
            title: action.title,
            timeDeltaHours:
              compareImprovementMetrics(action).find((row) => row.metric === "time")?.delta ?? null,
          })),
      };
    })
    .filter((row) => row.executionCount > 0 || row.improvementResults.length > 0);
}
