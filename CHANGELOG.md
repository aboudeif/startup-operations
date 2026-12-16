# Changelog

All notable changes to Startup Operations are documented here. The
format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.0.0] - 2026-12-16

Release G of `docs/MASTER_ROADMAP.md` (M20), completing the roadmap
(M10–M20). Major bump for the completed workspace vision — plan,
execute, and see results in one local-first workspace. No breaking
change: storage schema v14 is additive (`improvement.rootCause`) and
data from every earlier version migrates losslessly.

### Added

- M20 Operational Intelligence & Reporting (storage schema v14):
  Dashboard landing tab (operational health score with published
  formula, KPIs, upcoming, overdue, activities needing attention,
  bottlenecks, roadmap progress, improvement status, recent
  history; Flow Map stays on Reports, linked from the Dashboard)
  and intelligence reports in Reports — startup overview, activity
  health, task completion/on-time/cycle time, execution success,
  paired planned-vs-actual time/cost, operational cost, handoff
  analytics, process efficiency, role workload, bottleneck
  indicators, 5S & improvement progress with measured before/after
  effect, root-cause analysis (recurrence, activities/roles,
  corrective actions, measured effect), roadmap progress, monthly
  trends, and historical period comparison. Local rule-based
  analytics only (no AI); no invented indicators — metrics without
  source data are unavailable, and every formula, period, and
  record count is shown. See `docs/REPORTING.md`.
- Root cause field on Improvement Actions (editor + list), grouped
  in Reports; pre-v14 actions migrate with an unrecorded cause.
- Navigation reordered to the roadmap §5 information architecture
  (Dashboard first, 5S & Improvements before Roadmap) with
  established labels kept.
- Final comprehensive verification: full unit + integration suite
  (incl. all twelve §4 cross-module examples and the v1→v14
  migration chain), Playwright E2E + axe, dependency audit,
  typecheck/lint/format, web + desktop builds. See
  `docs/TESTING_STRATEGY.md` and `docs/RELEASE_2.0.0.md`.

## [1.6.0] - 2026-12-16

Release F of `docs/MASTER_ROADMAP.md` (M18–M19). Minor bump: two new
modules (live roadmap, unified calendar) with additive storage
schemas v12–v13; existing data migrates automatically.

### Added

- M18 Live Roadmap & Business Alignment (storage schema v12):
  initiatives, milestones, and expected outcomes linking strategic
  objectives, product pillars, products, activities, tasks
  (`task.roadmapItemId`), and improvement actions. Progress and
  status are derived live from the linked records by the
  user-chosen measurement rule (weighted/tasks/activities/
  improvements/outcomes/manual-explicit); timeline, dependencies,
  planned-vs-actual variance, objective rollups, and M17 audit
  history per item. Links only — no copied state.
  See `docs/ROADMAP_MODEL.md`.
- M19 Unified Operational Calendar (storage schema v13): monthly/
  weekly/daily/agenda/timeline views over every module's source
  dates (tasks, executions/handoffs, activity execution/review,
  improvements, 5S, routines, contacts, roadmap, SOP reviews,
  startup) plus standalone events (meetings, handoffs, launches,
  performance reviews, startup events) with multi-links. Create
  event/task from the calendar, drag-drop rescheduling edits the
  source record, open original, overdue/upcoming, recurrence,
  local reminders, IANA time zones, module/role/contact filters,
  and `.ics` export as external-calendar readiness (no Google/
  Outlook dependency). See `docs/CALENDAR_MODEL.md`.

## [1.5.0] - 2026-12-16

Release E of `docs/MASTER_ROADMAP.md` (M16–M17). Minor bump: two new
modules (continuous improvement, operational history) with additive
storage schemas v10–v11; existing data migrates automatically.

### Added

- M16 5S & Continuous Improvement (storage schema v10): Improvement
  Actions created from an activity, execution, bottleneck finding,
  Lean waste, performance issue, or manually — source
  activity/problem/objective/proposed action/owner/priority/status/
  target date/actual completion/expected and actual impact, with
  before/after activity-metric snapshots and comparison. Tracked
  from the 5S tab (source shown) and the activity editor; the 5S
  board entity stays independent with no automatic sync, and
  deleting a source activity/execution/role preserves the
  improvement history. See `docs/FIVE_S.md`.
