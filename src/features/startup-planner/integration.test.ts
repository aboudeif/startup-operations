import { describe, expect, it } from "vitest";
import { STORAGE_KEYS } from "../../config/app-config";
import { createFiveSTask, createEmptyFiveSState, moveFiveSTask } from "./5sService";
import { DEFAULT_STATE } from "./constants";
import { deleteActivity, deleteLane, deleteRole } from "./deletions";
import { createActivity, raciIssues, roleDistribution } from "./domain";
import { analyzeFlow } from "./flow-analysis";
import { layoutFlowNodes } from "./flow-geometry";
import { validateWorkspace, type Workspace } from "./integrity";
import { createStorageService } from "./storage-service";
import { createMemoryStorage } from "./test-storage";
import type { AppState } from "./types";

/**
 * M8 integration tests: the seven cross-module scenarios from the
 * stabilization plan (Phase 8). Each drives several domain modules
 * together through the storage service, the way the page does, and
 * asserts the workspace stays integrity-clean and reloadable.
 */

function basePlanner(): AppState {
  return structuredClone(DEFAULT_STATE);
}

function workspaceWithLinkedActivities(): Workspace {
  const planner = basePlanner();
  const intake = createActivity({
    id: "a-intake",
    name: "Receive order",
    typeId: "t1",
    roles: [
      { roleId: "r1", responsibility: "accountable" },
      { roleId: "r4", responsibility: "responsible" },
    ],
    flow: ["a-fulfil"],
    subtasks: [
      {
        id: "s-check",
        title: "Check stock",
        ownerRoleId: "r4",
        status: "active",
        expectedOutput: "Stock confirmed",
        notes: "",
      },
    ],
  });
  const fulfil = createActivity({
    id: "a-fulfil",
    name: "Fulfil order",
    typeId: "t2",
    roles: [{ roleId: "r4", responsibility: "accountable" }],
    flow: ["a-ship"],
  });
  const ship = createActivity({
    id: "a-ship",
    name: "Ship order",
    typeId: "t3",
    roles: [{ roleId: "r4", responsibility: "accountable" }],
  });
  planner.activities = [intake, fulfil, ship];
  const fiveS = createEmptyFiveSState();
  fiveS.sort = [
    createFiveSTask("Tidy intake bench", {
      ownerRoleId: "r4",
      sourceActivityId: "a-intake",
      sourceSubtaskId: "s-check",
    }),
  ];
  return { planner, fiveS };
}

describe("integration: Create Lane -> Activity -> Assign Roles", () => {
  it("persists a new lane, activity, and RACI assignments across reload", () => {
    const storage = createMemoryStorage();
    const service = createStorageService(storage);
    const planner = basePlanner();
    planner.types = [...planner.types, { id: "lane-qa", name: "Quality", color: "#0f766e" }];
    planner.activities = [
      createActivity({
        id: "a-inspect",
        name: "Inspect batch",
        typeId: "lane-qa",
        roles: [
          { roleId: "r1", responsibility: "accountable" },
          { roleId: "r4", responsibility: "responsible" },
          { roleId: "r2", responsibility: "consulted" },
        ],
      }),
    ];
    expect(raciIssues(planner.activities[0])).toEqual([]);
    expect(service.savePlanner(planner).ok).toBe(true);

    const reloaded = createStorageService(storage).load();
    expect(reloaded.planner.status).toBe("valid");
    if (reloaded.planner.status !== "valid") return;
    expect(reloaded.planner.state.types.map((lane) => lane.name)).toContain("Quality");
    expect(reloaded.planner.state.activities[0].roles).toHaveLength(3);
    const distribution = roleDistribution(reloaded.planner.state);
    expect(distribution.find((entry) => entry.role.id === "r1")?.byLevel.accountable).toBe(1);
    expect(validateWorkspace(reloaded.planner.state)).toEqual([]);
  });
});

