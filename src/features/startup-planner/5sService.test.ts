import { describe, expect, it } from "vitest";
import {
  createEmptyFiveSState,
  createFiveSTask,
  moveFiveSTask,
  sanitizeFiveSState,
  summarizeFiveS,
  updateFiveSTask,
} from "./5sService";

describe("sanitizeFiveSState", () => {
  it("gives pre-existing tasks safe owner/due-date/priority defaults", () => {
    const state = sanitizeFiveSState({
      sort: [{ id: "old", title: "Legacy task", completed: true }],
    });
    expect(state.sort[0].ownerRoleId).toBeNull();
    expect(state.sort[0].dueDate).toBeNull();
    expect(state.sort[0].priority).toBe("medium");
    expect(state.shine).toEqual([]);
  });

  it("keeps valid fields and rejects invalid ones", () => {
    const state = sanitizeFiveSState({
      shine: [
        {
          title: "  Clean bench ",
          ownerRoleId: "r2",
          dueDate: "2026-12-20",
          priority: "high",
        },
        { title: "Bad fields", ownerRoleId: 9, dueDate: "2026-02-30", priority: "urgent" },
        { title: "   " },
        "not-a-task",
      ],
    });
    expect(state.shine).toHaveLength(2);
    expect(state.shine[0].title).toBe("Clean bench");
    expect(state.shine[0].ownerRoleId).toBe("r2");
    expect(state.shine[0].dueDate).toBe("2026-12-20");
    expect(state.shine[0].priority).toBe("high");
    expect(state.shine[1].ownerRoleId).toBeNull();
    expect(state.shine[1].dueDate).toBeNull();
    expect(state.shine[1].priority).toBe("medium");
  });
});

describe("createFiveSTask / updateFiveSTask", () => {
  it("creates a free-text task with owner, due date, and priority", () => {
    const task = createFiveSTask("  Label shelves ", {
      ownerRoleId: "r1",
      dueDate: "2027-01-15",
      priority: "low",
    });
    expect(task.title).toBe("Label shelves");
    expect(task.ownerRoleId).toBe("r1");
    expect(task.dueDate).toBe("2027-01-15");
    expect(task.priority).toBe("low");
    expect(task.completed).toBe(false);
  });

  it("updates fields, sanitizes them, and never blanks the title", () => {
    const task = createFiveSTask("Original");
    const updated = updateFiveSTask(task, {
      title: "   ",
      ownerRoleId: "r3",
      dueDate: "not-a-date",
      priority: "high",
    });
    expect(updated.title).toBe("Original");
    expect(updated.ownerRoleId).toBe("r3");
    expect(updated.dueDate).toBeNull();
    expect(updated.priority).toBe("high");
    expect(updated.id).toBe(task.id);
  });
});

describe("moveFiveSTask", () => {
  it("moves a task between sections preserving its fields", () => {
    const task = createFiveSTask("Sort tools", { priority: "high", ownerRoleId: "r1" });
    const state = { ...createEmptyFiveSState(), sort: [task] };
    const moved = moveFiveSTask(state, "sort", "sustain", task.id);
    expect(moved.sort).toEqual([]);
    expect(moved.sustain[0].title).toBe("Sort tools");
    expect(moved.sustain[0].priority).toBe("high");
    expect(moved.sustain[0].ownerRoleId).toBe("r1");
    expect(moveFiveSTask(state, "sort", "sort", task.id)).toBe(state);
    expect(moveFiveSTask(state, "sort", "shine", "missing")).toBe(state);
  });
});

describe("summarizeFiveS", () => {
  it("reports overall and per-section completion for Reports", () => {
    const done = { ...createFiveSTask("Done"), completed: true };
    const state = {
      ...createEmptyFiveSState(),
      sort: [done, createFiveSTask("Open")],
      sustain: [{ ...createFiveSTask("Also done"), completed: true }],
    };
    const summary = summarizeFiveS(state);
    expect(summary.total).toBe(3);
    expect(summary.completed).toBe(2);
    expect(summary.percentage).toBe(67);
    expect(summary.sections.find((section) => section.key === "sort")).toEqual({
      key: "sort",
      total: 2,
      completed: 1,
      percentage: 50,
    });
    expect(summary.sections.find((section) => section.key === "shine")?.percentage).toBe(0);
  });

  it("handles an empty board", () => {
    expect(summarizeFiveS(createEmptyFiveSState())).toMatchObject({
      total: 0,
      completed: 0,
      percentage: 0,
    });
  });
});
