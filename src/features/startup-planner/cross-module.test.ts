import { describe, expect, it } from "vitest";
import { startupWorkspaceKeys } from "../../config/app-config";
import { createEmptyFiveSState } from "./5sService";
import { collectCalendarEntries, rescheduleEntry } from "./calendar";
import { DEFAULT_STATE } from "./constants";
import { createContact } from "./contacts";
import { deleteActivity } from "./deletions";
import { createActivity } from "./domain";
import {
  activityHistory,
  historicalPerformance,
  recordHistory,
  snapshotsFor,
  startupTimeline,
} from "./history";
import { improvementFromActivity, improvementsForActivity } from "./improvements";
import { executionAnalytics } from "./intelligence";
import { validateWorkspace } from "./integrity";
import { createInitiative, createMilestone, initiativeView } from "./roadmap";
import { addStartup, ensureStartupRegistry, setActiveStartup } from "./startup-registry";
import { createStorageService } from "./storage-service";
import { createExecution, createTask } from "./tasks";
import { createMemoryStorage } from "./test-storage";
import type { AppState } from "./types";

/**
 * Cross-module integration requirements (MASTER_ROADMAP §4): each of
 * the twelve mandatory examples as an explicit test, driving the
 * real domain modules together the way the page does.
 */

const TODAY = "2026-12-16";
const NOW = "2026-12-16T09:00:00.000Z";

function baseState(patch: Partial<AppState> = {}): AppState {
  return { ...structuredClone(DEFAULT_STATE), ...patch };
}

const linkedActivity = () =>
  createActivity({
    id: "a1",
    name: "Onboard customer",
    typeId: "t2",
    productIds: ["p1"],
    sopIds: ["sop1"],
    roles: [
      { roleId: "r1", responsibility: "accountable" },
      { roleId: "r4", responsibility: "responsible" },
    ],
    subtasks: [
      {
        id: "s1",
        title: "Send welcome",
        ownerRoleId: "r4",
        status: "active",
        expectedOutput: "Email sent",
        notes: "",
      },
    ],
  });

function linkedState(): AppState {
  return baseState({
    activities: [linkedActivity()],
    products: [
      {
        id: "p1",
        name: "Platform",
        kind: "product",
        description: "",
        valueProposition: "Fast onboarding",
        segmentIds: [],
      },
    ],
    sops: [
      {
        id: "sop1",
        title: "Onboarding SOP",
        purpose: "",
        steps: "1. Welcome",
        reviewDate: "",
        ownerRoleId: "r4",
      },
    ],
  });
}

