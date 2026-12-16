import {
  CALENDAR_ICS,
  CALENDAR_LIMITS,
  CALENDAR_UI,
  DEFAULT_CALENDAR_EVENT_KIND,
  type CalendarModule,
} from "../../config/app-config";
import { FIVE_S_SECTION_KEYS, type FiveSState } from "./five-s-types";
import { uid } from "./helpers";
import { addDays, daysBetween } from "./tasks";
import type { AppState, CalendarEvent, TaskRecurrence } from "./types";

/**
 * Unified Operational Calendar domain (M19, docs/CALENDAR_MODEL.md).
 * Pure, React-free.
 *
 * Single source of truth: entries are DERIVED from dated source
 * records (tasks, executions/handoffs, activities, improvements, 5S
 * tasks, routines, contacts, roadmap, SOPs, startup profile) plus
 * standalone CalendarEvents. Nothing derived is stored, so an entry
 * can never duplicate or drift from its source; rescheduling an
 * entry edits the source record (`rescheduleEntry`).
 */

export type CalendarSourceKind =
  | "task"
  | "execution"
  | "handoff"
  | "activity-execution"
  | "activity-review"
  | "improvement"
  | "five-s-task"
  | "routine"
  | "contact-interaction"
  | "contact-follow-up"
  | "roadmap-milestone"
  | "roadmap-initiative"
  | "sop-review"
  | "startup-founding"
  | "calendar-event";

export interface CalendarEntry {
  /** Unique per occurrence: sourceKind:sourceId:occurrenceDate. */
  id: string;
  sourceKind: CalendarSourceKind;
  sourceId: string;
  module: CalendarModule;
  title: string;
  /** Local ISO dates the entry spans (inclusive). */
  startDate: string;
  endDate: string;
  /** ISO timestamps for timed entries; "" for all-day/date entries. */
  startAt: string;
  endAt: string;
  allDay: boolean;
  timeZone: string;
  completed: boolean;
  overdue: boolean;
  reschedulable: boolean;
  activityIds: string[];
  roleIds: string[];
  contactIds: string[];
  reminderMinutesBefore: number | null;
}

export interface CalendarFilters {
  module: CalendarModule | "all";
  roleId: string | null;
  contactId: string | null;
}

export const NO_CALENDAR_FILTERS: CalendarFilters = {
  module: "all",
  roleId: null,
  contactId: null,
};

export function createCalendarEvent(now: string, date: string): CalendarEvent {
  return {
    id: uid(),
    title: "",
    description: "",
    kind: DEFAULT_CALENDAR_EVENT_KIND,
    startAt: date,
    endAt: date,
    allDay: true,
    timeZone: "",
    location: "",
    activityIds: [],
    roleIds: [],
    contactIds: [],
    productIds: [],
    roadmapMilestoneId: null,
    recurrence: "none",
    recurrenceInterval: CALENDAR_LIMITS.recurrenceInterval.default,
    recurrenceEndDate: "",
    reminderMinutesBefore: CALENDAR_LIMITS.reminderMinutesBefore.default,
    createdAt: now,
    updatedAt: now,
  };
}

/** Expand a recurrence anchored at a date into occurrence dates in range. */
export function expandRecurrence(
  anchorDate: string,
  recurrence: TaskRecurrence,
  interval: number,
  recurrenceEndDate: string,
  rangeStart: string,
  rangeEnd: string,
): string[] {
  if (!anchorDate) return [];
  if (recurrence === "none") {
    return anchorDate >= rangeStart && anchorDate <= rangeEnd ? [anchorDate] : [];
  }
  const stepDays = recurrence === "daily" ? interval : recurrence === "weekly" ? interval * 7 : 0;
  const occurrences: string[] = [];
  let current = anchorDate;
  // Fast-forward whole steps when the anchor is before the range.
  if (stepDays > 0 && current < rangeStart) {
    const gap = daysBetween(current, rangeStart) ?? 0;
    const steps = Math.floor(gap / stepDays);
    if (steps > 0) current = addDays(current, steps * stepDays);
  }
  while (occurrences.length < CALENDAR_UI.maxOccurrencesPerSource) {
    if (recurrenceEndDate && current > recurrenceEndDate) break;
    if (current > rangeEnd) break;
    if (current >= rangeStart) occurrences.push(current);
    if (recurrence === "monthly") {
      const date = new Date(`${current}T00:00:00Z`);
      date.setUTCMonth(date.getUTCMonth() + interval);
      current = date.toISOString().slice(0, 10);
    } else {
      current = addDays(current, stepDays);
    }
  }
  return occurrences;
}

