# 5S Management — Startup Operations

Implemented across v1.0.0 (board), M1 (integrity/deletions), and M5
(stabilization Phase 5: reliability & UX). Code:
`src/features/startup-planner/5sService.ts` (React-free service +
reporting), `five-s-types.ts`, `components/five-s/*`. Reporting
constants live in `FIVE_S_REPORT` in `src/config/app-config.ts`; all
strings in `STRINGS.fiveS` in `src/config/i18n-en.ts`.

## Model

Five fixed sections (Sort, Set in Order, Shine, Standardize, Sustain),
each an ordered task list. A task has a title, completed flag,
`completedAt` completion timestamp (schema v5), owner role (planner
role or unassigned), due date (`YYYY-MM-DD` or none), priority
(low/medium/high), and optional source activity/subtask links.

## Sync rules — 5S task vs activity subtask

These rules are also shown in the 5S tab:

1. A 5S task is its own improvement action, independent of planner
   activities and subtasks. The source link is **provenance only**
   ("From activity: …" / "From subtask: …").
2. Creating a task from an activity copies the activity's name at
   creation time. Later renames on either side do **not** sync.
3. Completing a 5S task does not complete the source activity or
   subtask, and completing a subtask does not complete linked 5S
   tasks. There is no automatic status sync in either direction.
4. Ownership is independent: the task owner is chosen at creation/
   edit and does not follow RACI or subtask-owner changes.
5. Deleting the source activity/subtask (or its lane) keeps the task
   and clears the link. Deleting the owner role clears the owner to
   unassigned. Tasks are never deleted by planner deletions
   (centralized in `deletions.ts`, M1).
6. A task lives in exactly one section. Moving (drag & drop or the
   Move-to menu) removes every copy of the task id before appending
   it once to the target, so a move can never duplicate a task.

## Task management

- Editing validates before saving and explains problems in place:
  blank title, non-calendar due date, deleted owner role, invalid
  priority (`validateFiveSTaskInput`). Nothing is silently sanitized
  away in the editor; sanitizers still guard load/import.
- Due dates are local calendar days. Open tasks past due show an
  "Overdue by N days" badge (text, not color alone); due today is
  called out separately; completed tasks show their completion date
  and are never overdue.
- Priority and ownership (including "Unassigned") are always shown
  as badges.

## Interaction

- Drag & drop between sections is kept. Every task also has a
  **Move to** menu — the touch and keyboard alternative (native
  select, fully keyboard-operable). Edit/delete actions are always
  visible, not hover-revealed. Empty sections explain how to add or
  move tasks in. Section and overall progress bars visualize
  completion.

## Reporting (`fiveSReport`, React-free)

- **Overdue summary**: open past-due tasks, most overdue first, with
  days overdue and section; due-today count alongside.
- **Priority distribution**: total/open/completed per priority.
- **Completion trend**: completions per Monday-start week over the
  last 8 weeks (`FIVE_S_REPORT.trendWeeks`) from `completedAt`
  history, with a cumulative total.
- **Section progress**: completed/total/percent per section plus the
  overall bar. Reports tab shows the same summaries.
- **Export report**: JSON envelope whose data keeps the board
  sections at top level (the file stays restorable as a 5S board)
  and adds a `report` block (generated timestamp, summary, overdue,
  priority distribution, trend).

## Migration (schema v5)

`completedAt` is additive. Legacy completed tasks migrate with their
`updatedAt` as the completion estimate; open tasks get `null`.
Completing stamps `completedAt`, reopening clears it, other edits
preserve it. Older app versions classify v5 data as unsupported and
preserve it (see `docs/STORAGE_SCHEMA.md`).
