# Module Integration — Startup Operations

How modules connect without duplicating data (MASTER_ROADMAP §4).
Relations are stored once; every other view derives from them.

## Implemented relations

| From                   | To                                                          | Stored as                                                             | Shown in                                                          |
| ---------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Activity               | Lane                                                        | `activity.typeId`                                                     | Planner board, flow map                                           |
| Activity               | Roles (RACI)                                                | `activity.roles[]`                                                    | Editor, Setup, Reports                                            |
| Activity               | Activity (flow)                                             | `activity.flow[]`                                                     | Flow map, analysis                                                |
| 5S task                | Role / activity / subtask                                   | `ownerRoleId`, `sourceActivityId`, `sourceSubtaskId`                  | 5S board (unlinked, never deleted, when source goes)              |
| Product                | Customer segments                                           | `product.segmentIds[]`                                                | Products chain                                                    |
| Customer outcome       | Product (+ segment)                                         | `outcome.productId`, `segmentId`                                      | Products chain                                                    |
| Product pillar         | Customer outcome                                            | `pillar.outcomeId`                                                    | Products chain                                                    |
| Activity               | Customer outcomes / pillars                                 | `activity.customerOutcomeIds[]`, `productPillarIds[]`                 | Activity editor, Products coverage                                |
| KPI                    | Product (optional)                                          | `kpi.productId`                                                       | Products tab                                                      |
| Startup profile        | Industry template                                           | `profile.industry`                                                    | Startup tab, header identity                                      |
| Activity               | Products / SOPs (M13)                                       | `activity.productIds[]`, `sopIds[]`                                   | Editor Products & SOPs sections                                   |
| Activity               | Flow steps (M13)                                            | `activity.flowSteps[]` (role + dependency links)                      | Editor Flow map section, role handoffs                            |
| Role                   | KPIs / SOPs / reports-to                                    | `role.kpiIds[]`, `sopIds[]`, `reportsToRoleId`                        | Roles tab (central documentation)                                 |
| Role                   | Activities/IO/handoffs                                      | derived (RACI, subtasks, flow steps, flow links)                      | Roles tab; generated description with sources                     |
| Task (M14)             | Activity / product / role                                   | `task.activityId`, `productId`, `assignedRoleId`                      | Tasks tab views (By Activity / By Role / My Tasks)                |
| Task (M14)             | Task (dependencies)                                         | `task.dependencyTaskIds[]` (cycle-safe)                               | Task editor, blocked-by line                                      |
| Task (M14)             | Contact / roadmap item                                      | `task.contactId`, `roadmapItemId` (opaque until M15/M18)              | Stored now, linked by those modules                               |
| Execution (M14)        | Activity / task / role                                      | `execution.activityId` (+ name snapshot), `taskId`, `executorRoleId`  | Tasks tab actuals, planned-vs-actual                              |
| Routine (M14)          | Activity / role                                             | `routine.activityId`, `roleId`                                        | Tasks tab routines, reminders                                     |
| Contact (M15)          | Roles held / activities / products                          | `contact.roleIds[]`, `activityIds[]`, `productIds[]`                  | Contacts profile, Network Map                                     |
| Contact (M15)          | Organization / companies                                    | `contact.organizationContactId`, `relatedCompanyIds[]`                | Contacts profile, Network Map                                     |
| Task / Execution       | Contact (M15)                                               | `task.contactId`, `execution.executorContactId`                       | Task/execution editors, contact profile (derived)                 |
| Interaction (M15)      | Task / activity                                             | `interaction.taskId`, `activityId`                                    | Contact interaction history                                       |
| Improvement (M16)      | Activity / execution / waste                                | `sourceActivityId` (+ name snapshot), `sourceExecutionId`, `wasteKey` | 5S tab panel (source shown), activity editor Improvements section |
| Improvement (M16)      | 5S section (tracking label only)                            | `fiveSSection`                                                        | 5S tab; no sync with 5S board tasks                               |
| Audit event (M17)      | Activity / role / SOP / task / improvement / product        | `entityId` + name snapshot, `activityId` (historical, never cleared)  | History tab timeline, activity editor History section             |
| Snapshot (M17)         | Activity / SOP / role / operating model                     | `entityId`, `version`, immutable `data` copy                          | History tab snapshots (view/restore)                              |
| Execution (M17)        | History views (derived, not copied)                         | execution record itself                                               | Timeline, execution history, historical performance               |
| Initiative (M18)       | Objective / pillar / product / activity / improvement       | ID link lists on the initiative (never copies)                        | Roadmap tab alignment chain, objective rollups                    |
| Milestone (M18)        | Initiative, activities, improvements, dependency milestones | `initiativeId`, ID link lists, `dependencyMilestoneIds`               | Roadmap timeline, blocked/delayed status                          |
| Task (M18)             | Roadmap milestone / initiative                              | `task.roadmapItemId`                                                  | Roadmap progress; task editor selector                            |
| Expected outcome (M18) | Initiative / milestone / activities                         | `initiativeId`, `milestoneId`, `activityIds`                          | Roadmap attainment (actual/target)                                |
| Calendar entry (M19)   | Every dated source record                                   | derived on read, occurrence ID dedupe                                 | Calendar tab views/filters/reminders                              |
| Calendar event (M19)   | Activities / roles / contacts / products / milestone        | ID link lists on the event                                            | Calendar tab, ICS export                                          |

Deletion cascades are centralized (`deletions.ts`, `value-model.ts`)
and confirmed with impact warnings: deleting a parent cleans or
unlinks children, never leaves dangling references, and never deletes
unrelated work (activities survive product/outcome/pillar deletion;
KPIs become startup-wide).

| Improvement (M20) | Root cause (recorded text) | `improvement.rootCause` | Reports root-cause analysis (grouped, recurrence) |
| Dashboard/Reports (M20)| Every module above | derived on read, nothing stored | Health score, KPIs, intelligence reports |

## Cross-module contract (§4)

All twelve mandatory examples are explicit tests in
`cross-module.test.ts`: activity↔product/role/SOP; task from
activity in calendar; improvement from activity in 5S tracking;
contact↔role/activity with holder change editing the contact only;
execution updating history; flow change creating a snapshot;
activity update moving roadmap progress; milestone in calendar;
calendar date change updating the source task; startup-switching
isolation; performance from historical executions; deleting a linked
source without losing history or leaving orphans.