function dateOf(timestamp: string): string {
  if (!timestamp) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(timestamp)) return timestamp;
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

interface EntrySeed extends Omit<CalendarEntry, "id" | "overdue"> {
  occurrenceDate: string;
}

function finalize(seed: EntrySeed, today: string): CalendarEntry {
  const { occurrenceDate, ...rest } = seed;
  return {
    ...rest,
    id: `${seed.sourceKind}:${seed.sourceId}:${occurrenceDate}`,
    overdue: !seed.completed && seed.endDate !== "" && seed.endDate < today,
  };
}

const inRange = (date: string, start: string, end: string) =>
  date !== "" && date >= start && date <= end;
const overlaps = (from: string, to: string, start: string, end: string) =>
  from !== "" && from <= end && (to || from) >= start;

/**
 * Collect every dated entry in [rangeStart, rangeEnd] from all
 * modules of ONE startup workspace (isolation: another startup's
 * records are simply not in this state). Deduplicated by occurrence
 * ID; sorted by start date then title.
 */
export function collectCalendarEntries(
  state: AppState,
  fiveS: FiveSState,
  rangeStart: string,
  rangeEnd: string,
  today: string,
  filters: CalendarFilters = NO_CALENDAR_FILTERS,
): CalendarEntry[] {
  const entries: CalendarEntry[] = [];
  const push = (seed: EntrySeed) => entries.push(finalize(seed, today));
  const base = {
    startAt: "",
    endAt: "",
    allDay: true,
    timeZone: "",
    completed: false,
    activityIds: [] as string[],
    roleIds: [] as string[],
    contactIds: [] as string[],
    reminderMinutesBefore: null as number | null,
  };

  for (const task of state.tasks) {
    const anchor = task.dueDate || task.startDate;
    if (!anchor) continue;
    const span =
      task.startDate && task.dueDate ? (daysBetween(task.startDate, task.dueDate) ?? 0) : 0;
    for (const occurrence of expandRecurrence(
      anchor,
      task.recurrence,
      task.recurrenceInterval,
      task.recurrenceEndDate,
      addDays(rangeStart, -Math.max(span, 0)),
      rangeEnd,
    )) {
      const startDate = addDays(occurrence, -span);
      if (!overlaps(startDate, occurrence, rangeStart, rangeEnd)) continue;
      push({
        ...base,
        sourceKind: "task",
        sourceId: task.id,
        module: "tasks",
        title: task.title,
        startDate,
        endDate: occurrence,
        completed: task.status === "done" || task.status === "cancelled",
        reschedulable: true,
        activityIds: task.activityId ? [task.activityId] : [],
        roleIds: task.assignedRoleId ? [task.assignedRoleId] : [],
        contactIds: task.contactId ? [task.contactId] : [],
        occurrenceDate: occurrence,
      });
    }
  }

  for (const record of state.executions) {
    const date = dateOf(record.startedAt || record.createdAt);
    if (inRange(date, rangeStart, rangeEnd)) {
      push({
        ...base,
        sourceKind: "execution",
        sourceId: record.id,
        module: "activities",
        title: record.activityNameSnapshot,
        startDate: date,
        endDate: dateOf(record.endedAt) || date,
        startAt: record.startedAt,
        endAt: record.endedAt,
        allDay: false,
        completed: Boolean(record.endedAt),
        reschedulable: false,
        activityIds: record.activityId ? [record.activityId] : [],
        roleIds: record.executorRoleId ? [record.executorRoleId] : [],
        contactIds: record.executorContactId ? [record.executorContactId] : [],
        occurrenceDate: date,
      });
    }
    for (const handoff of record.handoffs) {
      const handoffDate = dateOf(handoff.at);
      if (!inRange(handoffDate, rangeStart, rangeEnd)) continue;
      push({
        ...base,
        sourceKind: "handoff",
        sourceId: handoff.id,
        module: "roles",
        title: record.activityNameSnapshot,
        startDate: handoffDate,
        endDate: handoffDate,
        startAt: handoff.at,
        allDay: false,
        completed: true,
        reschedulable: false,
        activityIds: record.activityId ? [record.activityId] : [],
        roleIds: handoff.toRoleId ? [handoff.toRoleId] : [],
        occurrenceDate: handoffDate,
      });
    }
  }

  for (const activity of state.activities) {
    const roleIds = activity.roles.map((assignment) => assignment.roleId);
    if (inRange(activity.nextExecutionDate, rangeStart, rangeEnd)) {
      push({
        ...base,
        sourceKind: "activity-execution",
        sourceId: activity.id,
        module: "activities",
        title: activity.name,
        startDate: activity.nextExecutionDate,
        endDate: activity.nextExecutionDate,
        reschedulable: true,
        activityIds: [activity.id],
        roleIds,
        occurrenceDate: activity.nextExecutionDate,
      });
    }
    if (inRange(activity.reviewDate, rangeStart, rangeEnd)) {
      push({
        ...base,
        sourceKind: "activity-review",
        sourceId: activity.id,
        module: "activities",
        title: activity.name,
        startDate: activity.reviewDate,
        endDate: activity.reviewDate,
        reschedulable: true,
        activityIds: [activity.id],
        roleIds,
        occurrenceDate: activity.reviewDate,
      });
    }
  }

  for (const action of state.improvements) {
    if (!inRange(action.targetDate, rangeStart, rangeEnd)) continue;
    push({
      ...base,
      sourceKind: "improvement",
      sourceId: action.id,
      module: "improvements",
      title: action.title,
      startDate: action.targetDate,
      endDate: action.targetDate,
      completed: action.status === "done" || action.status === "cancelled",
      reschedulable: true,
      activityIds: action.sourceActivityId ? [action.sourceActivityId] : [],
      roleIds: action.ownerRoleId ? [action.ownerRoleId] : [],
      occurrenceDate: action.targetDate,
    });
  }

  for (const section of FIVE_S_SECTION_KEYS) {
    for (const task of fiveS[section]) {
      if (!task.dueDate || !inRange(task.dueDate, rangeStart, rangeEnd)) continue;
      push({
        ...base,
        sourceKind: "five-s-task",
        sourceId: task.id,
        module: "five-s",
        title: task.title,
        startDate: task.dueDate,
        endDate: task.dueDate,
        completed: task.completed,
        reschedulable: true,
        activityIds: task.sourceActivityId ? [task.sourceActivityId] : [],
        roleIds: task.ownerRoleId ? [task.ownerRoleId] : [],
        occurrenceDate: task.dueDate,
      });
    }
  }

  for (const routine of state.routines) {
    if (!routine.enabled) continue;
    let date = rangeStart;
    let guard = 0;
    while (date <= rangeEnd && guard < CALENDAR_UI.maxOccurrencesPerSource) {
      guard += 1;
      const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
      if (routine.cadence === "daily" || weekday === routine.weekday) {
        push({
          ...base,
          sourceKind: "routine",
          sourceId: routine.id,
          module: "roles",
          title: routine.title,
          startDate: date,
          endDate: date,
          completed: routine.lastCompletedDate === date,
          reschedulable: routine.cadence === "weekly",
          activityIds: routine.activityId ? [routine.activityId] : [],
          roleIds: routine.roleId ? [routine.roleId] : [],
          occurrenceDate: date,
        });
      }
      date = addDays(date, 1);
    }
  }

  for (const contact of state.contacts) {
    if (inRange(contact.nextFollowUpDate, rangeStart, rangeEnd)) {
      push({
        ...base,
        sourceKind: "contact-follow-up",
        sourceId: contact.id,
        module: "contacts",
        title: contact.name,
        startDate: contact.nextFollowUpDate,
        endDate: contact.nextFollowUpDate,
        reschedulable: true,
        activityIds: contact.activityIds,
        roleIds: contact.roleIds,
        contactIds: [contact.id],
        occurrenceDate: contact.nextFollowUpDate,
      });
    }
    for (const interaction of contact.interactions) {
      const date = dateOf(interaction.at);
      if (!inRange(date, rangeStart, rangeEnd)) continue;
      push({
        ...base,
        sourceKind: "contact-interaction",
        sourceId: interaction.id,
        module: "contacts",
        title: interaction.summary || contact.name,
        startDate: date,
        endDate: date,
        startAt: interaction.at,
        allDay: false,
        completed: true,
        reschedulable: false,
        activityIds: interaction.activityId ? [interaction.activityId] : contact.activityIds,
        roleIds: contact.roleIds,
        contactIds: [contact.id],
        occurrenceDate: date,
      });
    }
  }

  for (const milestone of state.roadmapMilestones) {
    const date = milestone.plannedEnd || milestone.plannedStart;
    if (!overlaps(milestone.plannedStart || date, date, rangeStart, rangeEnd)) continue;
    push({
      ...base,
      sourceKind: "roadmap-milestone",
      sourceId: milestone.id,
      module: "roadmap",
      title: milestone.title,
      startDate: milestone.plannedStart || date,
      endDate: date,
      completed: Boolean(milestone.actualEnd) || milestone.cancelled,
      reschedulable: true,
      activityIds: milestone.activityIds,
      occurrenceDate: date,
    });
  }
  for (const initiative of state.roadmapInitiatives) {
    const date = initiative.plannedEnd || initiative.plannedStart;
    if (!overlaps(initiative.plannedStart || date, date, rangeStart, rangeEnd)) continue;
    push({
      ...base,
      sourceKind: "roadmap-initiative",
      sourceId: initiative.id,
      module: "roadmap",
      title: initiative.title,
      startDate: initiative.plannedStart || date,
      endDate: date,
      completed: Boolean(initiative.actualEnd) || initiative.cancelled,
      reschedulable: true,
      activityIds: initiative.activityIds,
      occurrenceDate: date,
    });
  }

  for (const sop of state.sops) {
    if (!inRange(sop.reviewDate, rangeStart, rangeEnd)) continue;
    push({
      ...base,
      sourceKind: "sop-review",
      sourceId: sop.id,
      module: "sops",
      title: sop.title,
      startDate: sop.reviewDate,
      endDate: sop.reviewDate,
      reschedulable: true,
      activityIds: state.activities
        .filter((activity) => activity.sopIds.includes(sop.id))
        .map((activity) => activity.id),
      roleIds: sop.ownerRoleId ? [sop.ownerRoleId] : [],
      occurrenceDate: sop.reviewDate,
    });
  }

  if (inRange(state.profile.foundingDate, rangeStart, rangeEnd)) {
    push({
      ...base,
      sourceKind: "startup-founding",
      sourceId: "startup",
      module: "startup",
      title: state.profile.name,
      startDate: state.profile.foundingDate,
      endDate: state.profile.foundingDate,
      completed: true,
      reschedulable: false,
      occurrenceDate: state.profile.foundingDate,
    });
  }

  for (const event of state.calendarEvents) {
    const anchor = dateOf(event.startAt);
    if (!anchor) continue;
    const span = Math.max(daysBetween(anchor, dateOf(event.endAt) || anchor) ?? 0, 0);
    for (const occurrence of expandRecurrence(
      anchor,
      event.recurrence,
      event.recurrenceInterval,
      event.recurrenceEndDate,
      addDays(rangeStart, -span),
      rangeEnd,
    )) {
      const endDate = addDays(occurrence, span);
      if (!overlaps(occurrence, endDate, rangeStart, rangeEnd)) continue;
      const shiftMs =
        new Date(`${occurrence}T00:00:00Z`).getTime() - new Date(`${anchor}T00:00:00Z`).getTime();
      push({
        ...base,
        sourceKind: "calendar-event",
        sourceId: event.id,
        module: "events",
        title: event.title,
        startDate: occurrence,
        endDate,
        startAt: event.allDay
          ? ""
          : new Date(new Date(event.startAt).getTime() + shiftMs).toISOString(),
        endAt:
          event.allDay || !event.endAt
            ? ""
            : new Date(new Date(event.endAt).getTime() + shiftMs).toISOString(),
        allDay: event.allDay,
        timeZone: event.timeZone,
        reschedulable: true,
        activityIds: event.activityIds,
        roleIds: event.roleIds,
        contactIds: event.contactIds,
        reminderMinutesBefore: event.reminderMinutesBefore,
        occurrenceDate: occurrence,
      });
    }
  }

  const seen = new Set<string>();
  return entries
    .filter((entry) => {
      if (seen.has(entry.id)) return false;
      seen.add(entry.id);
      if (filters.module !== "all" && entry.module !== filters.module) return false;
      if (filters.roleId && !entry.roleIds.includes(filters.roleId)) return false;
      if (filters.contactId && !entry.contactIds.includes(filters.contactId)) return false;
      return true;
    })
    .sort((a, b) =>
      a.startDate === b.startDate
        ? a.title.localeCompare(b.title)
        : a.startDate < b.startDate
          ? -1
          : 1,
    );
}

