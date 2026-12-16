# Activity Model — Startup Operations (M13, schema v7)

An activity is one unit of operating work inside a lane. Since M13 its
documentation is organized in the editor into navigable sections, with
a fixed full-width bottom bar (Delete / Cancel / Save Changes always
reachable, never overlapping content, at every window size).

## Sections and fields

| Section              | Fields                                                                                                                                                                                                                                                          |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Overview             | Name, business lane, description/purpose, **objective** (v7), trigger, expected outcome                                                                                                                                                                         |
| Inputs & outputs     | Inputs consumed, outputs produced (one per line)                                                                                                                                                                                                                |
| Execution            | Execution-steps summary + subtasks (owner role, status, expected output, notes)                                                                                                                                                                                 |
| Metrics & risk       | Time/expected time/cost/efficiency/frequency/period, manual risk status, Lean waste tags                                                                                                                                                                        |
| Roles                | RACI assignments to central roles (see ROLE_MODEL.md); each role links to its central documentation — navigating there keeps the unsaved editor draft, and returning reopens the same draft                                                                     |
| Products & outcomes  | Related products/services directly (**`productIds`**, v7), customer outcomes, product pillars                                                                                                                                                                   |
| SOPs                 | Linked SOP records (**`sopIds`**, v7); create-and-link inline. SOPs are central records shared with roles (minimal title/purpose/steps until the SOP & Knowledge module)                                                                                        |
| Flow map             | The activity's own flow (**`flowSteps`**, v7): ordered start / action / decision / handoff / end steps, each with title, description, responsible role, inputs, outputs, and dependency activities                                                              |
| Dependencies & links | "Connects To" activity flow links (the Reports-page Flow Map), plus linked tasks & improvement actions: today exactly the real linked 5S tasks; general tasks (M14) and improvement actions (M16) join this list when those modules exist — nothing is invented |

## Activity Flow Map vs Operations Flow Map

Two levels, one data model: the **Operations Flow Map** (Reports page,
unchanged) shows activities connected across lanes via `activity.flow`.
The **Activity Flow Map** shows the steps _inside_ one activity via
`activity.flowSteps`, linked to the responsible central roles and to
dependency activities. Deleting an activity cleans both kinds of
incoming links; deleting a role clears it from flow steps.

## Integrity

`validateWorkspace` / `repairWorkspace` cover the v7 references:
duplicate SOP/flow-step IDs (re-IDed), dangling product/SOP links
(dropped), flow-step roles (cleared), self/dangling step dependencies
(dropped). Pre-v7 data migrates losslessly: objective `""`, links `[]`,
flow steps `[]`, SOPs `[]`.