- M17 Operational History & Audit Trail (storage schema v11): audit
  events recorded by diffing planner state at the central commit
  paths (activity creation/documentation/flow/role/performance
  changes, role/SOP/operating-model/task/improvement/product/profile
  changes), immutable historical snapshots with view/restore of old
  documentation and flow versions, per-activity history, execution
  history (who/when/result/duration/problems/handoff receivers/
  status), a startup timeline (roadmap milestones placeholder-ready
  for M18), and historical performance (actual vs expected, trends,
  improvement results). Audit events and execution records stay
  separate; timestamps are unified ISO with local display; event
  source is recorded; duplicates dedupe and incomplete entries are
  kept flagged. Recorded identity is data, not authentication.
  See `docs/HISTORY_MODEL.md`.

## [1.4.0] - 2026-12-16

Release D of `docs/MASTER_ROADMAP.md` (M14–M15). Minor bump: two new
modules (tasks/execution, contacts) with additive storage schemas
v8–v9; existing data migrates automatically.

### Added

- M14 Operational Tasks & Execution (storage schema v8): general task
  module independent of 5S (status/priority/dates/assignee/related
  activity/product/dependencies/recurrence/attachments/checklist/
  comments; contact and roadmap links stored as IDs ready for
  M15/M18) with List/Board/Calendar/My Tasks/Overdue/Upcoming/
  By Activity/By Role/By Startup views; activity execution records
  (actual duration/cost/outcome/blockers/handoffs) kept separate from
  the activity definition with a planned-vs-actual comparison;
  daily/weekly routines with checklists and local reminders.
  See `docs/TASK_MODEL.md`.
- M15 Contacts & Relationships (storage schema v9): contacts CRUD
  with classification (customers/potential/suppliers/partners/
  investors/stakeholders/mentors/advisors/employees/contractors/
  professional/custom), person/organization kinds, profile with
  interaction history, linked activities/roles/tasks/products/
  companies, Network Map, and Role vs Contact separation (a contact
  can hold several roles; holder changes never edit the role).
  Contacts are local data, not user accounts. Task/execution contact
  links are now selectable and validated. See `docs/CONTACT_MODEL.md`.

## [1.3.0] - 2026-12-16

Release C of `docs/MASTER_ROADMAP.md` (M13).

### Added

- M13 Activity & Role Documentation (storage schema v7): activity
  editor reorganized into navigable sections (overview/objective/
  trigger/inputs/outputs/expected outcome/execution steps/subtasks/
  metrics/risk/roles/related products/customer outcomes/SOPs/flow
  map/dependencies/linked work) with a fixed full-width bottom bar —
  Save/Cancel always reachable, no overlap at any size. Central Role
  Documentation in a new Roles tab (purpose/responsibilities/skills/
  authority/reporting/KPIs/SOPs; related activities, inputs/outputs,
  and handoffs derived), automatic role description generated from
  responsibilities/RACI/subtasks/flow steps/handoffs/outputs with the
  source shown per line and the manual description preserved.
  Activity Flow Map (start/action/decision/handoff/end steps with
  responsible roles, inputs/outputs, dependencies) linked to the
  activity and roles; Operations Flow Map stays on Reports. Minimal
  central SOP records linked from activities and roles; linked 5S
  tasks shown in the activity (general tasks M14, improvement
  actions M16). Bidirectional activity <-> role navigation keeping
  the unsaved editor draft. Lossless migration; multi-startup
  isolation preserved.

## [1.2.0] - 2026-12-16

Release B of `docs/MASTER_ROADMAP.md` (M11 + M12).

### Added

- M11 Startup Context & Domain Model (storage schema v6): Startup
  Profile (name/logo/industry/business model/stage/founding date/
  description/vision/mission/value proposition/objectives), nine
  customizable Industry Templates (suggested processes/roles/
  activities/KPIs, additive and idempotent), and the Product & Value
  Model (Product/Service -> Value Proposition -> Customer Outcome ->
  Product Pillar -> Activities) with customer segments, KPIs, and
  activity -> customer-outcome/pillar linking. Older workspaces
  migrate losslessly.