export interface RescheduleResult {
  planner: AppState;
  fiveS: FiveSState;
  changed: boolean;
}

/**
 * Drag-drop / date-edit: move an entry to a new start date by editing
 * its SOURCE record (task dates shift together preserving span,
 * milestone planned dates shift, standalone event times shift
 * preserving time of day, weekly routine changes weekday, 5S due
 * date moves in the 5S document). Historical entries (executions,
 * interactions, founding) are not reschedulable. Recurring sources
 * shift their base anchor — every occurrence moves with it.
 */
export function rescheduleEntry(
  state: AppState,
  fiveS: FiveSState,
  entry: CalendarEntry,
  newStartDate: string,
  now: string,
): RescheduleResult {
  const unchanged = { planner: state, fiveS, changed: false };
  if (!entry.reschedulable || !newStartDate || newStartDate === entry.startDate) return unchanged;
  const delta = daysBetween(entry.startDate, newStartDate) ?? 0;
  const shift = (date: string) => (date ? addDays(date, delta) : date);
  const planner = { ...state };
  switch (entry.sourceKind) {
    case "task":
      planner.tasks = state.tasks.map((task) =>
        task.id === entry.sourceId
          ? {
              ...task,
              startDate: shift(task.startDate),
              dueDate: shift(task.dueDate),
              recurrenceEndDate: shift(task.recurrenceEndDate),
              updatedAt: now,
            }
          : task,
      );
      break;
    case "improvement":
      planner.improvements = state.improvements.map((action) =>
        action.id === entry.sourceId
          ? { ...action, targetDate: newStartDate, updatedAt: now }
          : action,
      );
      break;
    case "activity-execution":
      planner.activities = state.activities.map((activity) =>
        activity.id === entry.sourceId
          ? { ...activity, nextExecutionDate: newStartDate }
          : activity,
      );
      break;
    case "activity-review":
      planner.activities = state.activities.map((activity) =>
        activity.id === entry.sourceId ? { ...activity, reviewDate: newStartDate } : activity,
      );
      break;
    case "contact-follow-up":
      planner.contacts = state.contacts.map((contact) =>
        contact.id === entry.sourceId
          ? { ...contact, nextFollowUpDate: newStartDate, updatedAt: now }
          : contact,
      );
      break;
    case "sop-review":
      planner.sops = state.sops.map((sop) =>
        sop.id === entry.sourceId ? { ...sop, reviewDate: newStartDate } : sop,
      );
      break;
    case "roadmap-milestone":
      planner.roadmapMilestones = state.roadmapMilestones.map((milestone) =>
        milestone.id === entry.sourceId
          ? {
              ...milestone,
              plannedStart: shift(milestone.plannedStart),
              plannedEnd: shift(milestone.plannedEnd),
              updatedAt: now,
            }
          : milestone,
      );
      break;
    case "roadmap-initiative":
      planner.roadmapInitiatives = state.roadmapInitiatives.map((initiative) =>
        initiative.id === entry.sourceId
          ? {
              ...initiative,
              plannedStart: shift(initiative.plannedStart),
              plannedEnd: shift(initiative.plannedEnd),
              updatedAt: now,
            }
          : initiative,
      );
      break;
    case "routine": {
      const weekday = new Date(`${newStartDate}T00:00:00Z`).getUTCDay();
      planner.routines = state.routines.map((routine) =>
        routine.id === entry.sourceId && routine.cadence === "weekly"
          ? { ...routine, weekday, updatedAt: now }
          : routine,
      );
      break;
    }
    case "calendar-event":
      planner.calendarEvents = state.calendarEvents.map((event) => {
        if (event.id !== entry.sourceId) return event;
        if (event.allDay) {
          return {
            ...event,
            startAt: shift(event.startAt),
            endAt: shift(event.endAt),
            recurrenceEndDate: shift(event.recurrenceEndDate),
            updatedAt: now,
          };
        }
        const shiftMs = delta * 24 * 60 * 60 * 1000;
        return {
          ...event,
          startAt: new Date(new Date(event.startAt).getTime() + shiftMs).toISOString(),
          endAt: event.endAt
            ? new Date(new Date(event.endAt).getTime() + shiftMs).toISOString()
            : event.endAt,
          recurrenceEndDate: shift(event.recurrenceEndDate),
          updatedAt: now,
        };
      });
      break;
    case "five-s-task": {
      const nextFiveS = { ...fiveS };
      for (const section of FIVE_S_SECTION_KEYS) {
        nextFiveS[section] = fiveS[section].map((task) =>
          task.id === entry.sourceId ? { ...task, dueDate: newStartDate, updatedAt: now } : task,
        );
      }
      return { planner: state, fiveS: nextFiveS, changed: true };
    }
    default:
      return unchanged;
  }
  return { planner, fiveS, changed: true };
}