describe("integration: Activity -> Connect -> Flow Map data", () => {
  it("connected activities appear as classified links with laid-out nodes", () => {
    const { planner } = workspaceWithLinkedActivities();
    const analysis = analyzeFlow(planner);
    expect(analysis.links).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ fromId: "a-intake", toId: "a-fulfil", kind: "downstream" }),
        expect.objectContaining({ fromId: "a-fulfil", toId: "a-ship", kind: "downstream" }),
      ]),
    );
    expect(analysis.independentIds).toEqual([]);
    expect(analysis.criticalPath?.activityIds).toEqual(["a-intake", "a-fulfil", "a-ship"]);

    const layout = layoutFlowNodes(
      planner.types.length,
      planner.activities.map((activity) => ({
        id: activity.id,
        laneIndex: planner.types.findIndex((lane) => lane.id === activity.typeId),
      })),
      analysis.links,
    );
    const laidOutIds = layout.columns.flat();
    expect([...layout.nodes.keys()].sort()).toEqual(["a-fulfil", "a-intake", "a-ship"]);
    expect(laidOutIds.sort()).toEqual(["a-fulfil", "a-intake", "a-ship"]);
  });
});

describe("integration: Delete Lane -> references clean", () => {
  it("removes lane activities, inbound flow links, and unlinks 5S sources", () => {
    const workspace = workspaceWithLinkedActivities();
    const result = deleteLane(workspace, "t1");
    expect(result.impact.found).toBe(true);
    expect(result.workspace.planner.activities.map((a) => a.id)).toEqual(["a-fulfil", "a-ship"]);
    expect(validateWorkspace(result.workspace.planner, result.workspace.fiveS)).toEqual([]);
    // The 5S task survives, unlinked from the deleted source.
    const task = result.workspace.fiveS.sort[0];
    expect(task.title).toBe("Tidy intake bench");
    expect(task.sourceActivityId).toBeUndefined();
    expect(task.sourceSubtaskId).toBeUndefined();

    const storage = createMemoryStorage();
    const service = createStorageService(storage);
    expect(service.saveWorkspace(result.workspace).ok).toBe(true);
    const reloaded = service.load();
    expect(reloaded.planner.status).toBe("valid");
    if (reloaded.planner.status === "valid") {
      expect(reloaded.planner.state.activities).toHaveLength(2);
    }
  });
});

describe("integration: Delete Role -> assignments clean", () => {
  it("unassigns activities and subtasks and clears 5S owners", () => {
    const workspace = workspaceWithLinkedActivities();
    const result = deleteRole(workspace, "r4");
    expect(result.impact.found).toBe(true);
    for (const activity of result.workspace.planner.activities) {
      expect(activity.roles.some((assignment) => assignment.roleId === "r4")).toBe(false);
      for (const subtask of activity.subtasks) {
        expect(subtask.ownerRoleId).not.toBe("r4");
      }
    }
    expect(result.workspace.fiveS.sort[0].ownerRoleId).toBeNull();
    expect(validateWorkspace(result.workspace.planner, result.workspace.fiveS)).toEqual([]);
  });
});

describe("integration: Import -> Sanitize -> Save -> Reload", () => {
  it("repairs a messy import file and reloads the cleaned workspace", () => {
    const messy = JSON.stringify({
      types: [{ id: "t1", name: "  Ops  ", color: "#000000" }],
      roles: [{ id: "r1", name: "Founder" }],
      activities: [
        {
          id: "a1",
          name: "  Messy activity ",
          typeId: "missing-lane",
          warning: "purple",
          wastes: ["waiting", "not-a-waste"],
          metrics: { time: -3, cost: "lots", efficiency: 250 },
          flow: ["a1", "ghost", "ghost"],
          roles: [
            { roleId: "r1", responsibility: "accountable" },
            { roleId: "r1", responsibility: "responsible" },
            { roleId: "ghost-role", responsibility: "informed" },
          ],
          subtasks: [{ id: "s1", title: "", ownerRoleId: "ghost-role", status: "weird" }],
        },
      ],
    });
    const storage = createMemoryStorage();
    const service = createStorageService(storage);
    const imported = service.importPlanner(messy);
    expect(imported.status).toBe("valid");
    if (imported.status !== "valid") return;
    expect(imported.issueCount).toBeGreaterThan(0);
    const activity = imported.state.activities[0];
    expect(activity.name).toBe("Messy activity");
    expect(activity.typeId).toBe("t1");
    expect(activity.warning).toBe("green");
    expect(activity.wastes).toEqual(["waiting"]);
    expect(activity.metrics.efficiency).toBe(100);
    expect(activity.flow).toEqual([]);
    expect(activity.roles).toEqual([{ roleId: "r1", responsibility: "accountable" }]);
    expect(activity.subtasks[0].ownerRoleId).toBeNull();
    expect(validateWorkspace(imported.state)).toEqual([]);

    expect(service.savePlanner(imported.state).ok).toBe(true);
    const reloaded = createStorageService(storage).load();
    expect(reloaded.planner.status).toBe("valid");
    if (reloaded.planner.status === "valid") {
      expect(reloaded.planner.state).toEqual(imported.state);
      expect(reloaded.planner.issueCount).toBe(0);
    }
  });
});

