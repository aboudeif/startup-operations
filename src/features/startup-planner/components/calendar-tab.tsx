import { useMemo, useState } from "react";
import { Bell, CalendarDays, Download, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  CALENDAR_EVENT_KINDS,
  CALENDAR_FALLBACK_TIME_ZONES,
  CALENDAR_MODULES,
  CALENDAR_UI,
  CALENDAR_VIEWS,
  DEFAULT_CALENDAR_VIEW,
  TASK_RECURRENCES,
  type CalendarModule,
  type CalendarView,
} from "../../../config/app-config";
import { STRINGS } from "../../../config/i18n-en";
import {
  collectCalendarEntries,
  createCalendarEvent,
  dueReminders,
  entriesToIcs,
  formatInTimeZone,
  rescheduleEntry,
  type CalendarEntry,
} from "../calendar";
import type { FiveSState } from "../five-s-types";
import { downloadTextFile } from "../helpers";
import { addDays, createTask, todayIso } from "../tasks";
import type { AppState, CalendarEvent } from "../types";
import { ConfirmDialog } from "./confirm-dialog";
import { EmptyState } from "./shared";

const T = STRINGS.calendar;
const selectClass =
  "min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";

function monthRange(anchor: string): { start: string; end: string } {
  const date = new Date(`${anchor}T00:00:00Z`);
  const first = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
  const startOffset = first.getUTCDay();
  const start = addDays(first.toISOString().slice(0, 10), -startOffset);
  return { start, end: addDays(start, 41) };
}

function rangeFor(view: CalendarView, anchor: string): { start: string; end: string } {
  if (view === "monthly") return monthRange(anchor);
  if (view === "weekly") {
    const weekday = new Date(`${anchor}T00:00:00Z`).getUTCDay();
    const start = addDays(anchor, -weekday);
    return { start, end: addDays(start, 6) };
  }
  if (view === "daily") return { start: anchor, end: anchor };
  if (view === "agenda") return { start: anchor, end: addDays(anchor, CALENDAR_UI.agendaDays - 1) };
  return { start: addDays(anchor, -30), end: addDays(anchor, 90) };
}

