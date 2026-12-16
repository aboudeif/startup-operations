# Domain Model — Startup Operations

Entities and relations as implemented at v2.0.0 (M20, storage schema v14;
M0 baseline in `docs/TECHNICAL_BASELINE.md`, M1 integrity enforcement,
M2 domain model, M3 bottleneck settings, M5 5S completion history noted
where they landed). Core rules live in the
React-free `src/features/startup-planner/domain.ts`. Types live in `src/features/startup-planner/types.ts` and
`five-s-types.ts`; storage/recovery rules are in
`docs/STORAGE_SCHEMA.md`.

## Workspace

The user's data is two documents stored under separate localStorage keys:

- **Planner** (`AppState`): lanes, roles, pillars, activities, and
  workspace `settings` (currency; M2).
- **5S board** (`FiveSState`): five fixed sections of tasks.

There is no workspace entity, account, or backend. Cross-document references
exist only from 5S tasks into the planner (owner role, source activity,
source subtask).

## Entities

### ChainType — operating lane (`types.ts:40-44`)

| Field   | Type   | Notes                                                |
| ------- | ------ | ---------------------------------------------------- |
| `id`    | string | `uid()` or default `t1`…`t5`                         |
| `name`  | string | Non-blank enforced on sanitize (fallback "New Lane") |
| `color` | string | Hex color from `PALETTE` or defaults                 |

Default lanes: Inbound Logistics, Operations, Outbound Logistics,
Marketing & Sales, Service (`constants.ts:115-121`).

### Role (`types.ts:46-50`)

| Field     | Type   | Notes                                       |
| --------- | ------ | ------------------------------------------- |
| `id`      | string |                                             |
| `name`    | string | Non-blank on sanitize (fallback "New Role") |
| `summary` | string | Free text, may be empty                     |

### Activity (`types.ts:27-38`) — the core entity

| Field                       | Type                                    | Notes                                                                                                        |
| --------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `id`                        | string                                  |                                                                                                              |
| `name`                      | string                                  | Required in editor form; sanitize fallback "Untitled Activity"                                               |
| `typeId`                    | string → ChainType.id                   | Exactly one lane; sanitize reassigns to first lane if dangling                                               |
| `description`               | string                                  | Purpose / description: why the activity exists (M2 label; field name kept for migration)                     |
| `trigger`                   | string                                  | What starts the activity (M2; pre-v3 data migrates to `""`)                                                  |
| `inputs` / `outputs`        | string                                  | Consumed / produced items, free text one per line (M2)                                                       |
| `expectedOutcome`           | string                                  | Result that means the activity succeeded (M2)                                                                |
| `executionSteps`            | string                                  | Execution summary; detailed steps are subtasks (M2)                                                          |
| `warning`                   | `"green" \| "yellow" \| "red"`          | Manual risk status: Healthy / At Risk / Critical (user-set, separate from detected bottlenecks)              |
| `wastes`                    | `WasteKey[]`                            | Subset of the 7 Lean wastes (transport, inventory, motion, waiting, overproduction, overprocessing, defects) |
| `metrics.time`              | number ≥ 0                              | Actual execution time, hours per single run; default 1 (`METRIC_LIMITS`)                                     |
| `metrics.expectedTime`      | number ≥ 0 or null                      | Planned/target hours per run; null = no target (M2)                                                          |
| `metrics.cost`              | number ≥ 0                              | Cost per run in the workspace currency (`settings.currency`, EGP default); default 0                         |
| `metrics.efficiency`        | number 0–100                            | Self-assessed percent; default 80                                                                            |
| `metrics.frequency`         | number ≥ 0 or null                      | Runs per measurement period; null = not tracked (M2)                                                         |
| `metrics.measurementPeriod` | `per-run \| daily \| weekly \| monthly` | Period the frequency refers to (M2)                                                                          |
| `flow`                      | string[] → Activity.id                  | "Connects To" outgoing links; order is insertion order                                                       |
| `roles`                     | `ActivityRoleAssignment[]`              | RACI assignments, see below                                                                                  |
| `subtasks`                  | `Subtask[]`                             | Embedded, ordered                                                                                            |

