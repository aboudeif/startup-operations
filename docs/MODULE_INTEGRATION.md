# Module Integration — Startup Operations

How modules connect without duplicating data (MASTER_ROADMAP §4).
Relations are stored once; every other view derives from them.

## Implemented relations

| From             | To                          | Stored as                                             | Shown in                                             |
| ---------------- | --------------------------- | ----------------------------------------------------- | ---------------------------------------------------- |
| Activity         | Lane                        | `activity.typeId`                                     | Planner board, flow map                              |
| Activity         | Roles (RACI)                | `activity.roles[]`                                    | Editor, Setup, Reports                               |
| Activity         | Activity (flow)             | `activity.flow[]`                                     | Flow map, analysis                                   |
| 5S task          | Role / activity / subtask   | `ownerRoleId`, `sourceActivityId`, `sourceSubtaskId`  | 5S board (unlinked, never deleted, when source goes) |
| Product          | Customer segments           | `product.segmentIds[]`                                | Products chain                                       |
| Customer outcome | Product (+ segment)         | `outcome.productId`, `segmentId`                      | Products chain                                       |
| Product pillar   | Customer outcome            | `pillar.outcomeId`                                    | Products chain                                       |
| Activity         | Customer outcomes / pillars | `activity.customerOutcomeIds[]`, `productPillarIds[]` | Activity editor, Products coverage                   |
| KPI              | Product (optional)          | `kpi.productId`                                       | Products tab                                         |
| Startup profile  | Industry template           | `profile.industry`                                    | Startup tab, header identity                         |

Deletion cascades are centralized (`deletions.ts`, `value-model.ts`)
and confirmed with impact warnings: deleting a parent cleans or
unlinks children, never leaves dangling references, and never deletes
unrelated work (activities survive product/outcome/pillar deletion;
KPIs become startup-wide).

## Planned integration (per roadmap)

Task <-> activity/calendar (M14/M19), contact <-> role (M15),
improvement action <-> activity/5S (M16), execution -> history
(M17), roadmap progress from activities/tasks (M18). Each lands with
the same rule: one stored relation, derived views, deletion semantics
documented here and in DOMAIN_MODEL.md.