function shiftAnchor(view: CalendarView, anchor: string, direction: 1 | -1): string {
  if (view === "monthly") {
    const date = new Date(`${anchor}T00:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() + direction);
    return date.toISOString().slice(0, 10);
  }
  if (view === "weekly") return addDays(anchor, direction * 7);
  if (view === "daily") return addDays(anchor, direction);
  return addDays(anchor, direction * CALENDAR_UI.agendaDays);
}

export function CalendarTab({
  state,
  fiveSState,
  startupName,
  update,
  commitWorkspace,
  onDeleteEvent,
  onOpenSource,
}: {
  state: AppState;
  fiveSState: FiveSState;
  startupName: string;
  update: (patch: Partial<AppState>, message?: string) => boolean;
  commitWorkspace: (
    workspace: { planner: AppState; fiveS: FiveSState },
    message?: string,
  ) => boolean;
  onDeleteEvent: (id: string) => void;
  onOpenSource: (entry: CalendarEntry) => void;
}) {
  const today = todayIso();
  const [view, setView] = useState<CalendarView>(DEFAULT_CALENDAR_VIEW);
  const [anchor, setAnchor] = useState(today);
  const [moduleFilter, setModuleFilter] = useState<CalendarModule | "all">("all");
  const [roleFilter, setRoleFilter] = useState<string | null>(null);
  const [contactFilter, setContactFilter] = useState<string | null>(null);
  const [selected, setSelected] = useState<CalendarEntry | null>(null);
  const [eventDraft, setEventDraft] = useState<CalendarEvent | null>(null);
  const [taskDraft, setTaskDraft] = useState<{ title: string; dueDate: string } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const [dragEntryId, setDragEntryId] = useState<string | null>(null);

  const range = rangeFor(view, anchor);
  const entries = useMemo(
    () =>
      collectCalendarEntries(state, fiveSState, range.start, range.end, today, {
        module: moduleFilter,
        roleId: roleFilter,
        contactId: contactFilter,
      }),
    [state, fiveSState, range.start, range.end, today, moduleFilter, roleFilter, contactFilter],
  );
  const wideEntries = useMemo(
    () =>
      collectCalendarEntries(
        state,
        fiveSState,
        addDays(today, -365),
        addDays(today, CALENDAR_UI.upcomingDays),
        today,
      ),
    [state, fiveSState, today],
  );
  const overdue = wideEntries.filter((entry) => entry.overdue);
  const upcoming = wideEntries.filter(
    (entry) =>
      !entry.completed &&
      entry.endDate >= today &&
      entry.startDate <= addDays(today, CALENDAR_UI.upcomingDays),
  );
  const reminders = dueReminders(state, fiveSState, new Date(), today);
  const timeZone = state.settings.calendarTimeZone;
  const timeZones = useMemo(() => {
    try {
      const supported = Intl.supportedValuesOf("timeZone");
      return supported.length > 0 ? supported : [...CALENDAR_FALLBACK_TIME_ZONES];
    } catch {
      return [...CALENDAR_FALLBACK_TIME_ZONES];
    }
  }, []);

  const now = () => new Date().toISOString();
  const moveEntry = (entry: CalendarEntry, newDate: string) => {
    const result = rescheduleEntry(state, fiveSState, entry, newDate, now());
    if (result.changed) {
      commitWorkspace({ planner: result.planner, fiveS: result.fiveS }, T.saved);
      setSelected(null);
    }
  };
  const saveEvent = () => {
    if (!eventDraft) return;
    const item = {
      ...eventDraft,
      title: eventDraft.title.trim() || T.fields.title,
      timeZone: eventDraft.timeZone || timeZone,
      updatedAt: now(),
    };
    const exists = state.calendarEvents.some((entry) => entry.id === item.id);
    update(
      {
        calendarEvents: exists
          ? state.calendarEvents.map((entry) => (entry.id === item.id ? item : entry))
          : [...state.calendarEvents, item],
      },
      T.saved,
    );
    setEventDraft(null);
  };
  const saveTask = () => {
    if (!taskDraft?.title.trim()) return;
    const task = {
      ...createTask(),
      title: taskDraft.title.trim(),
      dueDate: taskDraft.dueDate,
      startDate: taskDraft.dueDate,
    };
    update({ tasks: [...state.tasks, task] }, T.saved);
    setTaskDraft(null);
  };

  const entryButton = (entry: CalendarEntry) => (
    <button
      key={entry.id}
      type="button"
      draggable={entry.reschedulable}
      onDragStart={() => setDragEntryId(entry.id)}
      onClick={() => setSelected(entry)}
      className={`block w-full cursor-pointer truncate rounded px-1.5 py-1 text-left text-xs ${
        entry.overdue
          ? "bg-destructive/10 text-destructive"
          : entry.completed
            ? "bg-muted text-muted-foreground line-through"
            : "bg-primary/10 text-primary"
      }`}
      title={`${entry.title} · ${T.sourceKinds[entry.sourceKind]}`}
    >
      {entry.title}
    </button>
  );

  const dayCell = (date: string) => {
    const dayEntries = entries.filter((entry) => entry.startDate <= date && entry.endDate >= date);
    return (
      <div
        key={date}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          const entry = entries.find((item) => item.id === dragEntryId);
          if (entry) moveEntry(entry, date);
          setDragEntryId(null);
        }}
        className={`min-h-24 rounded-xl border p-1.5 ${date === today ? "border-primary" : "border-border/80"}`}
      >
        <p className="mb-1 text-xs font-medium text-muted-foreground">{date.slice(8)}</p>
        <div className="space-y-1">
          {dayEntries.slice(0, CALENDAR_UI.entriesPerDayCell).map(entryButton)}
          {dayEntries.length > CALENDAR_UI.entriesPerDayCell && (
            <p className="text-xs text-muted-foreground">
              {T.moreEntries(dayEntries.length - CALENDAR_UI.entriesPerDayCell)}
            </p>
          )}
        </div>
      </div>
    );
  };

  const listEntries = (list: CalendarEntry[]) =>
    list.length === 0 ? (
      <p className="text-xs text-muted-foreground">{T.empty}</p>
    ) : (
      <ul className="space-y-1.5">
        {list.map((entry) => (
          <li key={entry.id} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-xs text-muted-foreground">
              {entry.startDate}
              {entry.endDate !== entry.startDate ? ` → ${entry.endDate}` : ""}
              {entry.startAt
                ? ` · ${formatInTimeZone(entry.startAt, entry.timeZone || timeZone)}`
                : ""}
            </span>
            <button
              type="button"
              className="min-h-11 cursor-pointer font-medium"
              onClick={() => setSelected(entry)}
            >
              {entry.title}
            </button>
            <Badge variant="outline">{T.modules[entry.module]}</Badge>
            <Badge variant="outline">{T.sourceKinds[entry.sourceKind]}</Badge>
            {entry.overdue && <Badge variant="destructive">{T.overdueTitle}</Badge>}
          </li>
        ))}
      </ul>
    );

  const multiSelect = (
    label: string,
    options: { id: string; label: string }[],
    value: string[],
    onChange: (next: string[]) => void,
  ) =>
    options.length === 0 ? null : (
      <fieldset className="space-y-1">
        <legend className="text-xs font-medium">{label}</legend>
        <div className="flex flex-wrap gap-2">
          {options.map((option) => {
            const checked = value.includes(option.id);
            return (
              <label
                key={option.id}
                className="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-border/80 px-3 py-1.5 text-xs"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    onChange(
                      checked ? value.filter((id) => id !== option.id) : [...value, option.id],
                    )
                  }
                />
                {option.label}
              </label>
            );
          })}
        </div>
      </fieldset>
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight">
            {T.title} · {startupName}
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{T.description}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            className="min-h-11 cursor-pointer"
            onClick={() => setEventDraft(createCalendarEvent(now(), anchor))}
          >
            <Plus aria-hidden="true" className="h-4 w-4" /> {T.addEvent}
          </Button>
          <Button
            variant="outline"
            className="min-h-11 cursor-pointer"
            onClick={() => setTaskDraft({ title: "", dueDate: anchor })}
          >
            <Plus aria-hidden="true" className="h-4 w-4" /> {T.addTask}
          </Button>
          <Button
            variant="outline"
            className="min-h-11 cursor-pointer"
            onClick={() =>
              downloadTextFile("startup-operations-calendar.ics", entriesToIcs(entries, now()))
            }
          >
            <Download aria-hidden="true" className="h-4 w-4" /> {T.exportIcs}
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-wrap gap-1" role="group" aria-label={T.title}>
          {CALENDAR_VIEWS.map((item) => (
            <Button
              key={item}
              size="sm"
              variant={view === item ? "default" : "outline"}
              className="min-h-11 cursor-pointer"
              onClick={() => setView(item)}
            >
              {T.views[item]}
            </Button>
          ))}
        </div>
        <Button
          size="sm"
          variant="outline"
          className="min-h-11 cursor-pointer"
          onClick={() => setAnchor(shiftAnchor(view, anchor, -1))}
        >
          {T.previous}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="min-h-11 cursor-pointer"
          onClick={() => setAnchor(today)}
        >
          {T.today}
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="min-h-11 cursor-pointer"
          onClick={() => setAnchor(shiftAnchor(view, anchor, 1))}
        >
          {T.next}
        </Button>
        <span className="text-sm font-medium">
          {range.start} → {range.end}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-4">
        <div className="space-y-1">
          <Label>{T.filterModule}</Label>
          <select
            className={selectClass}
            value={moduleFilter}
            onChange={(e) => setModuleFilter(e.target.value as CalendarModule | "all")}
          >
            <option value="all">{T.modules.all}</option>
            {CALENDAR_MODULES.map((module) => (
              <option key={module} value={module}>
                {T.modules[module]}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label>{T.filterRole}</Label>
          <select
            className={selectClass}
            value={roleFilter ?? ""}
            onChange={(e) => setRoleFilter(e.target.value || null)}
          >
            <option value="">{T.filterAll}</option>
            {state.roles.map((role) => (
              <option key={role.id} value={role.id}>
                {role.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label>{T.filterContact}</Label>
          <select
            className={selectClass}
            value={contactFilter ?? ""}
            onChange={(e) => setContactFilter(e.target.value || null)}
          >
            <option value="">{T.filterAll}</option>
            {state.contacts.map((contact) => (
              <option key={contact.id} value={contact.id}>
                {contact.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label>{T.timeZone}</Label>
          <select
            className={selectClass}
            value={timeZone}
            onChange={(e) =>
              update({ settings: { ...state.settings, calendarTimeZone: e.target.value } }, T.saved)
            }
          >
            <option value="">{T.timeZoneLocal}</option>
            {timeZones.map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </select>
        </div>
      </div>

      {eventDraft && (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-4">
            <div className="space-y-1">
              <Label>{T.fields.title}</Label>
              <Input
                value={eventDraft.title}
                onChange={(e) => setEventDraft({ ...eventDraft, title: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>{T.fields.description}</Label>
              <Textarea
                value={eventDraft.description}
                onChange={(e) => setEventDraft({ ...eventDraft, description: e.target.value })}
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>{T.fields.kind}</Label>
                <select
                  className={selectClass}
                  value={eventDraft.kind}
                  onChange={(e) =>
                    setEventDraft({ ...eventDraft, kind: e.target.value as CalendarEvent["kind"] })
                  }
                >
                  {CALENDAR_EVENT_KINDS.map((kind) => (
                    <option key={kind} value={kind}>
                      {T.kinds[kind]}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={eventDraft.allDay}
                  onChange={(e) => {
                    const allDay = e.target.checked;
                    setEventDraft({
                      ...eventDraft,
                      allDay,
                      startAt: allDay
                        ? eventDraft.startAt.slice(0, 10)
                        : `${eventDraft.startAt.slice(0, 10)}T09:00:00.000Z`,
                      endAt: allDay
                        ? eventDraft.endAt.slice(0, 10)
                        : `${eventDraft.endAt.slice(0, 10)}T10:00:00.000Z`,
                    });
                  }}
                />
                {T.fields.allDay}
              </label>
              <div className="space-y-1">
                <Label>{T.fields.start}</Label>
                <Input
                  type={eventDraft.allDay ? "date" : "datetime-local"}
                  value={eventDraft.allDay ? eventDraft.startAt : eventDraft.startAt.slice(0, 16)}
                  onChange={(e) =>
                    setEventDraft({
                      ...eventDraft,
                      startAt: eventDraft.allDay
                        ? e.target.value
                        : new Date(e.target.value).toISOString(),
                    })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>{T.fields.end}</Label>
                <Input
                  type={eventDraft.allDay ? "date" : "datetime-local"}
                  value={eventDraft.allDay ? eventDraft.endAt : eventDraft.endAt.slice(0, 16)}
                  onChange={(e) =>
                    setEventDraft({
                      ...eventDraft,
                      endAt: eventDraft.allDay
                        ? e.target.value
                        : new Date(e.target.value).toISOString(),
                    })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>{T.fields.location}</Label>
                <Input
                  value={eventDraft.location}
                  onChange={(e) => setEventDraft({ ...eventDraft, location: e.target.value })}
                />
              </div>
              <div className="space-y-1">
                <Label>{T.fields.milestone}</Label>
                <select
                  className={selectClass}
                  value={eventDraft.roadmapMilestoneId ?? ""}
                  onChange={(e) =>
                    setEventDraft({ ...eventDraft, roadmapMilestoneId: e.target.value || null })
                  }
                >
                  <option value="">{T.fields.none}</option>
                  {state.roadmapMilestones.map((milestone) => (
                    <option key={milestone.id} value={milestone.id}>
                      {milestone.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>{T.fields.recurrence}</Label>
                <select
                  className={selectClass}
                  value={eventDraft.recurrence}
                  onChange={(e) =>
                    setEventDraft({
                      ...eventDraft,
                      recurrence: e.target.value as CalendarEvent["recurrence"],
                    })
                  }
                >
                  {TASK_RECURRENCES.map((recurrence) => (
                    <option key={recurrence} value={recurrence}>
                      {T.recurrence[recurrence]}
                    </option>
                  ))}
                </select>
              </div>
              {eventDraft.recurrence !== "none" && (
                <>
                  <div className="space-y-1">
                    <Label>{T.fields.recurrenceInterval}</Label>
                    <Input
                      type="number"
                      min={1}
                      value={eventDraft.recurrenceInterval}
                      onChange={(e) =>
                        setEventDraft({
                          ...eventDraft,
                          recurrenceInterval: Number(e.target.value) || 1,
                        })
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>{T.fields.recurrenceEnd}</Label>
                    <Input
                      type="date"
                      value={eventDraft.recurrenceEndDate}
                      onChange={(e) =>
                        setEventDraft({ ...eventDraft, recurrenceEndDate: e.target.value })
                      }
                    />
                  </div>
                </>
              )}
              <div className="space-y-1">
                <Label>{T.fields.reminder}</Label>
                <Input
                  type="number"
                  min={0}
                  value={eventDraft.reminderMinutesBefore ?? ""}
                  onChange={(e) =>
                    setEventDraft({
                      ...eventDraft,
                      reminderMinutesBefore: e.target.value === "" ? null : Number(e.target.value),
                    })
                  }
                />
              </div>
            </div>
            {multiSelect(
              T.fields.activities,
              state.activities.map((a) => ({ id: a.id, label: a.name })),
              eventDraft.activityIds,
              (activityIds) => setEventDraft({ ...eventDraft, activityIds }),
            )}
            {multiSelect(
              T.fields.roles,
              state.roles.map((r) => ({ id: r.id, label: r.name })),
              eventDraft.roleIds,
              (roleIds) => setEventDraft({ ...eventDraft, roleIds }),
            )}
            {multiSelect(
              T.fields.contacts,
              state.contacts.map((c) => ({ id: c.id, label: c.name })),
              eventDraft.contactIds,
              (contactIds) => setEventDraft({ ...eventDraft, contactIds }),
            )}
            {multiSelect(
              T.fields.products,
              state.products.map((p) => ({ id: p.id, label: p.name })),
              eventDraft.productIds,
              (productIds) => setEventDraft({ ...eventDraft, productIds }),
            )}
            <div className="flex gap-2">
              <Button className="min-h-11 cursor-pointer" onClick={saveEvent}>
                {T.save}
              </Button>
              <Button
                variant="outline"
                className="min-h-11 cursor-pointer"
                onClick={() => setEventDraft(null)}
              >
                {T.cancel}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {taskDraft && (
        <Card>
          <CardContent className="space-y-3 p-4 sm:p-4">
            <div className="space-y-1">
              <Label>{T.fields.title}</Label>
              <Input
                value={taskDraft.title}
                onChange={(e) => setTaskDraft({ ...taskDraft, title: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label>{T.fields.dueDate}</Label>
              <Input
                type="date"
                value={taskDraft.dueDate}
                onChange={(e) => setTaskDraft({ ...taskDraft, dueDate: e.target.value })}
              />
            </div>
            <div className="flex gap-2">
              <Button className="min-h-11 cursor-pointer" onClick={saveTask}>
                {T.save}
              </Button>
              <Button
                variant="outline"
                className="min-h-11 cursor-pointer"
                onClick={() => setTaskDraft(null)}
              >
                {T.cancel}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {selected && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{selected.title}</CardTitle>
            <CardDescription>
              {T.modules[selected.module]} · {T.sourceKinds[selected.sourceKind]} ·{" "}
              {selected.startDate}
              {selected.endDate !== selected.startDate ? ` → ${selected.endDate}` : ""}
              {selected.startAt
                ? ` · ${formatInTimeZone(selected.startAt, selected.timeZone || timeZone)}`
                : ""}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-end gap-2">
            <Button className="min-h-11 cursor-pointer" onClick={() => onOpenSource(selected)}>
              {T.openOriginal}
            </Button>
            {selected.sourceKind === "calendar-event" && (
              <>
                <Button
                  variant="outline"
                  className="min-h-11 cursor-pointer"
                  onClick={() => {
                    const event = state.calendarEvents.find(
                      (item) => item.id === selected.sourceId,
                    );
                    if (event) setEventDraft({ ...event });
                  }}
                >
                  {T.edit}
                </Button>
                <Button
                  variant="outline"
                  className="min-h-11 cursor-pointer"
                  onClick={() => setPendingDelete(selected.sourceId)}
                >
                  {T.delete}
                </Button>
              </>
            )}
            {selected.reschedulable ? (
              <div className="space-y-1">
                <Label>{T.rescheduleLabel}</Label>
                <Input
                  type="date"
                  defaultValue={selected.startDate}
                  onChange={(e) => e.target.value && moveEntry(selected, e.target.value)}
                />
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">{T.notReschedulable}</p>
            )}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{T.overdueTitle}</CardTitle>
          </CardHeader>
          <CardContent>{listEntries(overdue.slice(0, 10))}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{T.upcomingTitle}</CardTitle>
          </CardHeader>
          <CardContent>{listEntries(upcoming.slice(0, 10))}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bell aria-hidden="true" className="h-4 w-4" /> {T.remindersTitle}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {reminders.length === 0 ? (
              <p className="text-xs text-muted-foreground">{T.remindersEmpty}</p>
            ) : (
              <ul className="space-y-1 text-sm">
                {reminders.map((reminder) => (
                  <li key={reminder.entry.id}>
                    {reminder.entry.title} · {formatInTimeZone(reminder.remindAt, timeZone)}
                  </li>
                ))}
              </ul>
            )}
            {"Notification" in window && Notification.permission === "default" && (
              <Button
                size="sm"
                variant="outline"
                className="min-h-11 cursor-pointer"
                onClick={async () => {
                  const permission = await Notification.requestPermission();
                  if (permission === "granted") {
                    for (const reminder of reminders) {
                      new Notification(reminder.entry.title, { body: T.remindersTitle });
                    }
                  }
                }}
              >
                {T.enableNotifications}
              </Button>
            )}
          </CardContent>
        </Card>
      </div>

      {view === "monthly" || view === "weekly" ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {Array.from(
            {
              length:
                (new Date(`${range.end}T00:00:00Z`).getTime() -
                  new Date(`${range.start}T00:00:00Z`).getTime()) /
                  86400000 +
                1,
            },
            (_, index) => addDays(range.start, index),
          ).map(dayCell)}
        </div>
      ) : entries.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="h-6 w-6" />}
          title={T.title}
          description={T.empty}
        />
      ) : (
        <Card>
          <CardContent className="p-4 sm:p-4">{listEntries(entries)}</CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={T.deleteTitle}
        description={T.deleteDescription}
        confirmLabel={T.delete}
        cancelLabel={T.cancel}
        onConfirm={() => {
          if (pendingDelete) onDeleteEvent(pendingDelete);
          setPendingDelete(null);
          setSelected(null);
        }}
      />
    </div>
  );
}
