# Startup Operations v1.5.0 — Release E (M16–M17)

## Highlights

- **Continuous Improvement (M16)** — Improvement Actions created
  from an activity, an execution, a bottleneck finding, a Lean
  waste, a performance issue, or manually. Each records its source
  activity, problem, objective, proposed action, owner, priority,
  status, target date, actual completion, and expected vs actual
  impact, with before/after activity-metric snapshots so improvement
  is measured, not asserted. Track them from the 5S tab (source
  shown) or the activity editor — the same records either way. The
  5S board stays independent: nothing syncs automatically, and
  deleting a source activity, execution, or owner role preserves the
  improvement history.
- **Operational History & Audit Trail (M17)** — a new History tab:
  startup timeline (process/role changes, executions, improvements,
  achievements, tasks, product changes; roadmap milestones ready for
  M18), execution history (who executed, when, result, duration vs
  expected, problems, handoff receivers, status), historical
  performance (actual vs expected, weekly trends, measured
  improvement results), and immutable snapshots of activity
  documentation/flow/roles, SOPs, roles, and the operating model —
  view any old version or restore it (restoring snapshots the
  current version first and is itself recorded). Each activity's
  editor has its own History section. Deleting an activity never
  deletes its history.
- Audit events and execution records stay separate; timestamps are
  unified ISO displayed in local time; every event records its
  source; duplicates dedupe and incomplete imported entries are kept
  flagged instead of dropped. Recorded names are data you entered —
  the app has no accounts, so they are not authenticated identities.

## Upgrading

Install over v1.4.0: data migrates automatically (storage schema
v10 for Improvement Actions, v11 for audit events/snapshots) and the
pre-migration payload is preserved in the backup slot.
Multi-startup isolation is unchanged — improvements and history
belong to their startup workspace. History recording starts with the
first change after upgrade; existing entities are not backfilled
with invented events. Download a backup first anyway
(Setup -> Backup & portability).