### ActivityRoleAssignment (`types.ts:14-17`)

`{ roleId → Role.id, responsibility }` where responsibility is RACI:
`accountable` (owns outcome/final decision — exactly one per activity),
`responsible` (executes — can be several), `consulted` (advises),
`informed` (visibility). Since M2 the invariant is checked by
`raciIssues()` in `domain.ts`: zero Accountable, multiple Accountable, and
zero Responsible each produce a visible warning in the activity editor;
Setup lists activities without an accountable owner and shows the role
distribution (counts per RACI level + subtasks owned). Warnings do not
block saving — a half-modelled activity is still the user's data — and
duplicate role assignments are dropped by integrity repair (M1).

### Subtask (`types.ts:19-25`) — embedded in Activity

| Field            | Type                              | Notes                                                                                                                            |
| ---------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `id`             | string                            | Unique within the activity in practice; referenced globally by 5S tasks, so it must be workspace-unique                          |
| `title`          | string                            | Required since M2: blank titles block saving in the editor (B-09); sanitize fallback "Untitled Subtask" for imported/legacy data |
| `ownerRoleId`    | string → Role.id, or null         | Owner role                                                                                                                       |
| `status`         | `"planned" \| "active" \| "done"` |                                                                                                                                  |
| `expectedOutput` | string                            | What the step produces when done (M2)                                                                                            |
| `notes`          | string                            | Notes / instructions (SOP hints)                                                                                                 |

Activity completion is `subtaskCompletion()` in `domain.ts`
(done/total/percent, percent null with no subtasks), shown on the
activity card and in the editor.

### Pillars (`AppState.pillars: string[]`)

Selected product-pillar labels from the fixed `ALL_PILLARS` catalogue
(`constants.ts`, 16 labels). Stored as plain strings, shown as header
badges. No IDs; duplicate labels are de-duplicated by integrity repair
on load/import.

### FiveSTask (`five-s-types.ts:19-32`)

| Field                     | Type                           | Notes                                                                                             |
| ------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------- |
| `id`                      | string                         |                                                                                                   |
| `title`                   | string                         | Non-blank; sanitize drops blank-titled tasks                                                      |
| `completed`               | boolean                        |                                                                                                   |
| `createdAt` / `updatedAt` | ISO timestamp strings          |                                                                                                   |
| `ownerRoleId`             | string → Role.id, or null      | Planner role                                                                                      |
| `dueDate`                 | `YYYY-MM-DD` or null           | Real calendar dates only (`sanitizeDueDate`)                                                      |
| `priority`                | `"low" \| "medium" \| "high"`  | Default medium                                                                                    |
| `sourceActivityId`        | string → Activity.id, optional | Set when created from a planner activity                                                          |
| `sourceSubtaskId`         | string → Subtask.id, optional  | Only meaningful with `sourceActivityId`                                                           |
| `completedAt`             | ISO timestamp or null          | Completion time (M5, schema v5); null while open, legacy completed tasks migrate with `updatedAt` |

### FiveSState (`five-s-types.ts:34-40`)

Fixed sections `sort`, `setInOrder`, `shine`, `standardize`, `sustain`, each
an ordered `FiveSTask[]`. A task lives in exactly one section; moving
(`moveFiveSTask`, drag & drop or Move-to menu) removes every copy of the
task id before appending once, so it can never duplicate. The 5S task /
activity subtask relationship and sync rules (provenance only; no title,
status, or owner sync; source deletion keeps and unlinks the task) are
documented in `docs/FIVE_S.md` and shown in the 5S tab. Reporting
(overdue, priority distribution, completion trend from `completedAt`,
section progress, export report) lives in `fiveSReport` in
`5sService.ts`.

