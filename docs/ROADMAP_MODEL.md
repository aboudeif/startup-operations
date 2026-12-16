# Live Roadmap & Business Alignment — Startup Operations

Implemented in M18 (storage schema v12). Code:
`src/features/startup-planner/roadmap.ts` (React-free domain),
`components/roadmap-tab.tsx`. Enums/limits/weights live in
`src/config/app-config.ts` (`ROADMAP_MEASUREMENT_RULES`,
`ROADMAP_PROGRESS_WEIGHTS`, `ROADMAP_LIMITS`, `ROADMAP_STATUSES`,
`ROADMAP_UI`); strings in `STRINGS.roadmap` in
`src/config/i18n-en.ts`.

## Structure

Strategic Objectives (Startup profile) → Product Pillars → Products →
**Initiatives** → **Milestones** → Activities → Tasks → Improvement
Actions → **Expected Outcomes** (measured against actuals), with
executions feeding activity progress. The new records are
`AppState.roadmapInitiatives[]`, `roadmapMilestones[]`, and
`expectedOutcomes[]` in the planner document, per startup workspace
(multi-startup isolation is unchanged).

- An **initiative** links objective, product-pillar, product,
  activity, and improvement IDs, and carries its own plan: planned /
  actual start and end dates, measurement rule, cancelled flag.
- A **milestone** optionally belongs to an initiative, links
  activities and improvements, and may depend on other milestones
  (cycle-safe; a cycle-closing dependency is refused/repaired away).
  Tasks link to a milestone or initiative through the existing
  `task.roadmapItemId` (selectable in the task editor since M18).
- An **expected outcome** records metric, unit, target value, and
  recorded actual value, linked to an initiative and/or milestone and
  to activities. It is distinct from the M11 CustomerOutcome (the
  customer-facing value statement).

## Single source of truth — progress and status are derived

The roadmap stores links and its own plan only; it never copies the
state of linked records. On every read (`initiativeView`,
`milestoneView`) progress and status are computed from the sources:

- **Tasks**: done share of linked non-cancelled tasks.
- **Activities**: average of subtask completion, or — when an
  activity has no subtasks — the success share of its execution
  records; no recorded work means no recorded progress.
- **Improvements**: done share of linked non-cancelled actions.
- **Outcomes**: average actual/target attainment, capped at 100%.

The user chooses the measurement rule per item: weighted (default;
`ROADMAP_PROGRESS_WEIGHTS`, renormalized over non-empty components),
tasks, activities, improvements, outcomes, or manual %. Manual is an
explicit choice only, never the default, and its value is ignored by
every other rule. When the chosen source has nothing linked, progress
is "no linked work yet", not an invented 0%.

Derived status: `cancelled` (explicit flag), `completed` (actual end
recorded or derived progress 100%), `blocked` (a linked task is
blocked, or a dependency milestone is incomplete after the planned
start), `delayed` (planned end passed, not complete), `in-progress`
(progress, actual start, executions, or an in-progress task), else
`planned`. Editing a task in Tasks, recording an execution, or
completing an improvement moves the roadmap immediately — there is
no sync step and no second copy to drift.

## Planned vs actual, timeline, history

Planned dates are the plan. Actual start/end are recorded when known;
otherwise the effective actual start derives from the earliest linked
execution/task start, and the effective actual end from the latest
linked completion once the item completes. Variance is shown in days
(late/early/on time, or days past planned end while still open).

The Roadmap tab shows: summary counts (in progress / delayed /
blocked / completed), strategic-objective rollups, a timeline of
initiatives with their milestones (bars span planned dates, live
status), and per-initiative alignment chain (objectives · pillars ·
products), progress breakdown, milestones, expected outcomes, and
history.

Historical changes use the M17 audit trail: initiative, milestone,
and expected-outcome create/change/delete (and milestone completion)
are recorded by the central commit diff, appear in the History tab
timeline under the Roadmap category, and are listed per item in the
Roadmap tab. Deleting an item never deletes its history.

## Integrity and deletions

Sanitizers migrate pre-v12 data losslessly to an empty roadmap.
Integrity validation/repair covers duplicate IDs, dangling
objective/pillar/product/activity/improvement/initiative/milestone/
dependency links, dependency cycles, and task `roadmapItemId`
references: links clear, records are kept. Centralized deletions:
deleting an initiative unlinks its milestones/outcomes/tasks;
deleting a milestone unlinks dependents/outcomes/tasks; deleting an
activity, improvement, product, or pillar removes roadmap links to
it. Nothing linked is ever deleted with a roadmap item.
