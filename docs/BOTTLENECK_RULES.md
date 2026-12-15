# Bottleneck Rules — Startup Operations

Implemented in M3 (stabilization Phase 4). Engine:
`src/features/startup-planner/bottleneck.ts` (React-free); analytics:
`src/features/startup-planner/analytics.ts`; defaults and limits:
`BOTTLENECK_THRESHOLDS` / `BOTTLENECK_SETTING_LIMITS` in
`src/config/app-config.ts`. Reports only renders engine findings.

## Finding shape

Every finding returns: `activityId`, `rule`, `source`
(`manual` | `detected`), `severity` (`high` | `medium`), `metricValue`,
`threshold`, and — for time findings — `baseline` and `baselineValue`.
Reports shows, per finding, the reason (measured value vs threshold), the
activity's **own** efficiency (never an average badge, bug B-12), the
severity, and a suggested investigation.

## Manual risk vs detected bottlenecks

The red/yellow/green status is the user's judgement. It is reported in its
own "Operational risk summary — Manual risk status" section and is never
merged into the detected list. The engine still emits it as a
`critical-status` finding with `source: "manual"` so counts stay honest.

## Rules

| Rule | Source | Condition | Severity |
| --- | --- | --- | --- |
| `critical-status` | manual | `warning === "red"` | high |
| `low-efficiency` | detected | `efficiency < lowEfficiencyPercent` (default 50, user-settable) | high below half the threshold, else medium |
| `high-execution-time` | detected | actual time above baseline × `highTimeFactor` (default 1.5, user-settable), or above the optional absolute ceiling | high above 2× the threshold, else medium |
| `missing-accountable` | detected | no Accountable role assignment | medium |

## Baseline-aware time comparison

Unlike activities are never compared against a global average (the pre-M3
rule did exactly that). The baseline for an activity is, in priority
order:

1. **Expected duration** — the activity's own `metrics.expectedTime`,
   when set and > 0.
2. **Lane median** — median actual time of the other activities in the
   same lane, only when at least `minLanePeers` (2) peers exist.
3. **No baseline** — no time finding. A lone long activity is not flagged
   for being unlike activities in other lanes.

Independently, a user-defined **absolute ceiling**
(`absoluteTimeHours`, hours per run, off by default) flags any activity
above it. An activity can therefore have two time findings (baseline and
absolute); both state their baseline.

## User-defined thresholds

Setup → Workspace settings → Bottleneck thresholds:
`lowEfficiencyPercent` (0–100), `highTimeFactor` (≥ 1),
`absoluteTimeHours` (≥ 0 or empty = off). Persisted in
`settings.bottleneck` (schema v4); older data migrates to the defaults.
Values are clamped by `sanitizeBottleneckSettings` on edit and import.

## Reports built on the engine

Detected bottlenecks (reason + severity + investigation), manual risk
summary, actual vs expected time (only activities with an expected
duration), operational health summary, role load, waste frequency
(count + share of activities), handoff readiness
(`docs/HANDOFF_READINESS.md`), and per-period metric totals (M2).