export interface CalendarReminder {
  entry: CalendarEntry;
  /** ISO timestamp the reminder fires. */
  remindAt: string;
}

/**
 * Local reminders due now or within the next day: standalone events
 * use their reminderMinutesBefore; routines use their reminderTime
 * on due days; tasks/improvements/5S remind on their due date.
 * Purely local — the UI surfaces them and may use the Notification
 * API with permission; nothing leaves the device.
 */
export function dueReminders(
  state: AppState,
  fiveS: FiveSState,
  now: Date,
  today: string,
): CalendarReminder[] {
  const entries = collectCalendarEntries(
    state,
    fiveS,
    addDays(today, -1),
    addDays(today, 1),
    today,
  );
  const reminders: CalendarReminder[] = [];
  for (const entry of entries) {
    if (entry.completed) continue;
    let remindAt: Date | null = null;
    if (entry.sourceKind === "calendar-event" && entry.reminderMinutesBefore !== null) {
      const start = entry.startAt
        ? new Date(entry.startAt)
        : new Date(`${entry.startDate}T09:00:00`);
      remindAt = new Date(start.getTime() - entry.reminderMinutesBefore * 60 * 1000);
    } else if (entry.sourceKind === "routine" && entry.startDate === today) {
      const routine = state.routines.find((item) => item.id === entry.sourceId);
      if (routine?.reminderTime) remindAt = new Date(`${today}T${routine.reminderTime}:00`);
    } else if (
      (entry.sourceKind === "task" ||
        entry.sourceKind === "improvement" ||
        entry.sourceKind === "five-s-task") &&
      entry.endDate === today
    ) {
      remindAt = new Date(`${today}T09:00:00`);
    }
    if (remindAt && remindAt.getTime() <= now.getTime() + 24 * 60 * 60 * 1000) {
      reminders.push({ entry, remindAt: remindAt.toISOString() });
    }
  }
  return reminders.sort((a, b) => (a.remindAt < b.remindAt ? -1 : 1));
}

