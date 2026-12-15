# Domain Model — Startup Operations

Entities and relations as implemented at v1.0.0 (M0 baseline; see
`docs/TECHNICAL_BASELINE.md`). Types live in
`src/features/startup-planner/types.ts` and `five-s-types.ts`. This document
describes the current model honestly, including where invariants are **not**
yet enforced — M1 (`docs/STABILIZATION_PLAN.md` Phase 1) adds enforcement.

## Workspace

The user's data is two documents stored under separate localStorage keys:

- **Planner** (`AppState`): lanes, roles, pillars, activities.
- **5S board** (`FiveSState`): five fixed sections of tasks.

There is no workspace entity, account, or backend. Cross-document references
exist only from 5S tasks into the planner (owner role, source activity,
source subtask).

## Entities

### ChainType — operating lane (`types.ts:40-44`)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | `uid()` or default `t1`…`t5` |
| `name` | string | Non-blank enforced on sanitize (fallback "New Lane") |
| `color` | string | Hex color from `PALETTE` or defaults |

Default lanes: Inbound Logistics, Operations, Outbound Logistics,
Marketing & Sales, Service (`constants.ts:115-121`).

### Role (`types.ts:46-50`)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | |
| `name` | string | Non-blank on sanitize (fallback "New Role") |
| `summary` | string | Free text, may be empty |

### Activity (`types.ts:27-38`) — the core entity

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | |
| `name` | string | Required in editor form; sanitize fallback "Untitled Activity" |
| `typeId` | string → ChainType.id | Exactly one lane; sanitize reassigns to first lane if dangling |
| `description` | string | Operating note (outcome/trigger/inputs, free text) |
| `warning` | `"green" \| "yellow" \| "red"` | Manual risk status: Healthy / At Risk / Critical |
| `wastes` | `WasteKey[]` | Subset of the 7 Lean wastes (transport, inventory, motion, waiting, overproduction, overprocessing, defects) |
| `metrics.time` | number ≥ 0 | Hours; default 1 (`METRIC_LIMITS`) |
| `metrics.cost` | number ≥ 0 | EGP (`CURRENCY_LABEL`); default 0 |
| `metrics.efficiency` | number 0–100 | Percent; default 80 |
| `flow` | string[] → Activity.id | "Connects To" outgoing links; order is insertion order |
| `roles` | `ActivityRoleAssignment[]` | RACI assignments, see below |
| `subtasks` | `Subtask[]` | Embedded, ordered |

### ActivityRoleAssignment (`types.ts:14-17`)

`{ roleId → Role.id, responsibility }` where responsibility is RACI:
`accountable` (owns outcome/final decision), `responsible` (executes),
`consulted` (advises), `informed` (visibility). Intended invariant: at most
one assignment per role per activity and ideally exactly one Accountable —
**neither is enforced at baseline** (bug register B-10). The editor UI
prevents duplicate role rows, but import/sanitize does not dedupe, and
multiple Accountables are allowed silently.

### Subtask (`types.ts:19-25`) — embedded in Activity

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | Unique within the activity in practice; referenced globally by 5S tasks, so it must be workspace-unique |
| `title` | string | Editor allows saving blank titles (B-09); sanitize fallback "Untitled Subtask" |
| `ownerRoleId` | string → Role.id, or null | |
| `status` | `"planned" \| "active" \| "done"` | |
| `notes` | string | SOP hints / instructions |

### Pillars (`AppState.pillars: string[]`)

Selected product-pillar labels from the fixed `ALL_PILLARS` catalogue
(`constants.ts:50-101`, 16 labels). Stored as plain strings, shown as header
badges. No IDs; duplicates are not prevented on import.

### FiveSTask (`five-s-types.ts:19-32`)

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | |
| `title` | string | Non-blank; sanitize drops blank-titled tasks |
| `completed` | boolean | |
| `createdAt` / `updatedAt` | ISO timestamp strings | |
| `ownerRoleId` | string → Role.id, or null | Planner role |
| `dueDate` | `YYYY-MM-DD` or null | Real calendar dates only (`sanitizeDueDate`) |
| `priority` | `"low" \| "medium" \| "high"` | Default medium |
| `sourceActivityId` | string → Activity.id, optional | Set when created from a planner activity |
| `sourceSubtaskId` | string → Subtask.id, optional | Only meaningful with `sourceActivityId` |

### FiveSState (`five-s-types.ts:34-40`)

Fixed sections `sort`, `setInOrder`, `shine`, `standardize`, `sustain`, each
an ordered `FiveSTask[]`. A task lives in exactly one section; moving is
remove + append (`moveFiveSTask`).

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

Flow links are directed and may point to a later lane, an earlier lane
(rework/returns), or within the same lane; cycles are allowed by the model.
Self-links and duplicate links are stripped by `sanitizeState` on
load/import and prevented in the editor, but dangling targets (deleted
activity IDs) survive sanitize (B-04).

## Invariants: intended vs enforced at baseline

| Invariant | Enforced at baseline? | Where |
| --- | --- | --- |
| IDs unique per entity kind | No (no checks anywhere) | B-04 |
| Activity → existing lane | Partially: sanitize reassigns dangling `typeId` to first lane; if there are **no** lanes it points at a non-existent default lane ID | `storage.ts:63-66` |
| Activity → existing roles | No: assignments with unknown `roleId` survive sanitize | `storage.ts:86-100` |
| Flow → existing activities, no self/duplicate | Self/duplicate stripped; dangling targets kept | `storage.ts:77-85` |
| Subtask owner → existing role | No | `storage.ts:105-108` |
| 5S owner/source → existing role/activity/subtask | No (5S sanitize has no planner context) | `5sService.ts:44-75` |
| Metric ranges, enum values, non-blank names | Yes, via sanitize + form validation | `validation.ts`, `storage.ts`, `5sService.ts` |
| Exactly one Accountable per activity | No (Reports flags zero Accountable as a gap) | B-10 |

## Deletion semantics at baseline

| Delete | Confirm dialog | Relations cleaned | Relations **not** cleaned |
| --- | --- | --- | --- |
| Lane | Yes | Activities in the lane removed | Flow links from surviving activities to removed ones; 5S tasks sourced from removed activities/subtasks (B-05) |
| Activity | Yes | Flow links pointing to it | 5S tasks sourced from it or its subtasks (B-06) |
| Role | Yes | Activity assignments, subtask owners | 5S task owners (B-07) |
| Subtask | Yes if titled | — | 5S tasks sourced from it (B-08) |
| 5S task | Yes | — (leaf) | — |
| Reset all | Yes | Planner + legacy + 5S keys removed | Theme kept (intentional) |

M1 centralizes these operations so every relation above is cleaned and the
confirmations state what else will be affected.
