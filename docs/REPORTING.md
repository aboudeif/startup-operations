# Operational Intelligence & Reporting — Startup Operations

M20 (Release G, v2.0.0). Local rule-based analytics over the current
startup's real records. **No AI** — intelligent recommendations and
agents belong to the future independent Startup Operations
Intelligence Studio (MASTER_ROADMAP §9). Code:
`src/features/startup-planner/intelligence.ts` (pure, React-free),
`components/dashboard-tab.tsx`, `components/intelligence-reports.tsx`.
Weights, periods, and limits live in `ANALYTICS` in
`src/config/app-config.ts` (Technical Requirements §6).

## Rules

1. **No invented indicators.** Every rate is `null` (shown as
   "Unavailable — no source data") when its denominator has no
   records. A missing component never counts as 0 and never gets a
   default value.
2. **Formulas are published.** The UI shows the formula, the period,
   and how many records each figure is based on. This document is the
   same formulas in writing.
3. **Derived, never stored.** Reports and the Dashboard compute from
   source records on every read (single source of truth). The only
   new stored field in M20 is `improvement.rootCause` (schema v14).
4. **One startup only.** Analytics read the active startup's
   workspace document; other startups are never read (isolation).

## Periods

Reports accept All time or the last 30/90/365 days
(`ANALYTICS.periodPresetsDays`). Status counts (open/overdue/blocked)
are the current snapshot; created/completed/execution counts respect
the selected period. Historical comparison contrasts the selected
bounded period with the equal-length period immediately before it.

## Operational health score

Weighted mean of the components that have data; missing components
are excluded and the remaining weights renormalize.

| Component            | Weight | Definition                                                 |
| -------------------- | ------ | ---------------------------------------------------------- |
| Activity health      | 25     | Mean per-activity health (below)                           |
| Task completion      | 20     | done ÷ (total − cancelled)                                 |
| Execution success    | 20     | success ÷ (success + partial + failed); cancelled excluded |
| Improvement progress | 10     | done ÷ (total − cancelled) improvement actions             |
| 5S completion        | 10     | completed ÷ total 5S tasks                                 |
| Roadmap progress     | 10     | Mean derived initiative progress (M18 rules)               |
| Handoff readiness    | 5      | Mean handoff score (docs/HANDOFF_READINESS.md)             |

With no component data the score itself is unavailable.

## Activity health

Per activity: risk status (green 100 / yellow 50 / red 0) × 30 +
self-assessed efficiency × 25 + handoff readiness × 25 + subtask
completion × 20, renormalized when the activity has no subtasks.
Bottleneck findings, open tasks, executions, and open improvements
are reported beside the score, not folded into it.

## Reports

- **Startup overview** — health score with every component, weight,
  and record count.
- **Activity health** — per-activity score and components, lowest
  first.
- **Task report** — status counts, completion, on-time rate
  (completed on/before due date among done tasks that had one),
  cycle time (created → completed days, average + median),
  created/completed in period.
- **Execution, cost & handoff analytics** — executions in period,
  success rate, cycle time (actual duration minutes, average +
  median), total/average actual cost, paired planned-vs-actual time
  and cost (only executions whose activity exists and that recorded
  a duration contribute to both sides), handoffs per execution and
  by target role, blockers recorded, process efficiency (simple
  mean and frequency-weighted mean over frequency-tracked
  activities).
- **Role workload** — activities, accountable/responsible counts,
  open subtasks, open/overdue tasks and share of open work,
  executions as executor, open improvements owned, contact holders.
  Counts only; no composite load index is invented.
- **Bottleneck indicators** — detected findings by rule/severity and
  activities affected (docs/BOTTLENECK_RULES.md), manual risk kept
  separate.
- **Lean waste / 5S** — waste frequency and 5S completion, overdue,
  priority, and trend reports (existing Reports cards) plus
  improvement progress below.
- **5S & improvement progress** — improvement completion, average
  days to complete, and measured effect: mean before/after metric
  deltas (time, cost, efficiency) over actions that captured both
  snapshots.
- **Root-cause analysis** — improvement actions grouped by their
  recorded `rootCause` (case/whitespace-normalized): recurrence
  count (recurring at ≥2), open/done, problems, affected activities
  and owner roles, corrective actions with status, measured effect,
  first/last seen. Actions without a recorded cause are counted
  separately; a cause is never guessed.
- **Roadmap progress** — initiatives/milestones by derived status,
  average initiative progress, delayed/blocked items, expected
  outcome progress.
- **Execution trends** — monthly buckets (last 6 months): tasks
  completed, executions, improvements completed, execution cost.
- **Historical comparison** — current period vs the previous
  equal-length period for tasks completed, executions, execution
  success %, execution cost, improvements completed.

## Dashboard

The landing tab (MASTER_ROADMAP §5): health score + KPIs first, then
actionable lists — upcoming calendar entries (next 14 days, from the
unified calendar collector), overdue tasks, activities needing
attention (at-risk/critical or with active work), bottlenecks — then
roadmap progress, improvement status, and recent history. Lists are
capped (`ANALYTICS.dashboardListLimit`) with View-all links to the
owning tab. The Flow Map itself stays on Reports (Abdullah's
2026-12-16 correction); the Dashboard links to it.

## Navigation information architecture (§5 review)

Tab order follows §5, mapped onto the established labels so existing
users keep their landmarks:

| §5 entry            | Tab           | Notes                                   |
| ------------------- | ------------- | --------------------------------------- |
| Dashboard           | Dashboard     | New in M20; landing tab                 |
| Startup Profile     | Startup       |                                         |
| Products & Strategy | Products      | Includes value model + KPIs             |
| Operations          | Planner       | Value-chain board (lanes)               |
| Activities          | Planner       | Activity cards + sectioned editor       |
| Roles               | Roles         | Central role documentation              |
| SOPs & Knowledge    | Roles         | SOP records live with roles/activities  |
| Tasks               | Tasks         | + executions + routines                 |
| Contacts & Network  | Contacts      | + Network Map                           |
| 5S & Improvements   | 5S Management | Board + Improvement Actions             |
| Roadmap             | Roadmap       |                                         |
| Calendar            | Calendar      |                                         |
| History             | History       |                                         |
| Reports             | Reports       | Flow Map + intelligence reports         |
| Documents & Storage | Documents     | Encrypted vault                         |
| Settings            | Setup         | Lanes/roles/pillars, backup, thresholds |
