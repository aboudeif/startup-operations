# Startup Operations v1.1.0 — Release Notes

Stable release completing the Master Stabilization & Development Plan
(M0–M9, plan Phases 0–10; see `docs/STABILIZATION_PLAN.md`). The product
scope is unchanged — a local-first value chain planner with RACI roles,
subtasks/handoff documentation, operations flow map, bottleneck
detection and reports, Lean waste analysis, 5S management, and local
backup — with no backend, accounts, AI, collaboration, or financial
features added. Web and desktop run the exact same app; data stays in
local storage on your device.

## Highlights since v1.0.0

- **Data integrity & recovery (M1)** — versioned storage envelope
  (schema v5) with lossless migration from v1.0.0 raw data and every
  intermediate schema; corrupt or newer-schema data is preserved with a
  recovery flow (restore backup / export damaged data / start fresh)
  instead of being silently overwritten; referential-integrity
  validation and repair on load/import/restore; centralized deletions
  that clean all relations including 5S links, with impact warnings;
  storage quota/save failures reported, never masked by success
  messages.
- **Domain model (M2)** — activity purpose/trigger/inputs/outputs/
  expected outcome/execution steps; subtask expected output, required
  titles, completion percentage; RACI warnings (missing/multiple
  Accountable, missing Responsible) and role distribution; metric
  definitions with expected time, frequency, measurement period, and
  selectable currency (EGP default); totals never sum unlike periods.
- **Bottlenecks & reports (M3)** — independent bottleneck engine with
  reason/severity/metric/threshold/baseline and suggested investigation
  per finding; baseline-aware time detection (expected duration, then
  lane median — never a global average) with user-defined thresholds;
  manual risk separated from detected bottlenecks; actual vs expected;
  operational health/risk summaries; role load; waste frequency;
  handoff readiness score with its formula shown to the user.
- **Flow map (M4)** — barycenter layout, two-line labels, separated
  reciprocal/parallel edges, relationship types (downstream / back-link
  / same-lane) with legend and labels, independent-activity marking,
  click-to-inspect with incoming/outgoing highlight and related
  navigation, zoom/fit/pan, touch and keyboard support, and flow
  analysis (starting/end points, branching, complex handoffs, circular
  dependencies, critical operational path).
- **5S reliability (M5)** — completion timestamps and 8-week trend,
  duplicate-proof moves, Move-to menu (touch/keyboard) alongside drag &
  drop, always-visible edit/delete, edit validation, overdue/due-today
  badges, priority/owner/source badges, documented sync rules
  (provenance only), overdue/priority/trend/section reporting in the 5S
  tab and Reports, report block in the JSON export.
- **Mobile UX & accessibility (M6)** — Undo for deletions (toast or
  Ctrl/Cmd+Z), save-state indicator, stacked lanes and unified header
  actions on phones, 40–44px touch targets, empty states with next
  steps, skip link, labelled fields, focus return, visible focus
  (including flow nodes), status as text, reduced motion, WCAG AA
  contrast in both themes.
- **Storage & desktop reliability (M7)** — storage service abstraction
  (components never touch localStorage directly); dated full-workspace
  backup, full-workspace export, and validated restore with
  schema-compatibility checks, summary confirmation, preservation of
  replaced data, and undo; storage usage shown; Tauri Content Security
  Policy set and frontend granted no Tauri permissions.
- **Quality engineering (M8)** — 168 unit/integration tests (including
  migration v1–v5 and the seven cross-module integration scenarios), 14
  Playwright E2E tests against the desktop SPA bundle including axe-core
  accessibility scans (zero critical/serious violations), CI jobs for
  typecheck/lint/tests/builds, E2E + accessibility, and dependency audit
  (`npm audit` clean). Bug register B-01–B-25 all fixed; no P0/P1 open.
- **Documentation (M9)** — README and user guide reflecting actual
  behavior, fresh desktop/mobile screenshots, domain model, storage
  schema and migration strategy, bottleneck rules, handoff formula,
  backup/restore guide, reviewed CONTRIBUTING/SECURITY.

## Upgrading from v1.0.0

- **Desktop:** install v1.1.0 over v1.0.0 — same app identifier, so your
  data persists, and stored v1.0.0 data migrates automatically and
  losslessly on first load.
- **Web:** the live deployment at https://startup.opensaashub.com/ is
  updated separately by the maintainer; when it serves v1.1.0, existing
  browser data on that origin migrates the same way.
- Either way, download a backup first (Setup → Backup & portability →
  Download backup). Data written by v1.1.0 opened in v1.0.0 is preserved
  untouched with an update message — it is never downgraded.

## Downloads

Windows `.exe` setup and `.msi`, macOS universal `.dmg` and `.tar.gz`,
Linux `.AppImage`, `.deb`, and `.rpm`, plus `SHA256SUMS.txt` — verify
your download against it.

**Unsigned builds:** installers are not code-signed. On Windows,
SmartScreen may ask — choose **More info → Run anyway**. On macOS, if
Gatekeeper blocks the app, right-click it and choose **Open**, or run
`xattr -dr com.apple.quarantine "/Applications/Startup Operations.app"`.

## Known limitations

- Installers are unsigned (above); there is no auto-updater.
- Web and desktop data are independent copies; move data with a backup
  file. There is no sync, account, or backend by design.
- The static SPA shell logs a React hydration-mismatch error (#418) in
  the browser console on load and regenerates the tree on the client
  (bug register B-26, P3). The app renders and behaves correctly; no
  data is affected.
- Native installer behaviour on real Windows/macOS/Linux machines,
  iOS Safari, and OS-level update persistence are human-verified by the
  maintainer; CI verifies the web build, desktop bundle, E2E, and the
  installer builds themselves.

## Release criteria (plan Phase 10)

Verified item by item for this release: no open P0/P1 bugs; no data
loss in the tested scenarios (corruption, migration, import, restore,
quota, deletion); migration v1–v5 lossless; all domain references
integrity-checked; bottleneck reports explain their findings; flow map
works on desktop and mobile viewports; 5S works with mouse, touch
(Move-to), and keyboard; web and desktop builds succeed; E2E and axe
pass; documentation updated. Details in `docs/TESTING.md` and
`docs/BUG_REGISTER.md`.