describe("integration: Corrupted Storage -> Recovery", () => {
  it("keeps the good backup restorable when the main payload is corrupt (B-20)", () => {
    const good = basePlanner();
    good.activities = [createActivity({ id: "a1", name: "Kept", typeId: "t1" })];
    const storage = createMemoryStorage();
    const service = createStorageService(storage);
    // A restorable backup exists (e.g. preserved before an import)…
    expect(service.preservePlannerBackup(service.exportPlanner(good))).toBe(true);
    // …then the main payload is damaged.
    storage.setItem(STORAGE_KEYS.planner, "{corrupt!!");

    const loaded = service.load();
    expect(loaded.planner.status).toBe("corrupt");
    if (loaded.planner.status === "corrupt") {
      expect(loaded.planner.raw).toBe("{corrupt!!");
      // The damaged payload did NOT overwrite the good backup.
      expect(loaded.planner.backupPreserved).toBe(false);
    }
    // Main key untouched (autosave stays off during recovery).
    expect(storage.dump()[STORAGE_KEYS.planner]).toBe("{corrupt!!");

    const backup = service.loadPlannerBackup();
    expect(backup?.status).toBe("valid");
    if (backup?.status !== "valid") return;
    expect(backup.state.activities.map((a) => a.name)).toEqual(["Kept"]);

    // Restoring the backup (what the recovery panel does) reloads clean.
    expect(service.savePlanner(backup.state).ok).toBe(true);
    const after = service.load();
    expect(after.planner.status).toBe("valid");
    if (after.planner.status === "valid") {
      expect(after.planner.state.activities[0].name).toBe("Kept");
    }
  });

  it("preserves the damaged payload in an empty backup slot", () => {
    const storage = createMemoryStorage({ [STORAGE_KEYS.planner]: "not json" });
    const service = createStorageService(storage);
    const loaded = service.load();
    expect(loaded.planner.status).toBe("corrupt");
    if (loaded.planner.status === "corrupt") {
      expect(loaded.planner.backupPreserved).toBe(true);
    }
    expect(storage.dump()[STORAGE_KEYS.plannerBackup]).toBe("not json");
  });
});

describe("integration: Planner Activity -> 5S Task -> Delete Source Activity", () => {
  it("keeps and unlinks the 5S task, which can still move sections", () => {
    const workspace = workspaceWithLinkedActivities();
    const result = deleteActivity(workspace, "a-intake");
    expect(result.impact.found).toBe(true);
    expect(validateWorkspace(result.workspace.planner, result.workspace.fiveS)).toEqual([]);
    const task = result.workspace.fiveS.sort[0];
    expect(task.sourceActivityId).toBeUndefined();
    expect(task.sourceSubtaskId).toBeUndefined();
    expect(task.ownerRoleId).toBe("r4");

    const moved = moveFiveSTask(result.workspace.fiveS, "sort", "sustain", task.id);
    expect(moved.sort).toHaveLength(0);
    expect(moved.sustain.map((entry) => entry.id)).toEqual([task.id]);

    const storage = createMemoryStorage();
    const service = createStorageService(storage);
    expect(service.saveWorkspace({ planner: result.workspace.planner, fiveS: moved }).ok).toBe(
      true,
    );
    const reloaded = service.load();
    expect(reloaded.fiveS.status).toBe("valid");
    if (reloaded.fiveS.status === "valid") {
      expect(reloaded.fiveS.state.sustain[0].title).toBe("Tidy intake bench");
    }
  });
});
