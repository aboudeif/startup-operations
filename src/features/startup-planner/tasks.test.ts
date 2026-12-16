import { describe, expect, it } from "vitest";
import { STORAGE_SCHEMA } from "../../config/app-config";
import { DEFAULT_STATE } from "./constants";
import { deleteActivity, deleteRole, deleteTask } from "./deletions";
import { createEmptyFiveSState } from "./5sService";
import { repairWorkspace, validateWorkspace } from "./integrity";
import { sanitizeState } from "./storage";
import {
  completeTask,
  createExecution,
  createRoutine,
  createTask,
  dependencyCreatesCycle,
  executionDurationMinutes,
  isRoutineDue,
  isTaskOverdue,
  isTaskUpcoming,
  nextRecurrenceDate,
  nextRoutineDate,
  operationalReminders,
  plannedVsActual,
  taskViewGroups,
} from "./tasks";
import type { AppState, OperationalTask } from "./types";

/** M14: operational tasks, executions, routines (schema v8). */

const state = (): AppState => structuredClone(DEFAULT_STATE);
const task = (patch: Partial<OperationalTask>): OperationalTask => ({
  ...createTask(new Date("2026-12-16T09:00:00Z")),
  title: "Task",
  ...patch,
});

describe("schema v8 migration", () => {
  it("is the current schema and pre-v8 data migrates losslessly", () => {
    expect(STORAGE_SCHEMA.current).toBe(14);
    const migrated = sanitizeState({
      types: [{ id: "t1", name: "Ops", color: "#000000" }],
      roles: [{ id: "r1", name: "Founder", summary: "" }],
      activities: [{ id: "a1", name: "Ship", typeId: "t1" }],
      sops: [{ id: "sop1", title: "Packing", purpose: "", steps: "" }],
    });
    expect(migrated.activities[0].name).toBe("Ship");
    expect(migrated.sops).toHaveLength(1);
    expect(migrated.tasks).toEqual([]);
    expect(migrated.executions).toEqual([]);
    expect(migrated.routines).toEqual([]);
    expect(migrated.settings.myRoleId).toBeNull();
  });

  it("sanitizes tasks, drops unsafe attachments, keeps opaque future links", () => {
    const migrated = sanitizeState({
      types: [],
      roles: [],
      activities: [],
      tasks: [
        {
          id: "task1",
          title: " Call supplier ",
          status: "bogus",
          priority: "critical",
          dueDate: "2026-02-30",
          contactId: "contact-future",
          roadmapItemId: "roadmap-future",
          dependencyTaskIds: ["task1", "task2", "task2"],
          attachments: [
            { id: "att1", label: "Quote", url: "https://example.com/q.pdf" },
            { id: "att2", label: "Bad", url: "javascript:alert(1)" },
          ],
          checklist: [{ id: "c1", title: "Ask price", done: true }],
          comments: [{ id: "cm1", authorName: "A", body: "Note", createdAt: "bad" }],
        },
      ],
      executions: [{ id: "e1", actualCost: -5, outcome: "bogus" }],
      routines: [
        { id: "rtn1", title: "Review", cadence: "weekly", weekday: 99, reminderTime: "25:99" },
      ],
    });
    const [only] = migrated.tasks;
    expect(only.title).toBe("Call supplier");
    expect(only.status).toBe("todo");
    expect(only.dueDate).toBe("");
    expect(only.contactId).toBe("contact-future");
    expect(only.roadmapItemId).toBe("roadmap-future");
    expect(only.dependencyTaskIds).toEqual(["task2"]);
    expect(only.attachments).toHaveLength(1);
    expect(migrated.executions[0].actualCost).toBe(0);
    expect(migrated.executions[0].outcome).toBe("success");
    expect(migrated.routines[0].weekday).toBe(6);
    expect(migrated.routines[0].reminderTime).toBe("");
  });
});

