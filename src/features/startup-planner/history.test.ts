import { describe, expect, it } from "vitest";
import { STORAGE_SCHEMA } from "../../config/app-config";
import { DEFAULT_STATE } from "./constants";
import { deleteActivity } from "./deletions";
import { createEmptyFiveSState } from "./5sService";
import {
  activityHistory,
  appendHistory,
  captureSnapshot,
  diffHistory,
  executionHistory,
  historicalPerformance,
  makeAuditEvent,
  recordHistory,
  restoreSnapshot,
  snapshotsFor,
  startupTimeline,
} from "./history";
import { improvementFromActivity, updateImprovement } from "./improvements";
import { repairWorkspace, validateWorkspace } from "./integrity";
import { sanitizeState } from "./storage";
import type { Activity, AppState, ExecutionRecord } from "./types";

/** M17: Operational History & Audit Trail (schema v11). */

const NOW = "2026-12-16T08:00:00.000Z";
const LATER = "2026-12-17T08:00:00.000Z";

function activity(patch: Partial<Activity> = {}): Activity {
  return {
    id: "a1",
    name: "Onboarding",
    typeId: "t1",
    description: "Welcome new customers",
    objective: "",
    trigger: "",
    inputs: "",
    outputs: "",
    expectedOutcome: "",
    executionSteps: "Step one",
    warning: "green",
    wastes: [],
    metrics: {
      time: 4,
      expectedTime: 2,
      cost: 100,
      efficiency: 50,
      frequency: 5,
      measurementPeriod: "weekly",
    },
    flow: [],
    roles: [{ roleId: "r1", responsibility: "accountable" }],
    subtasks: [],
    customerOutcomeIds: [],
    productPillarIds: [],
    productIds: [],
    sopIds: [],
    flowSteps: [],
    nextExecutionDate: "",
    reviewDate: "",
    ...patch,
  };
}

function state(patch: Partial<AppState> = {}): AppState {
  return { ...structuredClone(DEFAULT_STATE), activities: [activity()], ...patch };
}

const execution: ExecutionRecord = {
  id: "e1",
  activityId: "a1",
  activityNameSnapshot: "Onboarding",
  taskId: null,
  startedAt: "2026-12-15T09:00:00.000Z",
  endedAt: "2026-12-15T13:00:00.000Z",
  executorRoleId: "r1",
  executorName: "Sara",
  executorContactId: null,
  actualDurationMinutes: 240,
  actualCost: 110,
  outcome: "partial",
  outcomeNotes: "",
  blockers: "Missing documents",
  notes: "",
  handoffs: [{ id: "h1", toRoleId: null, toPersonName: "Omar", note: "Review", at: NOW }],
  createdAt: NOW,
};

describe("schema v11 migration", () => {
  it("is current and pre-v11 data migrates losslessly to empty history", () => {
    expect(STORAGE_SCHEMA.current).toBe(14);
    const migrated = sanitizeState({
      types: [{ id: "t1", name: "Ops", color: "#000000" }],
      activities: [{ id: "a1", name: "Onboarding", typeId: "t1" }],
      improvements: [{ id: "i1", title: "Cut wait" }],
    });
    expect(migrated.auditEvents).toEqual([]);
    expect(migrated.snapshots).toEqual([]);
    expect(migrated.improvements[0].title).toBe("Cut wait");
  });

  it("sanitize keeps incomplete events flagged and dedupes duplicates", () => {
    const migrated = sanitizeState({
      types: [{ id: "t1", name: "Ops", color: "#000000" }],
      auditEvents: [
        { id: "ev1", kind: "activity-created", at: NOW, dedupeKey: "k1" },
        { id: "ev1", kind: "activity-created", at: NOW, dedupeKey: "k2" },
        { id: "ev2", kind: "activity-created", at: NOW, dedupeKey: "k1" },
        { id: "ev3", kind: "bogus", at: "not-a-date", dedupeKey: "k3" },
        "garbage",
      ],
      snapshots: [
        { id: "s1", kind: "activity-flow", version: 2, data: { flow: [] } },
        { id: "s1", kind: "activity-flow", version: 3, data: { flow: ["x"] } },
        { id: "s2", kind: "bogus-kind", data: {} },
      ],
    });
    expect(migrated.auditEvents.map((event) => event.id)).toEqual(["ev1", "ev3"]);
    expect(migrated.auditEvents[1].incomplete).toBe(true);
    expect(migrated.auditEvents[1].at).toBe("");
    expect(migrated.snapshots).toHaveLength(1);
    expect(migrated.snapshots[0].version).toBe(2);
    expect(migrated.snapshots[0].data).toEqual({ flow: [] });
  });
});