### WorkspaceSettings (`types.ts`, M2)

`{ currency, bottleneck }` persisted inside the planner document
(bottleneck thresholds added in M3, schema v4; see
`docs/BOTTLENECK_RULES.md`). Currency is one of
the selectable codes in `CURRENCIES` (`src/config/app-config.ts`), EGP by
default so existing data keeps its meaning. Changing it relabels amounts;
it never converts them. Unknown codes sanitize back to EGP.

## Metric definitions (M2)

Time and cost are **per single execution**. Expected time is the planned
target for one run. Efficiency is a self-assessment, not a measured ratio.
Frequency is runs per measurement period; period load
(time × frequency, cost × frequency) is computed only for activities whose
frequency is tracked, with the tracked count shown. Totals are grouped by
measurement period and never summed across periods. The same definitions
are shown in the activity editor (`STRINGS.metrics.definitions`).

## Relations

```text
ChainType 1 ─── * Activity          (Activity.typeId)
Role      * ─── * Activity          (ActivityRoleAssignment, RACI level)
Activity  * ─── * Activity          (Activity.flow "Connects To", directed)
Activity  1 ─── * Subtask           (embedded)
Role      1 ─── * Subtask           (Subtask.ownerRoleId, nullable)
Role      1 ─── * FiveSTask         (FiveSTask.ownerRoleId, nullable)
Activity  1 ─── * FiveSTask         (FiveSTask.sourceActivityId, optional)
Subtask   1 ─── * FiveSTask         (FiveSTask.sourceSubtaskId, optional)
```

Flow links are directed and may point to a later lane (downstream), an
earlier lane (back-link: rework/returns), or within the same lane;
branching (several outgoing) and cycles are allowed by the model. The
flow map and its analysis (independent / starting / end activities,
complex handoffs, circular dependencies, critical operational path)
are documented in `docs/FLOW_MAP.md`; independent activities are
informational, never flagged as problems.
Self-links and duplicate links are stripped by `sanitizeState` on
load/import and prevented in the editor; dangling targets (deleted
activity IDs) are dropped by integrity repair (M1, B-04 fixed).

## Invariants: intended vs enforced

| Invariant                                        | Enforced?                                                                                            | Where                                         |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| IDs unique per entity kind                       | Yes since M1: duplicates detected and re-IDed on load/import (first keeps the ID)                    | `integrity.ts`                                |
| Activity → existing lane                         | Yes since M1: dangling `typeId` moves to first lane; with no lanes a "Recovered lane" is created     | `integrity.ts`                                |
| Activity → existing roles                        | Yes since M1: unknown/duplicate assignments dropped on load/import                                   | `integrity.ts`                                |
| Flow → existing activities, no self/duplicate    | Yes since M1: self/duplicate/dangling links dropped                                                  | `integrity.ts`, `storage.ts`                  |
| Subtask owner → existing role                    | Yes since M1: unknown owners cleared                                                                 | `integrity.ts`                                |
| 5S owner/source → existing role/activity/subtask | Yes since M1: cross-repair on load/import/restore; unknown owners cleared, dangling sources unlinked | `integrity.ts`                                |
| Metric ranges, enum values, non-blank names      | Yes, via sanitize + form validation                                                                  | `validation.ts`, `storage.ts`, `5sService.ts` |
| Exactly one Accountable per activity             | Warned since M2 (editor + Setup unassigned view; not a save blocker)                                 | `domain.ts` `raciIssues`                      |
| Subtask title non-blank                          | Yes since M2 in the editor; sanitize fallback for imports                                            | `validation.ts`                               |
| Metric totals never mix periods                  | Yes since M2: grouped by measurement period; period load only from frequency-tracked activities      | `domain.ts` `metricTotalsByPeriod`            |

## Deletion semantics (centralized in M1, `deletions.ts`)

