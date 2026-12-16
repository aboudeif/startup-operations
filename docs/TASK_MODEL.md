# Task Model — Operational Tasks & Execution (M14)

Implemented in M14 (storage schema v8). Code:
`src/features/startup-planner/tasks.ts` (pure domain logic, React-free),
`components/tasks-tab.tsx` (UI), types in `types.ts`, enums/limits in
`src/config/app-config.ts`, strings in `src/config/i18n-en.ts`.

## General tasks, independent of 5S

`AppState.tasks[]` (`OperationalTask`) is the general operational task
module. It is deliberately separate from 5S improvement tasks, which
keep their own board and document; neither syncs into the other
(improvement actions are M16). Fields: title, description, status
(`todo` / `in-progress` / `blocked` / `done` / `cancelled`), priority
(`low` / `medium` / `high` / `critical`), start date, due date,
completion timestamp, assigned role (`assignedRoleId`) and/or assigned
person name, related activity / product, dependencies
(`dependencyTaskIds`), recurrence (`none` / `daily` / `weekly` /
`monthly`, interval, end date), attachments (http(s) links only —
files themselves belong in the secure vault), checklist, and
comments/notes. Dates are local ISO calendar dates; overdue means
open and due before today (due today is not overdue).

Relations are IDs into the same startup workspace (single source of
truth). `contactId` (M15) and `roadmapItemId` (M18) are stored as
opaque IDs already, preserved verbatim through sanitize/repair, so
those modules link without a schema change.

## Views

List, Board (status columns), Calendar (month grid by due/start date,
plus undated tasks), My Tasks (filtered by `settings.myRoleId` — the
role the local user acts as; a view preference, not an account),
Overdue, Upcoming (due within `TASK_PLANNING.upcomingWindowDays`),
By Activity, By Role, and By Startup. By Startup is a single group:
tasks live inside one startup's isolated workspace document, so other
startups' tasks are never read or mixed in (M12 isolation). All views
render the same source records — no copies.

## Dependencies and recurrence

A task is blocked while any dependency is not done. Dependency cycles
(including self-dependency) are rejected in the editor, and integrity
repair breaks imported cycles deterministically. Completing a
recurring task stamps `completedAt` and spawns the next occurrence
(shifted dates, checklist reset, comments not carried) unless the
recurrence end date has passed. Monthly recurrence clamps to the
target month's last day (Jan 31 → Feb 28).

## Activity execution records

`AppState.executions[]` (`ExecutionRecord`) records actual runs:
activity, optional related task, start/end timestamps, executing
role/person, actual duration (explicit minutes, else derived from
start/end), actual cost, outcome (`success` / `partial` / `failed` /
`cancelled`), outcome notes, blockers, notes, and handoffs (to role /
person, note, time). Planning vs actual are separated: the Activity
definition and its expected metrics are never overwritten by actuals;
the Tasks tab shows a read-only planned-vs-actual comparison per
activity. `activityNameSnapshot` keeps history readable after the
activity is deleted (the ID then clears, the record stays).

## Routines and local reminders

`AppState.routines[]` (`Routine`): daily tasks, weekly reviews,
recurring activities, and routine checklists, each with cadence
(daily, or weekly on a weekday), optional activity/role links, a
checklist, an enabled flag, and a local reminder time. Completing a
routine stamps `lastCompletedDate` and resets its checklist; it is
due again on its next cadence day. Reminders are computed on-device
from source data (overdue tasks, tasks due within
`TASK_PLANNING.reminderWindowDays`, routines due in that window) and
shown in-app; the user may additionally grant browser Notification
permission to surface them as system notifications. There is no
server, account, or background push.

## Integrity and deletions

Sanitize (load/import) coerces enums/dates/numbers, drops non-http(s)
attachments, and defaults pre-v8 data to empty collections.
`validateWorkspace`/`repairWorkspace` cover duplicate task/execution/
routine IDs, dangling role/activity/product/task links (cleared,
records kept), and dependency cycles. Centralized deletions unlink
instead of destroying: deleting an activity/role/product unlinks
tasks, executions (snapshot kept), and routines; deleting a task
removes dependency links and unlinks its executions; deleting a role
also clears `settings.myRoleId`. All deletions are undoable from the
toast / Ctrl+Z like other workspace deletions.

## Acceptance (M14)

General tasks independent of 5S; linked activity/roles/products;
dependencies + recurrence; execution recording with planning vs
actual separated; daily/weekly routines with local reminders; views
List/Board/Calendar/My Tasks/Overdue/Upcoming/By Activity/By Role/
By Startup. Covered by `tasks.test.ts` (domain, migration, integrity,
deletions) and `e2e/tasks.spec.ts`.
