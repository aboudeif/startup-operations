import { describe, expect, it } from "vitest";
import { STORAGE_SCHEMA } from "../../config/app-config";
import { createEmptyFiveSState } from "./5sService";
import {
  collectCalendarEntries,
  createCalendarEvent,
  dueReminders,
  entriesToIcs,
  expandRecurrence,
  rescheduleEntry,
} from "./calendar";
import { DEFAULT_STATE } from "./constants";
import { deleteActivity, deleteCalendarEvent } from "./deletions";
import { recordHistory } from "./history";
import { repairWorkspace, validateWorkspace } from "./integrity";
import { createInitiative, createMilestone } from "./roadmap";
import { sanitizeState } from "./storage";
import { createRoutine, createTask } from "./tasks";
import type { AppState } from "./types";

/** M19: Unified Operational Calendar (schema v13). */

const NOW = "2026-12-16T08:00:00.000Z";
const TODAY = "2026-12-16";

function seeded(): AppState {
  const state = structuredClone(DEFAULT_STATE);
  state.profile = { ...state.profile, name: "Acme", foundingDate: "2026-12-01" };
  state.activities = [
    {
      id: "a1",
      name: "Onboarding",
      typeId: "t1",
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
        expectedTime: 1,
        cost: 0,
        efficiency: 80,
        frequency: null,
        measurementPeriod: "per-run",
      },
      flow: [],
      roles: [{ roleId: "r1", responsibility: "accountable" }],
      subtasks: [],
      customerOutcomeIds: [],
      productPillarIds: [],
      productIds: [],
      sopIds: ["sop1"],
      flowSteps: [],
      nextExecutionDate: "2026-12-18",
      reviewDate: "2026-12-20",
    },
  ];
  state.tasks = [
    {
      ...createTask(new Date(NOW)),
      id: "task1",
      title: "Ship",
      startDate: "2026-12-15",
      dueDate: "2026-12-17",
      assignedRoleId: "r1",
      activityId: "a1",
    },
    {
      ...createTask(new Date(NOW)),
      id: "task2",
      title: "Weekly report",
      dueDate: "2026-12-14",
      recurrence: "weekly",
      recurrenceInterval: 1,
      recurrenceEndDate: "2027-01-31",
    },
  ];
  state.executions = [
    {
      id: "e1",
      activityId: "a1",
      activityNameSnapshot: "Onboarding",
      taskId: null,
      startedAt: "2026-12-15T09:00:00.000Z",
      endedAt: "2026-12-15T10:00:00.000Z",
      executorRoleId: "r1",
      executorName: "Sara",
      executorContactId: "c1",
      actualDurationMinutes: 60,
      actualCost: 0,
      outcome: "success",
      outcomeNotes: "",
      blockers: "",
      notes: "",
      handoffs: [
        { id: "h1", toRoleId: "r2", toPersonName: "", note: "", at: "2026-12-15T10:00:00.000Z" },
      ],
      createdAt: NOW,
    },
  ];
  state.improvements = [
    {
      id: "imp1",
      title: "Cut waiting",
      sourceKind: "manual",
      sourceActivityId: "a1",
      sourceActivityNameSnapshot: "Onboarding",
      sourceExecutionId: null,
      sourceExecutionLabelSnapshot: "",
      wasteKey: null,
      fiveSSection: null,
      problem: "",
      rootCause: "",
      objective: "",
      proposedAction: "",
      ownerRoleId: "r1",
      ownerName: "",
      priority: "medium",
      status: "in-progress",
      targetDate: "2026-12-19",
      completedAt: null,
      expectedImpact: "",
      actualImpact: "",
      metricsBefore: null,
      metricsAfter: null,
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];
  state.routines = [
    {
      ...createRoutine(new Date(NOW)),
      id: "routine1",
      title: "Standup",
      cadence: "daily",
      roleId: "r1",
      reminderTime: "09:00",
    },
  ];
  state.contacts = [
    {
      id: "c1",
      name: "Mona",
      kind: "person",
      type: "customer",
      customType: "",
      organization: "",
      organizationContactId: null,
      relatedCompanyIds: [],
      position: "",
      email: "",
      phone: "",
      website: "",
      address: "",
      notes: "",
      roleIds: [],
      activityIds: ["a1"],
      productIds: [],
      interactions: [
        {
          id: "int1",
          at: "2026-12-14T11:00:00.000Z",
          kind: "meeting",
          summary: "Kickoff",
          notes: "",
          taskId: null,
          activityId: "a1",
        },
      ],
      nextFollowUpDate: "2026-12-21",
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];
  state.sops = [
    {
      id: "sop1",
      title: "Onboard SOP",
      purpose: "",
      steps: "",
      reviewDate: "2026-12-22",
      ownerRoleId: "r1",
    },
  ];
  state.roadmapInitiatives = [
    {
      ...createInitiative(NOW),
      id: "i1",
      title: "Grow",
      plannedStart: "2026-12-01",
      plannedEnd: "2026-12-31",
    },
  ];
  state.roadmapMilestones = [
    {
      ...createMilestone("i1", NOW),
      id: "m1",
      title: "Launch",
      plannedStart: "2026-12-10",
      plannedEnd: "2026-12-23",
    },
  ];
  state.calendarEvents = [
    {
      ...createCalendarEvent(NOW, "2026-12-16"),
      id: "ev1",
      title: "Performance review",
      kind: "performance-review",
      activityIds: ["a1"],
      contactIds: ["c1"],
      roleIds: ["r1"],
      reminderMinutesBefore: 60,
    },
  ];
  return state;
}

function fiveS() {
  const board = createEmptyFiveSState();
  board.sort = [
    {
      id: "fs1",
      title: "Sort desk",
      completed: false,
      completedAt: null,
      createdAt: NOW,
      updatedAt: NOW,
      ownerRoleId: "r1",
      dueDate: "2026-12-15",
      priority: "medium",
    },
  ];
  return board;
}

describe("schema v13 migration", () => {
  it("is current and pre-v13 data migrates losslessly", () => {
    expect(STORAGE_SCHEMA.current).toBe(14);
    const migrated = sanitizeState({ types: [], activities: [] });
    expect(migrated.calendarEvents).toEqual([]);
    expect(migrated.settings.calendarTimeZone).toBe("");
    const badZone = sanitizeState({
      types: [],
      activities: [],
      settings: { calendarTimeZone: "Not/AZone" },
      calendarEvents: [{ id: "e", title: "X", kind: "bogus", startAt: "2026-12-16", allDay: true }],
    });
    expect(badZone.settings.calendarTimeZone).toBe("");
    expect(badZone.calendarEvents[0].kind).toBe("meeting");
  });
});

describe("collecting entries from every module (no copies)", () => {
  it("includes tasks, executions, handoffs, activities, improvements, 5S, routines, contacts, roadmap, SOPs, startup, events", () => {
    const entries = collectCalendarEntries(seeded(), fiveS(), "2026-12-01", "2026-12-31", TODAY);
    const kinds = new Set(entries.map((entry) => entry.sourceKind));
    for (const kind of [
      "task",
      "execution",
      "handoff",
      "activity-execution",
      "activity-review",
      "improvement",
      "five-s-task",
      "routine",
      "contact-interaction",
      "contact-follow-up",
      "roadmap-milestone",
      "roadmap-initiative",
      "sop-review",
      "startup-founding",
      "calendar-event",
    ]) {
      expect(kinds.has(kind as never), kind).toBe(true);
    }
    // No duplicate occurrence IDs.
    expect(new Set(entries.map((entry) => entry.id)).size).toBe(entries.length);
    // Editing the source task date is the only way the entry moves.
    const moved = seeded();
    moved.tasks = moved.tasks.map((task) =>
      task.id === "task1" ? { ...task, dueDate: "2026-12-25" } : task,
    );
    const movedEntries = collectCalendarEntries(moved, fiveS(), "2026-12-01", "2026-12-31", TODAY);
    expect(movedEntries.find((entry) => entry.sourceId === "task1")?.endDate).toBe("2026-12-25");
  });

  it("expands recurrence and filters by module/role/contact", () => {
    expect(
      expandRecurrence("2026-12-14", "weekly", 1, "2027-01-31", "2026-12-01", "2026-12-31"),
    ).toEqual(["2026-12-14", "2026-12-21", "2026-12-28"]);
    const entries = collectCalendarEntries(seeded(), fiveS(), "2026-12-01", "2026-12-31", TODAY, {
      module: "contacts",
      roleId: null,
      contactId: "c1",
    });
    expect(entries.every((entry) => entry.module === "contacts")).toBe(true);
    expect(entries.length).toBeGreaterThan(0);
    const byRole = collectCalendarEntries(seeded(), fiveS(), "2026-12-01", "2026-12-31", TODAY, {
      module: "all",
      roleId: "r2",
      contactId: null,
    });
    expect(byRole.map((entry) => entry.sourceKind)).toEqual(["handoff"]);
  });

  it("flags overdue and keeps multi-activity/contact event links", () => {
    const entries = collectCalendarEntries(seeded(), fiveS(), "2026-12-01", "2026-12-31", TODAY);
    expect(entries.find((entry) => entry.sourceId === "fs1")?.overdue).toBe(true);
    const event = entries.find((entry) => entry.sourceId === "ev1");
    expect(event?.activityIds).toEqual(["a1"]);
    expect(event?.contactIds).toEqual(["c1"]);
  });

  it("multi-startup isolation: entries come only from the given workspace", () => {
    const other = structuredClone(DEFAULT_STATE);
    const entries = collectCalendarEntries(
      other,
      createEmptyFiveSState(),
      "2026-12-01",
      "2026-12-31",
      TODAY,
    );
    expect(entries).toEqual([]);
  });
});

describe("reschedule edits the source record", () => {
  it("dragging a task shifts start+due in Tasks; 5S drag edits the 5S board", () => {
    const state = seeded();
    const entries = collectCalendarEntries(state, fiveS(), "2026-12-01", "2026-12-31", TODAY);
    const taskEntry = entries.find((entry) => entry.sourceId === "task1")!;
    const result = rescheduleEntry(state, fiveS(), taskEntry, "2026-12-20", NOW);
    const task = result.planner.tasks.find((item) => item.id === "task1")!;
    expect(task.startDate).toBe("2026-12-20");
    expect(task.dueDate).toBe("2026-12-22");

    const fiveSEntry = entries.find((entry) => entry.sourceId === "fs1")!;
    const fiveSResult = rescheduleEntry(state, fiveS(), fiveSEntry, "2026-12-24", NOW);
    expect(fiveSResult.fiveS.sort[0].dueDate).toBe("2026-12-24");
    expect(fiveSResult.planner).toBe(state);
  });

  it("milestone, SOP, contact, activity and event reschedules hit their sources; history does not move", () => {
    const state = seeded();
    const entries = collectCalendarEntries(state, fiveS(), "2026-12-01", "2026-12-31", TODAY);
    const by = (kind: string) => entries.find((entry) => entry.sourceKind === kind)!;
    expect(
      rescheduleEntry(state, fiveS(), by("roadmap-milestone"), "2026-12-12", NOW).planner
        .roadmapMilestones[0].plannedEnd,
    ).toBe("2026-12-25");
    expect(
      rescheduleEntry(state, fiveS(), by("sop-review"), "2026-12-26", NOW).planner.sops[0]
        .reviewDate,
    ).toBe("2026-12-26");
    expect(
      rescheduleEntry(state, fiveS(), by("contact-follow-up"), "2026-12-27", NOW).planner
        .contacts[0].nextFollowUpDate,
    ).toBe("2026-12-27");
    expect(
      rescheduleEntry(state, fiveS(), by("activity-review"), "2026-12-28", NOW).planner
        .activities[0].reviewDate,
    ).toBe("2026-12-28");
    expect(
      rescheduleEntry(state, fiveS(), by("calendar-event"), "2026-12-29", NOW).planner
        .calendarEvents[0].startAt,
    ).toBe("2026-12-29");
    expect(rescheduleEntry(state, fiveS(), by("execution"), "2026-12-29", NOW).changed).toBe(false);
  });
});

describe("reminders, ICS, integrity, history", () => {
  it("local reminders fire for events and routines", () => {
    const reminders = dueReminders(seeded(), fiveS(), new Date("2026-12-16T12:00:00"), TODAY);
    expect(reminders.some((reminder) => reminder.entry.sourceId === "ev1")).toBe(true);
    expect(reminders.some((reminder) => reminder.entry.sourceId === "routine1")).toBe(true);
  });

  it("exports importable ICS without any external dependency", () => {
    const entries = collectCalendarEntries(seeded(), fiveS(), "2026-12-16", "2026-12-16", TODAY);
    const ics = entriesToIcs(entries, NOW);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("Performance review");
    expect(ics).toContain("BEGIN:VALARM");
  });

  it("repairs dangling event links; deletions unlink; changes audited", () => {
    const state = seeded();
    const broken: AppState = {
      ...state,
      calendarEvents: state.calendarEvents.map((event) => ({
        ...event,
        activityIds: ["a1", "gone"],
        contactIds: ["gone"],
      })),
    };
    expect(validateWorkspace(broken).length).toBeGreaterThan(0);
    const repaired = repairWorkspace(broken).planner;
    expect(repaired.calendarEvents[0].activityIds).toEqual(["a1"]);
    expect(repaired.calendarEvents[0].contactIds).toEqual([]);
    expect(validateWorkspace(repaired)).toEqual([]);

    const workspace = { planner: state, fiveS: fiveS() };
    expect(deleteActivity(workspace, "a1").workspace.planner.calendarEvents[0].activityIds).toEqual(
      [],
    );
    expect(deleteCalendarEvent(workspace, "ev1").workspace.planner.calendarEvents).toEqual([]);

    const recorded = recordHistory(
      state,
      { ...state, calendarEvents: state.calendarEvents.map((e) => ({ ...e, title: "Review Q4" })) },
      NOW,
    );
    expect(recorded.auditEvents.some((event) => event.kind === "calendar-event-changed")).toBe(
      true,
    );
  });
});
