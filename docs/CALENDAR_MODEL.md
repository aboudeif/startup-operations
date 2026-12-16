# Unified Operational Calendar — Startup Operations

Implemented in M19 (storage schema v13). Code:
`src/features/startup-planner/calendar.ts` (React-free domain),
`components/calendar-tab.tsx`. Enums/limits live in
`src/config/app-config.ts` (`CALENDAR_EVENT_KINDS`, `CALENDAR_VIEWS`,
`CALENDAR_MODULES`, `CALENDAR_LIMITS`, `CALENDAR_UI`, `CALENDAR_ICS`);
strings in `STRINGS.calendar` in `src/config/i18n-en.ts`.

## A view over source data — never copies

The calendar stores only **standalone events**
(`AppState.calendarEvents[]`): dated things with no other home —
meetings, handoffs, launches, performance reviews, startup events,
deadlines. Every other entry is derived on read from its source
record in the active startup's workspace:

| Module       | Source dates shown                                        |
| ------------ | --------------------------------------------------------- |
| Tasks        | start → due span, recurrence expanded                     |
| Activities   | execution records, next planned execution, review date    |
| Improvements | target date                                               |
| 5S           | 5S task due dates (5S document)                           |
| Roles        | execution handoffs, daily/weekly routines                 |
| Contacts     | interaction history (meetings/calls), next follow-up      |
| Roadmap      | initiative/milestone planned spans                        |
| SOPs         | next review/update date (+ owner role)                    |
| Startup      | founding date; standalone startup events                  |
| Events       | standalone meetings/handoffs/launches/performance reviews |

Schema v13 adds the dated source fields (`activity.nextExecutionDate`,
`activity.reviewDate`, `sop.reviewDate`/`ownerRoleId`,
`contact.nextFollowUpDate`, `settings.calendarTimeZone`) and
`calendarEvents[]`. Pre-v13 data migrates losslessly. Entries are
deduplicated by occurrence ID (`sourceKind:sourceId:date`), so no
event appears twice and none is lost: delete or redate the source
and the calendar follows immediately. Multi-startup isolation is
structural — entries come only from the active startup's documents.

## Views, editing, filters

Monthly / Weekly / Daily / Agenda / Timeline views with
previous/today/next navigation, overdue and upcoming panels, and
filters by module, role, and contact. Standalone events link
multiple activities, roles, contacts, and products, plus an optional
roadmap milestone.

- **Create** an event or a task directly from the calendar (the task
  is a real Tasks record).
- **Drag-drop reschedule** (monthly/weekly grid) or date-edit in the
  entry detail edits the **source record**: task start/due shift
  together preserving span, milestone/initiative planned dates
  shift, improvement target / 5S due / SOP review / contact
  follow-up / activity dates move, weekly routines change weekday,
  standalone events shift preserving time of day. Historical entries
  (executions, interactions, founding) are not reschedulable.
  Recurring sources shift their base anchor; all occurrences move.
- **Open original** jumps to the owning module (activity editor,
  Tasks, Contacts, Roadmap, 5S, Roles/SOPs, Startup profile).

## Recurrence, reminders, time zones

Recurrence (daily/weekly/monthly with interval and end date) expands
for tasks and standalone events; routines recur by cadence. Local
reminders: standalone events use `reminderMinutesBefore`, routines
use their reminder time, tasks/improvements/5S remind on their due
date. Reminders surface in the calendar and, with permission, as
browser notifications — everything stays on the device.

Timed entries display in the workspace time zone
(`settings.calendarTimeZone`, any IANA zone; empty = device local);
standalone events also record the zone they were planned in.
All-day/date entries are local calendar dates and never shift.

## External calendar readiness (design only)

No Google/Outlook dependency, account, or network call. Readiness is
the **.ics export** (RFC 5545 subset): each entry maps to a `VEVENT`
with a stable UID (`sourceKind:sourceId:date@startup-operations.local`),
`DTSTART`/`DTEND` (date values for all-day, UTC for timed),
`SUMMARY`, module/source `DESCRIPTION`, and a `VALARM` from the
reminder lead time — importable by Google, Outlook, and Apple
Calendar. A future two-way sync would key on those UIDs and the
source IDs; it requires a separate decision and is not built.

## Integrity, deletions, history

Integrity repair clears dangling standalone-event links
(activity/role/contact/product/milestone) and SOP owner roles;
records are kept. Deleting an activity/role/contact/product/
milestone unlinks calendar events; deleting an event touches
nothing else. Standalone-event create/change/delete is recorded in
the M17 audit trail.