describe("task planning rules", () => {
  const today = "2026-12-16";
  it("overdue/upcoming use the local calendar day", () => {
    expect(isTaskOverdue(task({ dueDate: "2026-12-15" }), today)).toBe(true);
    expect(isTaskOverdue(task({ dueDate: today }), today)).toBe(false);
    expect(isTaskOverdue(task({ dueDate: "2026-12-15", status: "done" }), today)).toBe(false);
    expect(isTaskUpcoming(task({ dueDate: "2026-12-23" }), today)).toBe(true);
    expect(isTaskUpcoming(task({ dueDate: "2026-12-24" }), today)).toBe(false);
  });

  it("views filter and group from the same source records", () => {
    const tasks = [
      task({ id: "a", assignedRoleId: "r1", activityId: "act1", dueDate: "2026-12-10" }),
      task({ id: "b", assignedRoleId: "r2", dueDate: "2026-12-20" }),
      task({ id: "c", status: "done", dueDate: "2026-12-10" }),
    ];
    const context = { today, myRoleId: "r1", startupName: "Acme" };
    expect(taskViewGroups("my-tasks", tasks, context)[0].tasks.map((t) => t.id)).toEqual(["a"]);
    expect(taskViewGroups("overdue", tasks, context)[0].tasks.map((t) => t.id)).toEqual(["a"]);
    expect(taskViewGroups("upcoming", tasks, context)[0].tasks.map((t) => t.id)).toEqual(["b"]);
    expect(taskViewGroups("by-activity", tasks, context).map((g) => g.key)).toEqual(["act1", ""]);
    expect(taskViewGroups("by-role", tasks, context).map((g) => g.key)).toEqual(["r1", "r2", ""]);
    const byStartup = taskViewGroups("by-startup", tasks, context);
    expect(byStartup).toHaveLength(1);
    expect(byStartup[0].key).toBe("Acme");
    expect(byStartup[0].tasks).toHaveLength(3);
  });

  it("dependencies are cycle-safe", () => {
    const tasks = [
      task({ id: "a", dependencyTaskIds: ["b"] }),
      task({ id: "b", dependencyTaskIds: ["c"] }),
      task({ id: "c" }),
    ];
    expect(dependencyCreatesCycle(tasks, "c", ["a"])).toBe(true);
    expect(dependencyCreatesCycle(tasks, "a", ["a"])).toBe(true);
    expect(dependencyCreatesCycle(tasks, "a", ["c"])).toBe(false);
  });

  it("recurrence advances and completing spawns the next occurrence", () => {
    const weekly = task({
      id: "w",
      startDate: "2026-12-14",
      dueDate: "2026-12-16",
      recurrence: "weekly",
      recurrenceInterval: 2,
      checklist: [{ id: "c1", title: "Step", done: true }],
    });
    expect(nextRecurrenceDate(weekly)).toBe("2026-12-30");
    expect(
      nextRecurrenceDate({
        ...weekly,
        recurrence: "monthly",
        recurrenceInterval: 1,
        dueDate: "2026-01-31",
        startDate: "",
      }),
    ).toBe("2026-02-28");
    expect(nextRecurrenceDate({ ...weekly, recurrenceEndDate: "2026-12-29" })).toBeNull();
    const next = completeTask([weekly], "w", new Date("2026-12-16T10:00:00Z"));
    expect(next).toHaveLength(2);
    expect(next[0].status).toBe("done");
    expect(next[0].completedAt).toBe("2026-12-16T10:00:00.000Z");
    expect(next[1].status).toBe("todo");
    expect(next[1].dueDate).toBe("2026-12-30");
    expect(next[1].startDate).toBe("2026-12-28");
    expect(next[1].checklist[0].done).toBe(false);
  });
});

describe("executions and planned vs actual", () => {
  it("duration derives from start/end and explicit minutes win", () => {
    const record = {
      ...createExecution(null),
      startedAt: "2026-12-16T09:00:00.000Z",
      endedAt: "2026-12-16T10:30:00.000Z",
    };
    expect(executionDurationMinutes(record)).toBe(90);
    expect(executionDurationMinutes({ ...record, actualDurationMinutes: 45 })).toBe(45);
    expect(executionDurationMinutes({ ...record, endedAt: "" })).toBeNull();
  });

  it("compares definition metrics with actuals without overwriting them", () => {
    const planner = state();
    planner.activities = [
      {
        id: "a1",
        name: "Ship",
        typeId: planner.types[0].id,
        description: "",
        objective: "",
        trigger: "",
        inputs: "",
        outputs: "",
        expectedOutcome: "",
        executionSteps: "",
        warning: "green",
        wastes: [],
        metrics: {
          time: 2,
          expectedTime: 1,
          cost: 100,
          efficiency: 80,
          frequency: null,
          measurementPeriod: "per-run",
        },
        flow: [],
        roles: [],
        subtasks: [],
        customerOutcomeIds: [],
        productPillarIds: [],
        productIds: [],
        sopIds: [],
        flowSteps: [],
        nextExecutionDate: "",
        reviewDate: "",
      },
    ];
    planner.executions = [
      { ...createExecution(planner.activities[0]), actualDurationMinutes: 120, actualCost: 150 },
      {
        ...createExecution(planner.activities[0]),
        actualDurationMinutes: 60,
        actualCost: 50,
        outcome: "partial",
      },
    ];
    const [row] = plannedVsActual(planner);
    expect(row.executionCount).toBe(2);
    expect(row.plannedHoursPerRun).toBe(1);
    expect(row.actualHoursPerRun).toBe(1.5);
    expect(row.actualCostPerRun).toBe(100);
    expect(row.successCount).toBe(1);
    expect(planner.activities[0].metrics.time).toBe(2);
  });
});