- M12 Multi-Startup Workspace & Secure Storage: create/open/edit/
  delete (confirmed, data-loss warning)/switch startups with
  structural isolation (namespaced storage), per-startup
  backup/restore, and lossless migration from the single workspace.
  Internal secure document storage: per-startup AES-256-GCM vault in
  IndexedDB (business/financial/legal/contract/product/SOP/report
  files, encrypted metadata), master password + recovery code key
  management (PBKDF2-HMAC-SHA-256, wrapped data key, keys never
  stored unprotected), protected vault and workspace backups for
  device transfer, auto-lock, and a documented threat model
  (docs/SECURITY_MODEL.md).

## [1.1.2] - 2026-12-16

### Fixed

- Flow Map placement corrected per Abdullah: the map is back on the
  Reports page (its original page), at the top under the summary
  indicators, instead of the Planner page where M10 moved it. All
  M10 map improvements are kept (Ctrl/⌘+wheel zoom, Reset View vs
  Fit to Screen, in-map selected-node details, empty-space
  deselection, keyboard/pan). The Planner page is the lane board
  again, without the map.

## [1.1.1] - 2026-12-16

M10 Stabilization & Regression Recovery (Release A of
`docs/MASTER_ROADMAP.md`).

### Fixed

- Flow Map: plain wheel scrolls the page (Ctrl/⌘+wheel zooms), Reset
  View separated from Fit to Screen, selected-node details inside the
  map, empty-space click deselects, map moved to the top of the
  operations page under the global indicators.
- 5S UI regression vs the 2026-04-27 reference: board restored under
  the summary, columns no longer stretch to the longest list, task
  lists scroll internally, creation options collapsed, compact task
  cards, drag & drop state cleanup and drop-target highlight.
- Desktop: external links (LinkedIn/feedback) open in the default
  browser via tauri-plugin-opener; Windows ICO regenerated with
  classic DIB entries and explicit NSIS installer/uninstaller icons.
- B-26 React hydration mismatch #418 root-cause fixed (full prerender
  instead of masked SPA shell). B-27 backup preservation failures can
  no longer overwrite the original. B-28 workspace restore is
  transaction-like (staging + manifest + rollback). B-29 save status
  is per-document and never claims Saved after a failed document save.

## [1.1.0] - 2026-12-16

Stable release completing the Master Stabilization & Development Plan
(M0–M9; see `docs/STABILIZATION_PLAN.md` and `docs/RELEASE_1.1.0.md`).
Product scope unchanged and local-first: no backend, accounts, AI,
collaboration, or financial features. Stored v1.0.0 data migrates
automatically and losslessly (storage schema v5); desktop installers
remain unsigned.

### Added

- Documentation & stable release (M9): README rewritten to reflect
  actual behavior (recovery, undo, backup/restore, flow analysis, 5S
  reporting, desktop download, local-first model) with fresh
  desktop/mobile screenshots from the sample workspace
  (`docs/images/`); new `docs/USER_GUIDE.md` and
  `docs/RELEASE_1.1.0.md` (release notes + Phase 10 criteria);
  domain model, storage schema/migration, data flow, bottleneck rules,
  handoff formula, flow map, 5S, backup/restore, and testing docs
  verified against the code and corrected where stale;
  CONTRIBUTING/SECURITY reviewed (full check suite incl. E2E/audit,
  schema-migration rules, supported-version policy). Version bumped to
  1.1.0 in `package.json`, `src-tauri/tauri.conf.json`,
  `src-tauri/Cargo.toml`, and `APP_CONFIG.version`. A React
  hydration-mismatch console error from the static SPA shell was
  identified during screenshot verification and recorded as B-26 (P3,
  known limitation; the app regenerates on the client and behaves
  correctly).

- E2E & quality engineering (M8, the single final verification pass):
  unit coverage filled per area (storage, migration v1–v5, validation,
  domain/RACI, flow relationships, bottleneck engine, handoff
  readiness, 5S, reports calculations), seven cross-module integration
  scenarios, and a Playwright E2E suite against the desktop SPA bundle
  covering workspace creation, lanes, activities, RACI, subtasks,
  linking, reports, 5S creation/moves, backup export + restore,
  corrupted-storage recovery, and a mobile-viewport smoke test.
  Accessibility is checked with axe-core (zero critical/serious
  violations on every tab and the activity editor). CI gains E2E +
  accessibility and dependency-audit jobs (`npm audit`, failing on
  high/critical); integration and migration tests are named steps.
  See `docs/TESTING.md`.