describe("audit diff recording", () => {
  it("activity creation records event + documentation/flow snapshots v1", () => {
    const prev = state({ activities: [] });
    const next = recordHistory(prev, state(), NOW);
    expect(next.auditEvents.map((event) => event.kind)).toEqual(["activity-created"]);
    expect(next.snapshots.map((snapshot) => snapshot.kind).sort()).toEqual([
      "activity-documentation",
      "activity-flow",
    ]);
    expect(next.snapshots.every((snapshot) => snapshot.version === 1)).toBe(true);
    expect(next.auditEvents[0].source).toBe("ui");
    expect(next.auditEvents[0].snapshotId).toBeTruthy();
  });

  it("documentation, flow, role, and metric changes are separate events with snapshots", () => {
    const prev = state();
    const edited = state({
      activities: [
        activity({
          description: "New description",
          flow: [],
          flowSteps: [
            {
              id: "fs1",
              kind: "action",
              title: "Call",
              description: "",
              roleId: "r1",
              inputs: "",
              outputs: "",
              dependencyActivityIds: [],
            },
          ],
          roles: [{ roleId: "r2", responsibility: "responsible" }],
          metrics: { ...activity().metrics, time: 3 },
        }),
      ],
    });
    const next = recordHistory(prev, edited, NOW);
    const kinds = next.auditEvents.map((event) => event.kind);
    expect(kinds).toContain("activity-documentation-changed");
    expect(kinds).toContain("activity-flow-changed");
    expect(kinds).toContain("activity-roles-changed");
    expect(kinds).toContain("activity-performance-changed");
    const doc = next.auditEvents.find((event) => event.kind === "activity-documentation-changed")!;
    expect(doc.changedFields).toContain("description");
    // Snapshots hold the PREVIOUS version.
    const docSnapshot = next.snapshots.find((s) => s.kind === "activity-documentation")!;
    expect((docSnapshot.data as Activity).description).toBe("Welcome new customers");
    const flowSnapshot = next.snapshots.find((s) => s.kind === "activity-flow")!;
    expect((flowSnapshot.data as { flowSteps: unknown[] }).flowSteps).toEqual([]);
    expect(next.snapshots.some((s) => s.kind === "operating-model")).toBe(true);
  });

  it("no change records nothing; re-recording the same commit dedupes", () => {
    const prev = state();
    expect(diffHistory(prev, structuredClone(prev), NOW).events).toEqual([]);
    const edited = state({ activities: [activity({ description: "Changed" })] });
    const once = recordHistory(prev, edited, NOW);
    const twice = appendHistory(once, diffHistory(prev, edited, NOW).events, []);
    // Same dedupeKey (kind|entity|time|fields) collapses.
    expect(twice.auditEvents).toHaveLength(once.auditEvents.length);
  });

  it("task/improvement completion, product, profile, role, SOP changes are audited", () => {
    const prev = state({
      improvements: [improvementFromActivity(activity(), { title: "x" }, NOW)],
    });
    const done = updateImprovement(prev.improvements[0], { status: "done" }, LATER, activity());
    const next = recordHistory(
      prev,
      {
        ...prev,
        improvements: [done],
        profile: { ...prev.profile, name: "New Name" },
        products: [
          {
            id: "p1",
            name: "App",
            kind: "product" as const,
            description: "",
            valueProposition: "",
            segmentIds: [],
          },
        ],
        sops: [
          { id: "sop1", title: "How", purpose: "", steps: "", reviewDate: "", ownerRoleId: null },
        ],
      },
      LATER,
    );
    const kinds = next.auditEvents.map((event) => event.kind);
    expect(kinds).toContain("improvement-completed");
    expect(kinds).toContain("startup-profile-changed");
    expect(kinds).toContain("product-created");
    expect(kinds).toContain("sop-created");
    const improvementEvent = next.auditEvents.find(
      (event) => event.kind === "improvement-completed",
    )!;
    expect(improvementEvent.activityId).toBe("a1");
  });

  it("execution creation is not audited (separate record); deletion is", () => {
    const prev = state();
    const withExecution = recordHistory(prev, state({ executions: [execution] }), NOW);
    expect(withExecution.auditEvents).toEqual([]);
    const deleted = recordHistory(state({ executions: [execution] }), state(), LATER);
    expect(deleted.auditEvents.map((event) => event.kind)).toEqual(["execution-deleted"]);
    expect(deleted.auditEvents[0].actorName).toBe("Sara");
  });
});

