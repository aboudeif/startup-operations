# Startup Operations 2.0.0 — Release G (M20)

Operational Intelligence & Reporting completes the Master Roadmap
(M10–M20). The major version marks the completed workspace vision:
plan, execute, and see results in one local-first workspace.
**No breaking change** — stored data from every earlier version
(schema v1–v13) migrates losslessly to schema v14 on first load, and
installing over an older desktop version keeps your data (same app
identifier). Download a backup first anyway
(Setup → Backup & portability → Download backup).

## What's new

- **Dashboard** (new landing tab): operational health score with its
  published formula, KPIs, upcoming calendar entries, overdue tasks,
  activities needing attention, bottlenecks, roadmap progress,
  improvement status, and recent history — a clear hierarchy, not
  card clutter. The Flow Map stays on Reports; the Dashboard links
  to it.
- **Operational intelligence reports** (Reports tab): startup
  overview, activity health, task report, execution/cost/handoff
  analytics with paired planned-vs-actual, process efficiency, role
  workload, bottleneck indicators, 5S & improvement progress with
  measured before/after effect, root-cause analysis, roadmap
  progress, monthly execution trends, and historical period
  comparison (all time / 30 / 90 / 365 days).
- **Root cause on Improvement Actions**: record why a problem
  happens; Reports groups actions by cause with recurrence,
  affected activities/roles, corrective actions, and measured
  effect. Unrecorded causes are counted, never guessed.
- **Navigation** reordered to the roadmap §5 information
  architecture (Dashboard first; 5S & Improvements before Roadmap).
  Established tab labels are kept (Planner = Operations/Activities,
  Roles includes SOPs, Setup = Settings) — see `docs/REPORTING.md`.

Local rule-based analytics only: no AI, no invented indicators.
Every metric shows its formula, period, and record count; a metric
without source data is shown as unavailable.

## Verification

Final comprehensive verification (MASTER_ROADMAP §6/§10): full unit

- integration suite, Playwright E2E + axe accessibility, migration
  chain v1→v14, vault encryption, multi-startup isolation,
  calendar-source sync, all twelve §4 cross-module examples as tests,
  data-integrity/storage-failure/backup-restore, drag & drop, flow
  interactions, desktop external links/icons config, responsive,
  dependency audit, typecheck/lint/format, web + desktop builds, and
  a realistic large-workspace render. Counts are recorded in
  `docs/TESTING.md`.

## Human checks still open

Real-device checks automation cannot settle: Windows installer
icon/shortcut appearance and SmartScreen flow, macOS Gatekeeper
first-open, iOS Safari behaviour of the web app, and a by-eye
review of the Dashboard/Reports on a real workspace. Builds remain
unsigned.