- Storage & desktop reliability (M7): all persistence now goes through
  a storage service abstraction (load/save/import/export/backup/
  restore/migrate) — components no longer touch localStorage directly.
  Setup gains **Backup & portability**: download a dated full-workspace
  backup (planner + 5S + theme in one versioned envelope), export the
  full workspace, and restore from a backup with validation, schema
  compatibility checks, a summary confirmation, preservation of the
  replaced data, and undo. Approximate on-device storage usage is
  shown. The Tauri desktop app now ships a Content Security Policy
  (previously `null`) verified against the desktop bundle, and the
  frontend is granted no Tauri permissions. See
  `docs/BACKUP_RESTORE.md`. No backend; the app remains fully offline
  and local-first.

- Mobile UX & accessibility (M6): deleting an activity, 5S task, lane,
  or role now offers Undo (toast action and Ctrl/Cmd+Z) restoring the
  exact prior workspace, including flow links, assignments, and 5S
  references. A save-state indicator shows when data was saved on this
  device (and warns when saving fails or recovery is needed), with the
  local-first storage note. Navigation, lanes, the activity editor,
  Reports, Setup, the flow map, and 5S were reviewed at phone width:
  lanes stack without forced horizontal scrolling, header actions are
  unified (one Actions dialog below large screens), empty states offer
  a next step, and touch targets are at least 40–44px. Accessibility:
  skip link, labelled fields, focus return from dialogs, visible focus
  indicators (including flow-map nodes), `aria-pressed` toggles,
  progress-bar labels, a text alternative for the 5S chart, status as
  text rather than colour alone, reduced-motion support, and WCAG AA
  contrast fixes for the primary/destructive/success tokens in both
  themes. Remaining hardcoded UI strings moved to the central strings
  module.

- 5S reliability & UX (M5, schema v5): tasks carry a `completedAt`
  completion timestamp (legacy completed tasks migrate with their
  last-update time as the estimate), enabling an 8-week completion
  trend. Every task has a Move-to menu as the touch/keyboard
  alternative to drag & drop (kept), moves can never duplicate a
  task, edit/delete actions are always visible, and editing validates
  title/due date/owner/priority with in-place messages. Overdue and
  due-today tasks are badged with days overdue; priority, owner
  (including Unassigned), source activity/subtask, and completion
  date are shown. The 5S task ↔ activity subtask relationship is
  clarified in the tab and `docs/FIVE_S.md` (provenance only — no
  title/status/owner sync; deleting the source keeps and unlinks the
  task; deleting the owner role unassigns it). Reporting adds an
  overdue summary, priority distribution, completion trend, and
  section/overall progress in the 5S tab and Reports, and the JSON
  export now includes a report block while staying restorable as a
  board.

- Flow Map improvements (M4): nodes are distributed by neighbour
  barycenter with short columns centered, long names wrap to two
  lines, reciprocal/parallel connections are offset instead of
  overlapping, and relationship type (downstream / back-link /
  same-lane) is shown by line style, legend, and labels with clear
  arrowheads. Unconnected activities are marked independent (not a
  problem); branching and back-links to earlier lanes are supported.
  Clicking a node shows its details, highlights incoming/outgoing
  connections, and navigates to related activities; zoom in/out,
  fit-to-screen, pan, touch (drag/pinch), and keyboard navigation are
  supported. A React-free analysis module reports independent /
  no-incoming / no-outgoing activities, branching, complex handoffs
  (cross-lane owner changes, lane skips, back-links), circular
  dependencies, and the critical operational path by total execution
  time. See `docs/FLOW_MAP.md`.

- Bottleneck & reports accuracy (M3, schema v4): independent bottleneck
  engine with reason/severity/metric/threshold/baseline and suggested
  investigation per finding; manual risk status reported separately from
  detected bottlenecks; activity cards in Reports show the activity's own
  efficiency; high-execution-time detection is baseline-aware (expected
  duration, then lane median — never a global average) with user-defined
  thresholds in Setup; Reports add actual vs expected time, operational
  health and risk summaries, role load, waste frequency, and a handoff
  readiness score whose formula is shown to the user. See
  `docs/BOTTLENECK_RULES.md` and `docs/HANDOFF_READINESS.md`.