describe("routines and reminders", () => {
  it("daily/weekly due dates respect completion", () => {
    const daily = { ...createRoutine(), title: "Standup" };
    expect(isRoutineDue(daily, "2026-12-16")).toBe(true);
    expect(isRoutineDue({ ...daily, lastCompletedDate: "2026-12-16" }, "2026-12-16")).toBe(false);
    expect(nextRoutineDate({ ...daily, lastCompletedDate: "2026-12-16" }, "2026-12-16")).toBe(
      "2026-12-17",
    );
    // 2026-12-16 is a Wednesday (weekday 3).
    const weekly = { ...createRoutine(), title: "Review", cadence: "weekly" as const, weekday: 3 };
    expect(isRoutineDue(weekly, "2026-12-16")).toBe(true);
    expect(nextRoutineDate({ ...weekly, lastCompletedDate: "2026-12-16" }, "2026-12-16")).toBe(
      "2026-12-23",
    );
  });

  it("reminders cover overdue, due-soon tasks, and routines", () => {
    const planner = state();
    planner.tasks = [
      task({ id: "a", title: "Late", dueDate: "2026-12-10" }),
      task({ id: "b", title: "Soon", dueDate: "2026-12-17" }),
      task({ id: "c", title: "Far", dueDate: "2027-01-01" }),
    ];
    planner.routines = [{ ...createRoutine(), title: "Daily check", reminderTime: "09:00" }];
    const reminders = operationalReminders(planner, "2026-12-16");
    expect(reminders.map((r) => r.kind)).toEqual(["overdue-task", "due-task", "routine"]);
  });
});

describe("integrity and deletions (M14)", () => {
  it("repair clears dangling links and breaks dependency cycles, keeping records", () => {
    const planner = state();
    planner.tasks = [
      task({ id: "a", activityId: "missing", assignedRoleId: "missing", dependencyTaskIds: ["b"] }),
      task({ id: "b", dependencyTaskIds: ["a", "missing"] }),
    ];
    planner.executions = [
      { ...createExecution(null), id: "e1", activityId: "missing", activityNameSnapshot: "Old" },
    ];
    planner.routines = [{ ...createRoutine(), id: "rtn1", title: "R", roleId: "missing" }];
    planner.settings.myRoleId = "missing";
    const codes = validateWorkspace(planner).map((issue) => issue.code);
    expect(codes).toContain("task-missing-activity");
    expect(codes).toContain("task-dependency-cycle");
    expect(codes).toContain("execution-missing-activity");
    const repaired = repairWorkspace(planner).planner;
    expect(repaired.tasks[0].activityId).toBeNull();
    expect(repaired.tasks[0].assignedRoleId).toBeNull();
    expect(validateWorkspace(repaired)).toEqual([]);
    expect(repaired.executions[0].activityNameSnapshot).toBe("Old");
    expect(repaired.settings.myRoleId).toBeNull();
  });

  it("deleting activity/role/task unlinks instead of destroying work", () => {
    const planner = state();
    const activityId = "a1";
    planner.tasks = [
      task({ id: "t1", activityId, assignedRoleId: planner.roles[0].id }),
      task({ id: "t2", dependencyTaskIds: ["t1"] }),
    ];
    planner.executions = [
      {
        ...createExecution(null),
        id: "e1",
        activityId,
        taskId: "t1",
        activityNameSnapshot: "Ship",
      },
    ];
    planner.routines = [{ ...createRoutine(), id: "rtn1", title: "R", activityId }];
    const workspace = { planner, fiveS: createEmptyFiveSState() };

    const afterTask = deleteTask(workspace, "t1");
    expect(afterTask.impact.dependencyLinksRemoved).toBe(1);
    expect(afterTask.workspace.planner.executions[0].taskId).toBeNull();

    const roleId = planner.roles[0].id;
    planner.settings.myRoleId = roleId;
    const afterRole = deleteRole(workspace, roleId);
    expect(afterRole.workspace.planner.tasks[0].assignedRoleId).toBeNull();
    expect(afterRole.workspace.planner.settings.myRoleId).toBeNull();

    planner.activities = [
      {
        id: activityId,
        name: "Ship",
        typeId: planner.types[0].id,
        description: "",
        objective: "",
        trigger: "",
        inputs: "",
        outputs: "",
        expectedOutcome: "",
        executionSteps: "",
        warning: "green",
        wastes: [],
        metrics: {
          time: 1,
          expectedTime: null,
          cost: 0,
          efficiency: 80,
          frequency: null,
          measurementPeriod: "per-run",
        },
        flow: [],
        roles: [],
        subtasks: [],
        customerOutcomeIds: [],
        productPillarIds: [],
        productIds: [],
        sopIds: [],
        flowSteps: [],
        nextExecutionDate: "",
        reviewDate: "",
      },
    ];
    const afterActivity = deleteActivity(workspace, activityId);
    expect(afterActivity.workspace.planner.tasks[0].activityId).toBeNull();
    expect(afterActivity.workspace.planner.executions[0].activityId).toBeNull();
    expect(afterActivity.workspace.planner.executions[0].activityNameSnapshot).toBe("Ship");
    expect(afterActivity.workspace.planner.routines[0].activityId).toBeNull();
  });
});