describe("snapshot immutability and restore", () => {
  it("current edits never mutate a snapshot", () => {
    const source = activity();
    const snapshot = captureSnapshot(
      "activity-documentation",
      "a1",
      source.name,
      source,
      [],
      NOW,
      "created",
    );
    source.description = "Mutated after capture";
    source.metrics.time = 99;
    expect((snapshot.data as Activity).description).toBe("Welcome new customers");
    expect((snapshot.data as Activity).metrics.time).toBe(4);
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(snapshot.data)).toBe(true);
  });

  it("versions count up per kind+entity", () => {
    const first = captureSnapshot(
      "activity-flow",
      "a1",
      "Onboarding",
      { flow: [] },
      [],
      NOW,
      "created",
    );
    const second = captureSnapshot(
      "activity-flow",
      "a1",
      "Onboarding",
      { flow: [] },
      [first],
      LATER,
      "changed",
    );
    const other = captureSnapshot(
      "activity-flow",
      "a2",
      "Other",
      { flow: [] },
      [first],
      LATER,
      "created",
    );
    expect([first.version, second.version, other.version]).toEqual([1, 2, 1]);
  });

  it("restoring old documentation/flow versions copies out, snapshot unchanged", () => {
    const prev = state();
    const edited = state({
      activities: [
        activity({
          description: "V2 description",
          flowSteps: [
            {
              id: "fs1",
              kind: "action",
              title: "New step",
              description: "",
              roleId: null,
              inputs: "",
              outputs: "",
              dependencyActivityIds: [],
            },
          ],
        }),
      ],
    });
    const recorded = recordHistory(prev, edited, NOW);
    const docSnapshot = snapshotsFor(recorded, "activity-documentation", "a1")[0];
    const restored = restoreSnapshot(recorded, docSnapshot.id);
    expect(restored.restored).toBe(true);
    if (restored.restored) {
      expect(restored.state.activities[0].description).toBe("Welcome new customers");
      // Documentation restore keeps current flow.
      expect(restored.state.activities[0].flowSteps).toHaveLength(1);
      // Committing the restore is itself audited + snapshots pre-restore.
      const committed = recordHistory(recorded, restored.state, LATER);
      expect(
        committed.auditEvents.some(
          (event) => event.kind === "activity-documentation-changed" && event.at === LATER,
        ),
      ).toBe(true);
    }
    const flowSnapshot = snapshotsFor(recorded, "activity-flow", "a1")[0];
    const flowRestored = restoreSnapshot(recorded, flowSnapshot.id);
    expect(flowRestored.restored).toBe(true);
    if (flowRestored.restored) {
      expect(flowRestored.state.activities[0].flowSteps).toEqual([]);
      expect(flowRestored.state.activities[0].description).toBe("V2 description");
    }
    expect((docSnapshot.data as Activity).description).toBe("Welcome new customers");
  });

  it("deleted entity snapshots are view-only; operating model is view-only", () => {
    const recorded = recordHistory(state(), state({ activities: [] }), NOW);
    const snapshot = snapshotsFor(recorded, "activity-documentation", "a1")[0];
    expect(restoreSnapshot(recorded, snapshot.id)).toEqual({
      restored: false,
      reason: "entity-missing",
    });
    const model = captureSnapshot("operating-model", null, "", { types: [] }, [], NOW, "changed");
    expect(restoreSnapshot({ ...recorded, snapshots: [model] }, model.id)).toEqual({
      restored: false,
      reason: "view-only",
    });
  });
});