- Domain model & core operations (M2, schema v3): activities gain purpose,
  trigger, inputs, outputs, expected outcome, and execution-steps fields;
  subtasks gain expected output, required-title validation, and completion
  percentage on the card/editor; RACI warnings for missing/multiple
  Accountable and missing Responsible (Accountable vs Responsible explained
  in the editor), an activities-without-accountable-owner view, and role
  distribution in Setup; metric definitions (actual/expected time, cost,
  efficiency, frequency, measurement period) shown in the editor, with
  totals grouped by measurement period so unlike units are never summed;
  selectable workspace currency (EGP default, persisted in settings,
  relabels without converting). Pre-v3 data migrates losslessly with
  defaults. See `docs/DOMAIN_MODEL.md`.

- M0 baseline audit documentation (`docs/TECHNICAL_BASELINE.md`,
  `docs/DOMAIN_MODEL.md`, `docs/DATA_FLOW.md`, `docs/BUG_REGISTER.md`,
  `docs/STABILIZATION_PLAN.md`) and a realistic sample-workspace fixture
  with integrity tests.

### Fixed

- Recovery: a corrupt stored payload no longer overwrites an existing
  restorable backup, so "Restore backup" in the recovery panel works
  when a backup exists (B-20); restoring a workspace backup during
  recovery now preserves the damaged payload instead of the in-memory
  defaults (B-21). Accessibility defects found by axe-core — toast/badge/
  destructive text contrast below WCAG AA and activity-card
  label-in-name — are fixed (B-22), as are a zero-width 5S task title
  (B-23), clipped Reports KPI labels (B-24), and the critical/high
  dependency vulnerabilities found by the first `npm audit` (B-25;
  TanStack pinned to the first patched Vite-7-compatible releases).
  See `docs/BUG_REGISTER.md`.

- Data integrity and recovery (M1): stored/exported data now uses a
  versioned envelope (`schemaVersion`/`appVersion`/`exportedAt`/`data`)
  with lossless migration from the v1.0.0 raw format; corrupt or
  newer-schema data is preserved and offered a recovery flow (restore
  backup / export damaged data / start fresh) instead of being silently
  overwritten with defaults; referential-integrity validation and repair
  run on load and import; lane/activity/role/subtask deletion is
  centralized and cleans all relations including 5S links, with impact
  warnings; storage quota/save failures are reported and no longer
  accompanied by success messages. See `docs/STORAGE_SCHEMA.md`.

## [1.0.0] - 2026-12-15

First open-source release. The app itself was already written, working,
and published on the web as Startup Planner
(https://startup.opensaashub.com/); this release packages it under the
open-source project rules and fixes the issues found in review.

### Added

- Apache-2.0 license, professional README with screenshot, CONTRIBUTING
  and SECURITY policies.
- Tauri 2 desktop app for Windows, macOS, and Linux — same React UI
  bundled as a static SPA, fully offline, data in local storage.
  Installers are unsigned (Gatekeeper/SmartScreen notes in the README).
- Unit tests (Vitest) for storage sanitizing/validation, the 5S
  service, flow-map geometry, and the reports 5S summary; GitHub
  Actions CI (typecheck, lint, tests, web build, desktop bundle build)
  and a tag-driven desktop release workflow with SHA256SUMS.
- Centralized configuration (`src/config/app-config.ts`) and English UI
  strings (`src/config/i18n-en.ts`).
- 5S tasks can now be created as free text in every section (the
  planner-activity picker remains), and carry an owner role, priority
  (low/medium/high), and due date — in the UI, storage, and JSON export.
  Tasks saved by older versions load with safe defaults.
- Reports now show 5S completion (KPI plus per-section progress), even
  when no planner activities exist yet.

### Fixed

- Flow map links now follow the actual "Connects To" direction:
  leftward and same-lane links route around the nodes with the
  arrowhead at the target instead of drawing backwards.
- Reset uses an in-app confirmation dialog (native `confirm()` was
  silently suppressed in some browsers) and clears both the planner and
  5S data; it is reachable from the mobile Actions menu.
- Activity, 5S task, subtask, lane, and role deletions ask for
  confirmation in-app.
- Activity validation: name is required, time/cost must be finite and
  ≥ 0, efficiency must be 0–100 — with inline errors in the editor and
  clamping/repair of invalid imported or stored values.

### Changed

- Removed template branding and the external social-image URL from page
  metadata; standardized on npm (removed Bun lockfile/config).

### Unchanged

- All existing features: planner board, RACI roles and subtasks, flow
  connections and flow map, bottleneck/waste reports, 5S management,
  product pillars, import/export, dark mode, and the live web
  deployment.
