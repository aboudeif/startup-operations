import { describe, expect, it } from "vitest";
import { STORAGE_SCHEMA } from "../../config/app-config";
import {
  buildFiveSExport,
  createEmptyFiveSState,
  createFiveSTask,
  fiveSDueStatus,
  fiveSReport,
  localTodayISO,
  moveFiveSTask,
  sanitizeFiveSState,
  updateFiveSTask,
  validateFiveSTaskInput,
} from "./5sService";
import { FIVE_S_SECTION_KEYS, type FiveSState } from "./five-s-types";

const allTasks = (state: FiveSState) => FIVE_S_SECTION_KEYS.flatMap((key) => state[key]);

describe("completedAt history (schema v5 migration)", () => {
  it("keeps the shared schema current (v7 since M13)", () => {
    expect(STORAGE_SCHEMA.current).toBe(14);
  });

  it("migrates legacy completed tasks with updatedAt as the completion estimate", () => {
    const state = sanitizeFiveSState({
      sort: [
        {
          id: "old-done",
          title: "Legacy done",
          completed: true,
          createdAt: "2026-11-01T09:00:00.000Z",
          updatedAt: "2026-11-20T09:00:00.000Z",
        },
        {
          id: "old-open",
          title: "Legacy open",
          completed: false,
          completedAt: "2026-11-20T09:00:00.000Z",
        },
      ],
    });
    expect(state.sort[0].completedAt).toBe("2026-11-20T09:00:00.000Z");
    // Open tasks never carry a completion timestamp.
    expect(state.sort[1].completedAt).toBeNull();
  });

  it("stamps completion, clears on reopen, and preserves history on other edits", () => {
    const task = createFiveSTask("Label shelves");
    expect(task.completedAt).toBeNull();
    const done = updateFiveSTask(task, { completed: true });
    expect(done.completedAt).not.toBeNull();
    const renamed = updateFiveSTask(done, { title: "Label all shelves" });
    expect(renamed.completedAt).toBe(done.completedAt);
    const reopened = updateFiveSTask(done, { completed: false });
    expect(reopened.completedAt).toBeNull();
  });
});

describe("moveFiveSTask duplicate safety", () => {
  it("never duplicates, even when copies exist in several sections", () => {
    const task = createFiveSTask("Sort tools");
    const state: FiveSState = {
      ...createEmptyFiveSState(),
      sort: [task],
      shine: [{ ...task }],
      sustain: [{ ...task }, createFiveSTask("Other")],
    };
    const moved = moveFiveSTask(state, "sort", "standardize", task.id);
    expect(allTasks(moved).filter((item) => item.id === task.id)).toHaveLength(1);
    expect(moved.standardize.map((item) => item.id)).toEqual([task.id]);
    expect(moved.sustain).toHaveLength(1);
  });

  it("moving to the section it already solely occupies is a no-op", () => {
    const task = createFiveSTask("Sort tools");
    const state = { ...createEmptyFiveSState(), sort: [task] };
    expect(moveFiveSTask(state, "sort", "sort", task.id)).toBe(state);
  });
});

describe("validateFiveSTaskInput", () => {
  it("explains title, due-date, owner, and priority problems", () => {
    expect(
      validateFiveSTaskInput(
        { title: "  ", dueDate: "2026-02-30", ownerRoleId: "gone", priority: "urgent" },
        new Set(["r1"]),
      ),
    ).toEqual(["title-required", "due-date-invalid", "owner-unknown", "priority-invalid"]);
    expect(
      validateFiveSTaskInput(
        { title: "Clean", dueDate: "2026-12-20", ownerRoleId: "r1", priority: "high" },
        new Set(["r1"]),
      ),
    ).toEqual([]);
    expect(
      validateFiveSTaskInput({
        title: "Clean",
        dueDate: null,
        ownerRoleId: null,
        priority: "low",
      }),
    ).toEqual([]);
  });
});

describe("fiveSReport", () => {
  const today = "2026-12-16"; // a Wednesday
  const state: FiveSState = {
    ...createEmptyFiveSState(),
    sort: [
      { ...createFiveSTask("Overdue high", { priority: "high", dueDate: "2026-12-10" }) },
      { ...createFiveSTask("Due today", { priority: "low", dueDate: today }) },
      { ...createFiveSTask("Future", { priority: "medium", dueDate: "2026-12-25" }) },
      {
        ...createFiveSTask("Done late but done", { priority: "high", dueDate: "2026-12-01" }),
        completed: true,
        completedAt: "2026-12-15T10:00:00.000Z",
      },
    ],
    shine: [
      {
        ...createFiveSTask("Done last week", { priority: "low" }),
        completed: true,
        completedAt: "2026-12-08T10:00:00.000Z",
      },
      { ...createFiveSTask("Overdue older", { priority: "medium", dueDate: "2026-12-01" }) },
    ],
  };

  it("summarizes overdue (most overdue first) and due-today, ignoring completed", () => {
    const report = fiveSReport(state, today);
    expect(report.overdue.map((entry) => entry.title)).toEqual(["Overdue older", "Overdue high"]);
    expect(report.overdue[0].daysOverdue).toBe(15);
    expect(report.dueTodayCount).toBe(1);
    expect(fiveSDueStatus(state.sort[3], today)).toBe("completed");
  });

  it("distributes priorities with open/completed split", () => {
    const report = fiveSReport(state, today);
    expect(report.priorityDistribution).toEqual([
      { priority: "low", total: 2, open: 1, completed: 1 },
      { priority: "medium", total: 2, open: 2, completed: 0 },
      { priority: "high", total: 2, open: 1, completed: 1 },
    ]);
    expect(report.summary.sections.find((section) => section.key === "sort")?.percentage).toBe(25);
  });

  it("buckets completions into Monday-start weeks with a cumulative total", () => {
    const report = fiveSReport(state, today);
    expect(report.completionTrend).toHaveLength(8);
    const last = report.completionTrend[report.completionTrend.length - 1];
    const previous = report.completionTrend[report.completionTrend.length - 2];
    expect(last.weekStart).toBe("2026-12-14"); // Monday
    expect(last.completed).toBe(1);
    expect(previous.weekStart).toBe("2026-12-07");
    expect(previous.completed).toBe(1);
    expect(last.cumulative).toBe(2);
  });

  it("export keeps board sections restorable and adds the report block", () => {
    const exported = buildFiveSExport(state, today);
    expect(exported.sort).toHaveLength(4);
    expect(exported.report.generatedAt).toBeTruthy();
    expect(exported.report.overdue).toHaveLength(2);
    expect(exported.report.priorityDistribution).toHaveLength(3);
    expect(exported.report.completionTrend).toHaveLength(8);
    // Restoring the export as a board drops the report block, keeps tasks.
    const restored = sanitizeFiveSState(exported);
    expect(allTasks(restored)).toHaveLength(6);
    expect(restored.sort[3].completedAt).toBe("2026-12-15T10:00:00.000Z");
  });

  it("localTodayISO uses local calendar components", () => {
    expect(localTodayISO(new Date(2026, 11, 16, 23, 59))).toBe("2026-12-16");
  });
});