| Delete    | Confirm dialog                | Relations cleaned                                                                                     |
| --------- | ----------------------------- | ----------------------------------------------------------------------------------------------------- |
| Lane      | Yes, with impact counts       | Activities in the lane removed; flow links from survivors cleaned; sourced 5S tasks kept but unlinked |
| Activity  | Yes, with impact counts       | Incoming flow links cleaned; sourced 5S tasks unlinked                                                |
| Role      | Yes, with impact counts       | Activity assignments removed; subtask owners and 5S owners cleared                                    |
| Subtask   | Yes if titled, with 5S impact | Sourced 5S tasks unlinked (also when removed via editor draft + save)                                 |
| 5S task   | Yes                           | — (leaf)                                                                                              |
| Reset all | Yes                           | Planner + legacy + 5S keys and backups removed; theme kept (intentional)                              |

While the 5S board is in recovery, planner deletions skip 5S cleanup with
an explicit warning so the preserved 5S payload is never overwritten.

## Startup context & value model (M11, schema v6)

### StartupProfile (`types.ts`, embedded in AppState)

`name`, `logoDataUrl` (image data URL, capped by `LOGO_LIMITS`, or
null), `industry` (template ID or `""`), `businessModel` (free text),
`stage`, `foundingDate` (ISO date or `""`), `description`, `vision`,
`mission`, `valueProposition`, and `objectives[]`
(`{id, title, description}`). All optional; pre-v6 data migrates to
the empty profile.

### CustomerSegment / Product / CustomerOutcome / ProductPillar / Kpi

```text
CustomerSegment * ─── * Product          (Product.segmentIds)
Product         1 ─── * CustomerOutcome  (CustomerOutcome.productId)
CustomerSegment 1 ─── * CustomerOutcome  (CustomerOutcome.segmentId, nullable)
CustomerOutcome 1 ─── * ProductPillar    (ProductPillar.outcomeId)
Activity        * ─── * CustomerOutcome  (Activity.customerOutcomeIds)
Activity        * ─── * ProductPillar    (Activity.productPillarIds)
Product         1 ─── * Kpi              (Kpi.productId, nullable = startup-wide)
```

The chain reads Product/Service -> Value Proposition (on the product)
-> Customer Outcome -> Product Pillar -> Activities. Reverse views
(activities for a product/outcome/pillar, coverage gaps) are derived
in `value-model.ts`, never stored. `ProductPillar` is distinct from
the legacy planning pillars (`AppState.pillars`, selected labels).

Deletion: product -> outcomes + pillars removed, activities unlinked,
KPIs become startup-wide; outcome -> pillars removed, activities
unlinked; pillar/segment -> references cleaned. Integrity repair
drops orphan outcomes/pillars and dangling activity links, clears
missing segment/KPI-product references, and re-IDs duplicates.

### Industry templates (`industry-templates.ts`)

Data-only suggestions per industry (processes, roles, activities,
KPIs). `applyIndustryTemplate` adds only user-selected items not
already present (name match, case-insensitive), creates a selected
activity's lane if needed, optionally sets profile industry/business
model (never overwriting a user-written model), and never removes or
renames anything. Idempotent.

## Core domain model relations (roadmap target)

Implemented today: Startup (profile + M12 multi-startup registry, isolated workspaces, encrypted document vault),
Product, Customer Segment, Product Pillar, Activity, Role, KPI, 5S
improvement tasks. Planned entities and their relations land per
milestone: Task + Execution Record (M14), Contact (M15), Improvement
Action (M16, delivered), Historical Snapshot / audit events (M17, delivered), Roadmap
initiatives/milestones/expected outcomes (M18, delivered), Calendar as a view over dated sources + standalone events (M19, delivered). Each new
entity stores its relations once, on the child, with deletion
semantics documented here when it lands.

## Startup registry & document vault (M12)

