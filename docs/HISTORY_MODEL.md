# Operational History & Audit Trail — Startup Operations

Implemented in M17 (storage schema v11). Code:
`src/features/startup-planner/history.ts` (React-free domain),
`components/history-tab.tsx`, activity-editor History section.
Enums/limits live in `src/config/app-config.ts` (`AUDIT_EVENT_KINDS`,
`AUDIT_SOURCES`, `AUDIT_ENTITY_KINDS`, `SNAPSHOT_KINDS`,
`TIMELINE_CATEGORIES`, `HISTORY_UI`); strings in `STRINGS.history`
in `src/config/i18n-en.ts`.

## Two separate records, one derived view

- **Audit events** (`AppState.auditEvents[]`) record important
  changes: activity creation, documentation changes, flow versions,
  role (RACI) changes, metric/performance changes, role/SOP
  creation/change/deletion, operating-model (lane/flow topology)
  changes, task creation/change/completion/deletion, improvement
  creation/change/completion/deletion, execution deletion, product
  changes, and startup-profile changes. Each event carries a unified
  ISO timestamp (displayed in local time), kind, **source**
  (`ui`/`import`/`migration`/`system`/`restore`), entity kind + ID +
  name snapshot, related activity ID + name snapshot, changed
  fields, recorded actor name, and the snapshot taken with it.
- **Execution records** (M14) stay separate actuals and are **not**
  duplicated into the audit trail. Execution history (who executed,
  when, result, duration vs expected, problems/blockers, handoff
  receivers, running/finished status) is derived from them. Only
  execution _deletion_ leaves an audit trace, since the record
  itself is gone.
- The **startup timeline** and **per-activity history** merge both
  sources in derived views only (`startupTimeline`,
  `activityHistory`). Timeline categories: process, role, execution,
  improvement, achievement (task/improvement completion), task,
  product, and roadmap — since M18, initiative/milestone/expected-
  outcome changes produce roadmap-category events (milestone
  completion is an achievement).

Identity is recorded data: actor/executor/handoff-receiver names are
entered by the user. This app has no accounts, so history never
claims authenticated identity.

## How recording works

One mechanism covers every module: the page's central commit paths
(`commitPlanner`, `commitWorkspaceDetailed`) diff the planner state
before/after (`diffHistory` → `recordHistory`) and append the
resulting events/snapshots before saving. Components never log by
hand, so nothing is forgotten and nothing is double-logged.
Import, backup restore, recovery start-fresh, and reset pass
`history: "skip"` — history travels with the imported/restored data
instead of being diffed against unrelated current data. Undo never
rewinds history: the audit trail and snapshots are kept, and the
undo itself is recorded by the diff.

## Historical snapshots (immutable)

Snapshots (`AppState.snapshots[]`) are deep-copied, frozen captures
taken on important changes. On change/delete they hold the
**previous** version; on creation they hold v1. `version` counts up
per (kind, entity). Kinds and `data` shapes:

| Kind                     | Data                                             |
| ------------------------ | ------------------------------------------------ |
| `activity-documentation` | Full activity record at capture time             |
| `activity-flow`          | `{ flow, flowSteps }`                            |
| `activity-roles`         | `{ roles }` (RACI assignments)                   |
| `sop`                    | Full SOP record                                  |
| `role`                   | Full role record                                 |
| `operating-model`        | `{ types, activities: [{id,name,typeId,flow}] }` |

Current edits never mutate a snapshot. **Restore** copies values out
of a snapshot into the live record (documentation restore keeps the
current flow/roles and vice versa; dangling references inside the
snapshot are filtered against the current workspace). Restoring
commits through the normal path, so it is audited and the
pre-restore state is snapshotted first. Snapshots of deleted
entities and operating-model snapshots are view-only — restoring a
whole topology would silently delete newer work.

## Integrity rules

- Audit `entityId`/`activityId` are **historical references**: they
  are deliberately not cleared when the entity is deleted, and name
  snapshots keep entries readable. Deleting an activity, role, SOP,
  task, improvement, or execution never deletes history.
- Duplicates: re-recording the same commit is a no-op
  (`dedupeKey = kind|entity|time|fields|summary`); sanitize collapses
  duplicate IDs/dedupe keys to the first occurrence; integrity repair
  re-IDs duplicate event/snapshot IDs without rewriting snapshot
  data.
- Incomplete entries (imported/legacy, missing or invalid
  timestamp) are kept, flagged `incomplete`, shown as incomplete,
  and sorted last — never dropped and never given invented values.
- History lives in the planner document, so multi-startup isolation,
  backup/restore, export/import, and protected backups cover it with
  no extra document. There is no size cap: history is never silently
  truncated (the timeline UI renders the newest
  `HISTORY_UI.timelineRenderLimit` entries and says so).

## Historical performance

`historicalPerformance` derives, per activity with recorded
executions or completed improvements: actual vs expected hours/run,
variance, success rate, an 8-week Monday-start trend of actual
hours/run, and measured improvement results (before/after time
delta from M16 snapshots). Only recorded values are averaged;
missing data stays null.

## Migration (schema v11)

Additive: pre-v11 payloads migrate losslessly to empty
`auditEvents`/`snapshots`; recording starts with the first change
after upgrade (existing entities are not backfilled with invented
creation events). See `docs/STORAGE_SCHEMA.md`.
