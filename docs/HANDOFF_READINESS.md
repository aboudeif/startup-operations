# Handoff Readiness — Startup Operations

Implemented in M3 (stabilization Phase 4). Code:
`handoffReadiness()` / `handoffSummary()` in
`src/features/startup-planner/analytics.ts`; weights:
`HANDOFF_WEIGHTS` in `src/config/app-config.ts`. The formula below is
shown verbatim to the user in Reports — the score is never a black box.

## Formula (100 points per activity)

| Criterion | Points | Earned when |
| --- | ---: | --- |
| Accountable owner | 20 | Exactly one Accountable role. Several Accountable roles earn half (10) — ownership is ambiguous. None earns 0. |
| Responsible executor | 15 | At least one Responsible role. |
| Purpose / description | 15 | The purpose/description field is written. |
| Execution instructions | 20 | Execution steps are written, or at least one subtask has notes/instructions. |
| Expected outputs | 15 | Expected outcome or outputs are written. |
| Subtask documentation | 10 | Proportional: share of subtasks that have **both** an expected output and notes, × 10. No subtasks earns 0. |
| Status clarity | 5 | Risk status and subtask progress do not contradict: not (Critical while every subtask is done) and not (Healthy while subtasks exist but none has started). |

Score = sum of earned points, rounded. The workspace figure in Reports
and the health summary is the mean of activity scores. Activities are
listed lowest-first with the criteria they are missing (any criterion
earning less than its full weight), so the next documentation step is
obvious.

## Why not just "has an owner and a subtask"

The pre-M3 coverage metric counted an activity as handoff-ready with an
accountable owner and one subtask, even if nothing was written down.
Readiness now requires the actual handoff material: who owns it, who
executes it, why it exists, how to execute it, what it must produce, and
documented steps — matching the activity model added in M2.