/** Format a timestamp in an IANA zone ("" = device local). */
export function formatInTimeZone(iso: string, timeZone: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: timeZone || undefined,
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

function icsEscape(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

function icsDate(date: string): string {
  return date.replace(/-/g, "");
}

function icsTimestamp(iso: string): string {
  return new Date(iso)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

/**
 * External-calendar readiness: serialize entries as iCalendar
 * (RFC 5545 subset) that Google/Outlook/Apple Calendar can import.
 * Design-only integration — no account, no network dependency; the
 * mapping is documented in docs/CALENDAR_MODEL.md.
 */
export function entriesToIcs(entries: CalendarEntry[], now: string): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${CALENDAR_ICS.prodId}`,
    "CALSCALE:GREGORIAN",
  ];
  for (const entry of entries) {
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${entry.id}@${CALENDAR_ICS.uidDomain}`);
    lines.push(`DTSTAMP:${icsTimestamp(now)}`);
    if (entry.allDay || !entry.startAt) {
      lines.push(`DTSTART;VALUE=DATE:${icsDate(entry.startDate)}`);
      lines.push(`DTEND;VALUE=DATE:${icsDate(addDays(entry.endDate, 1))}`);
    } else {
      lines.push(`DTSTART:${icsTimestamp(entry.startAt)}`);
      lines.push(`DTEND:${icsTimestamp(entry.endAt || entry.startAt)}`);
    }
    lines.push(`SUMMARY:${icsEscape(entry.title)}`);
    lines.push(`DESCRIPTION:${icsEscape(`${entry.module} / ${entry.sourceKind}`)}`);
    if (entry.reminderMinutesBefore !== null) {
      lines.push(
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        `TRIGGER:-PT${entry.reminderMinutesBefore}M`,
        "END:VALARM",
      );
    }
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