describe("§4 cross-module integration", () => {
  it("1. activity is linked to product, role, and SOP from one record", () => {
    const state = linkedState();
    const activity = state.activities[0];
    expect(state.products.some((product) => activity.productIds.includes(product.id))).toBe(true);
    expect(activity.roles.map((assignment) => assignment.roleId)).toContain("r1");
    expect(state.sops.some((sop) => activity.sopIds.includes(sop.id))).toBe(true);
    expect(validateWorkspace(state, createEmptyFiveSState())).toEqual([]);
  });

  it("2. a task created from an activity appears in the calendar", () => {
    const task = {
      ...createTask(new Date(NOW)),
      id: "t1",
      title: "Call new customer",
      activityId: "a1",
      dueDate: "2026-12-18",
    };
    const state = { ...linkedState(), tasks: [task] };
    const entries = collectCalendarEntries(
      state,
      createEmptyFiveSState(),
      "2026-12-01",
      "2026-12-31",
      TODAY,
    );
    const entry = entries.find((item) => item.sourceId === "t1");
    expect(entry).toMatchObject({ sourceKind: "task", activityIds: ["a1"] });
  });

  it("3. an improvement from an activity appears in 5S tracking", () => {
    const state = linkedState();
    const action = improvementFromActivity(
      state.activities[0],
      {
        title: "Cut onboarding wait",
        problem: "Slow",
        rootCause: "Manual checks",
        fiveSSection: "standardize",
      },
      NOW,
    );
    const next = { ...state, improvements: [action] };
    // Same record is visible from the activity and tracked under its
    // 5S section (the 5S tab renders the shared ImprovementsPanel).
    expect(improvementsForActivity(next, "a1").map((item) => item.id)).toEqual([action.id]);
    expect(action.fiveSSection).toBe("standardize");
    expect(action.sourceActivityNameSnapshot).toBe("Onboard customer");
  });

  it("4. a contact is linked to a role and an activity; holder change edits contact only", () => {
    const contact = {
      ...createContact(new Date(NOW)),
      id: "c1",
      name: "Sara",
      roleIds: ["r4"],
      activityIds: ["a1"],
    };
    const state = { ...linkedState(), contacts: [contact] };
    expect(validateWorkspace(state, createEmptyFiveSState())).toEqual([]);
    const reassigned = {
      ...state,
      contacts: [{ ...contact, roleIds: ["r1"] }],
    };
    // Role definitions themselves are untouched by a holder change.
    expect(reassigned.roles).toEqual(state.roles);
    expect(reassigned.contacts[0].roleIds).toEqual(["r1"]);
  });

  it("5. recording an execution updates history (timeline + activity history)", () => {
    const state = linkedState();
    const execution = {
      ...createExecution(state.activities[0], new Date(NOW)),
      id: "e1",
      endedAt: NOW,
      outcome: "success" as const,
    };
    const next = { ...state, executions: [execution] };
    expect(startupTimeline(next).some((entry) => entry.kind === "execution")).toBe(true);
    expect(activityHistory(next, "a1").some((entry) => entry.id === "execution:e1")).toBe(true);
  });

  it("6. a flow change creates an audit event and an immutable snapshot", () => {
    const before = linkedState();
    const other = createActivity({ id: "a2", name: "Bill customer", typeId: "t3" });
    const withOther = { ...before, activities: [...before.activities, other] };
    const after = {
      ...withOther,
      activities: withOther.activities.map((activity) =>
        activity.id === "a1" ? { ...activity, flow: ["a2"] } : activity,
      ),
    };
    const recorded = recordHistory(withOther, after, NOW);
    expect(
      recorded.auditEvents.some(
        (event) => event.kind === "activity-flow-changed" && event.activityId === "a1",
      ),
    ).toBe(true);
    expect(snapshotsFor(recorded, "activity-flow", "a1").length).toBeGreaterThan(0);
  });

  it("7. updating an activity updates roadmap progress (derived, not copied)", () => {
    const initiative = {
      ...createInitiative(NOW),
      id: "i1",
      title: "Onboarding excellence",
      activityIds: ["a1"],
      measurementRule: "activities" as const,
    };
    const state = { ...linkedState(), roadmapInitiatives: [initiative] };
    expect(initiativeView(state, initiative, TODAY).progress).toBe(0);
    const done = {
      ...state,
      activities: state.activities.map((activity) => ({
        ...activity,
        subtasks: activity.subtasks.map((subtask) => ({ ...subtask, status: "done" as const })),
      })),
    };
    expect(initiativeView(done, initiative, TODAY).progress).toBe(100);
  });

  it("8. a roadmap milestone appears in the calendar", () => {
    const milestone = {
      ...createMilestone(null, NOW),
      id: "m1",
      title: "Launch onboarding v2",
      plannedStart: "2026-12-20",
      plannedEnd: "2026-12-20",
    };
    const state = { ...linkedState(), roadmapMilestones: [milestone] };
    const entries = collectCalendarEntries(
      state,
      createEmptyFiveSState(),
      "2026-12-01",
      "2026-12-31",
      TODAY,
    );
    expect(entries.some((entry) => entry.sourceKind === "roadmap-milestone")).toBe(true);
  });

  it("9. changing a date in the calendar updates the source task", () => {
    const task = {
      ...createTask(new Date(NOW)),
      id: "t1",
      title: "Call",
      activityId: "a1",
      startDate: "2026-12-17",
      dueDate: "2026-12-18",
    };
    const state = { ...linkedState(), tasks: [task] };
    const fiveS = createEmptyFiveSState();
    const entry = collectCalendarEntries(state, fiveS, "2026-12-01", "2026-12-31", TODAY).find(
      (item) => item.sourceId === "t1",
    );
    expect(entry).toBeDefined();
    const moved = rescheduleEntry(state, fiveS, entry as never, "2026-12-21", NOW);
    expect(moved.changed).toBe(true);
    // Span preserved; the single source record moved.
    expect(moved.planner.tasks[0]).toMatchObject({
      startDate: "2026-12-21",
      dueDate: "2026-12-22",
    });
  });

  it("10. switching startups isolates workspaces completely", () => {
    const storage = createMemoryStorage();
    const ensured = ensureStartupRegistry(storage, "Alpha");
    expect(ensured.status).toBe("ready");
    if (ensured.status !== "ready") return;
    const alphaId = ensured.registry.activeStartupId;
    const alpha = createStorageService(storage, startupWorkspaceKeys(alphaId));
    const alphaState = { ...linkedState(), profile: { ...linkedState().profile, name: "Alpha" } };
    expect(alpha.savePlanner(alphaState).ok).toBe(true);

    const { registry: withBeta, record: betaRecord } = addStartup(ensured.registry, "Beta");
    const betaId = betaRecord.id;
    const beta = createStorageService(storage, startupWorkspaceKeys(betaId));
    expect(beta.load().planner.status).toBe("none");

    const switched = setActiveStartup(withBeta, alphaId);
    expect(switched.activeStartupId).toBe(alphaId);
    const reloaded = createStorageService(storage, startupWorkspaceKeys(alphaId)).load().planner;
    expect(reloaded.status).toBe("valid");
    if (reloaded.status === "valid") {
      expect(reloaded.state.profile.name).toBe("Alpha");
      expect(reloaded.state.activities).toHaveLength(1);
    }
  });

  it("11. performance reporting derives from historical executions", () => {
    const state = linkedState();
    const executions = [60, 120].map((minutes, index) => ({
      ...createExecution(state.activities[0], new Date(NOW)),
      id: `e${index}`,
      actualDurationMinutes: minutes,
      actualCost: 50,
      outcome: "success" as const,
    }));
    const next = { ...state, executions };
    const analytics = executionAnalytics(next, { start: null, end: null });
    expect(analytics.inPeriod).toBe(2);
    expect(analytics.cycleTimeMinutes.average).toBe(90);
    expect(historicalPerformance(next).length).toBeGreaterThan(0);
  });

  it("12. deleting a linked source keeps history and leaves no orphans", () => {
    const state = linkedState();
    const action = improvementFromActivity(
      state.activities[0],
      { title: "Improve", problem: "Slow", rootCause: "Manual checks" },
      NOW,
    );
    const execution = {
      ...createExecution(state.activities[0], new Date(NOW)),
      id: "e1",
      endedAt: NOW,
    };
    const task = {
      ...createTask(new Date(NOW)),
      id: "t1",
      title: "Follow up",
      activityId: "a1",
    };
    const before = recordHistory(
      baseState(),
      { ...state, improvements: [action], executions: [execution], tasks: [task] },
      NOW,
    );
    const { workspace } = deleteActivity({ planner: before, fiveS: createEmptyFiveSState() }, "a1");
    const planner = workspace.planner;
    expect(planner.activities).toHaveLength(0);
    // History survives with name snapshots; live links are cleared.
    expect(planner.improvements[0]).toMatchObject({
      sourceActivityId: null,
      sourceActivityNameSnapshot: "Onboard customer",
      rootCause: "Manual checks",
    });
    expect(planner.executions[0].activityNameSnapshot).toBe("Onboard customer");
    expect(planner.tasks[0].activityId).toBeNull();
    expect(planner.auditEvents.length).toBeGreaterThan(0);
    expect(validateWorkspace(planner, workspace.fiveS)).toEqual([]);
  });
});