`StartupRecord {id, name, createdAt, updatedAt}` in the registry
index; each startup owns one planner document, one 5S board, and one
vault. Registry name mirrors `profile.name` when set. Vault entities
(`VaultMeta`, `VaultFileRecord`) hold only wrapped keys and
ciphertext; file metadata exists in plaintext only while unlocked
(`docs/SECURITY_MODEL.md`). Deleting a startup deletes its documents,
backups, and vault after explicit confirmation; deleting the last
startup creates a fresh empty one.

## Activity & role documentation (M13, schema v7)

Activities gain `objective`, `productIds[]`, `sopIds[]`, and
`flowSteps[]` (start/action/decision/handoff/end nodes with
responsible role, inputs/outputs, dependency activities). Roles gain
central documentation fields (purpose, responsibilities, skills,
authority, `reportsToRoleId`, `kpiIds[]`, `sopIds[]`,
`manualDescription`); related activities/inputs/outputs/handoffs and
the generated description are derived in `documentation.ts`, never
stored. `AppState.sops[]` holds minimal SOP records linked from
activities and roles. See `docs/ACTIVITY_MODEL.md` and
`docs/ROLE_MODEL.md`.

## Operational tasks & execution (M14, schema v8)

`AppState.tasks[]` (general tasks, independent of 5S),
`AppState.executions[]` (actual activity runs; planning definition
never overwritten by actuals), and `AppState.routines[]`
(daily/weekly routines) live in the planner document of one startup.
Relations are IDs stored once on the child; `contactId` (M15) and
`roadmapItemId` (M18) are validated references. See `docs/TASK_MODEL.md`.

## Improvement Actions (M16, schema v10)

`AppState.improvements[]` holds continuous-improvement actions
independent of the 5S board document (no auto-sync either way).
Source relations (activity/execution/waste) are stored once on the
action with name snapshots, so deleting a source preserves the
improvement history. Before/after metric snapshots make improvement
measurable against captured values, never rewritten current ones.
See `docs/FIVE_S.md`.

## Operational history (M17, schema v11)

`AppState.auditEvents[]` + `AppState.snapshots[]`: audit events are
produced by diffing planner state at the central commit paths;
execution records stay separate actuals merged only in derived
timeline/activity-history views. Snapshots are immutable deep
copies (activity documentation/flow/roles, SOP, role, operating
model) that can be viewed and restored; history is never deleted
or rewound by entity deletion or undo. See `docs/HISTORY_MODEL.md`.

## Contacts & relationships (M15, schema v9)

`AppState.contacts[]` holds people/organizations as local data (not
accounts), classified by type, with interaction history and links to
roles held, activities, products, and companies. Role definitions
stay separate from holders. See `docs/CONTACT_MODEL.md`.

## Live Roadmap (M18, schema v12)

`AppState.roadmapInitiatives[]` + `roadmapMilestones[]` +
`expectedOutcomes[]`: initiatives link objectives/pillars/products/
activities/improvements, milestones link activities/improvements and
dependency milestones, tasks link via `task.roadmapItemId`, expected
outcomes carry target vs recorded actual. Progress and status are
derived from the linked records by the user-chosen measurement rule
— never stored copies. See `docs/ROADMAP_MODEL.md`.

## Unified Calendar (M19, schema v13)

`AppState.calendarEvents[]` holds standalone events only; every
other calendar entry derives from its source record (task,
execution/handoff, activity, improvement, 5S task, routine,
contact, roadmap, SOP, startup). Rescheduling edits the source.
See `docs/CALENDAR_MODEL.md`.

## Operational Intelligence (M20, schema v14)

No new entity: `improvement.rootCause` links a problem to its
recorded cause, and every metric (health score, activity health,
task/execution/role/bottleneck/5S/roadmap analytics, trends,
historical comparison, root-cause groups) derives from the
entities above on read. Missing data yields unavailable metrics,
never invented values. See `docs/REPORTING.md`.