describe("history views", () => {
  it("activity history merges audit + executions; survives activity deletion", () => {
    const created = recordHistory(state({ activities: [] }), state(), NOW);
    const withExecution = { ...created, executions: [execution] };
    const edited = recordHistory(
      withExecution,
      { ...withExecution, activities: [activity({ description: "V2" })] },
      LATER,
    );
    const entries = activityHistory(edited, "a1");
    expect(entries.map((entry) => entry.kind)).toContain("activity-created");
    expect(entries.map((entry) => entry.kind)).toContain("execution");
    expect(entries.map((entry) => entry.kind)).toContain("activity-documentation-changed");

    const deleted = deleteActivity({ planner: edited, fiveS: createEmptyFiveSState() }, "a1")
      .workspace.planner;
    const recordedDeletion = recordHistory(edited, deleted, LATER);
    const afterDeletion = activityHistory(recordedDeletion, "a1");
    expect(afterDeletion.map((entry) => entry.kind)).toContain("activity-deleted");
    expect(afterDeletion.map((entry) => entry.kind)).toContain("activity-created");
    // Execution history keeps the name snapshot after deletion.
    expect(executionHistory(recordedDeletion)[0].activityName).toBe("Onboarding");
  });

  it("execution history shows who/when/result/duration/problem/receiver/status", () => {
    const [row] = executionHistory(state({ executions: [execution] }));
    expect(row.executorLabel).toBe("Sara");
    expect(row.durationMinutes).toBe(240);
    expect(row.expectedMinutes).toBe(120);
    expect(row.status).toBe("finished");
    expect(row.record.blockers).toBe("Missing documents");
    expect(row.handoffReceivers).toEqual(["Omar"]);
    const running = executionHistory(
      state({ executions: [{ ...execution, endedAt: "", actualDurationMinutes: null }] }),
    )[0];
    expect(running.status).toBe("running");
  });

  it("startup timeline categories include achievements and roadmap-ready kind", () => {
    const event = makeAuditEvent(
      {
        kind: "roadmap-milestone",
        entityKind: "roadmap",
        entityId: "m18",
        entityNameSnapshot: "Launch",
      },
      NOW,
    );
    const timeline = startupTimeline(state({ auditEvents: [event], executions: [execution] }));
    expect(timeline.find((entry) => entry.kind === "roadmap-milestone")?.category).toBe("roadmap");
    expect(timeline.find((entry) => entry.kind === "execution")?.category).toBe("execution");
    expect(timeline[0].at >= timeline[1].at).toBe(true);
  });

  it("historical performance: actual vs expected, trend, improvement results", () => {
    const action = updateImprovement(
      improvementFromActivity(activity(), { title: "Speed up" }, NOW),
      { status: "done" },
      LATER,
      activity({ metrics: { ...activity().metrics, time: 2 } }),
    );
    const rows = historicalPerformance(
      state({ executions: [execution], improvements: [action] }),
      "2026-12-16",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].actualHoursPerRun).toBe(4);
    expect(rows[0].expectedHoursPerRun).toBe(2);
    expect(rows[0].varianceHours).toBe(2);
    expect(rows[0].successRatePercent).toBe(0);
    expect(rows[0].trend.some((week) => week.executions === 1)).toBe(true);
    expect(rows[0].improvementResults[0]).toMatchObject({
      title: "Speed up",
      timeDeltaHours: -2,
    });
  });
});

describe("integrity and isolation", () => {
  it("repair dedupes history IDs without touching snapshot data or audit refs", () => {
    const event = makeAuditEvent(
      {
        kind: "activity-deleted",
        entityKind: "activity",
        entityId: "gone",
        entityNameSnapshot: "Gone",
        activityId: "gone",
        activityNameSnapshot: "Gone",
      },
      NOW,
    );
    const snapshot = captureSnapshot(
      "activity-documentation",
      "gone",
      "Gone",
      activity({ id: "gone" }),
      [],
      NOW,
      "deleted",
    );
    const broken = state({
      activities: [],
      auditEvents: [event, { ...event }],
      snapshots: [snapshot, { ...snapshot }],
    });
    const codes = validateWorkspace(broken).map((issue) => issue.code);
    expect(codes).toContain("duplicate-audit-event-id");
    expect(codes).toContain("duplicate-snapshot-id");
    const repaired = repairWorkspace(broken).planner;
    expect(repaired.auditEvents).toHaveLength(2);
    expect(new Set(repaired.auditEvents.map((item) => item.id)).size).toBe(2);
    // Historical references are NOT cleared.
    expect(repaired.auditEvents[0].activityId).toBe("gone");
    expect(repaired.snapshots[0].data).toEqual(snapshot.data);
    expect(validateWorkspace(repaired)).toEqual([]);
  });

  it("history lives in the planner document (multi-startup isolation + round-trip)", () => {
    const one = recordHistory(state({ activities: [] }), state(), NOW);
    const two = state();
    expect(one.auditEvents.length).toBeGreaterThan(0);
    expect(two.auditEvents).toEqual([]);
    const roundTripped = sanitizeState(JSON.parse(JSON.stringify(one)));
    expect(roundTripped.auditEvents).toHaveLength(one.auditEvents.length);
    expect(roundTripped.snapshots).toHaveLength(one.snapshots.length);
  });
});
