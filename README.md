# Startup Operations

A value chain management tool for startup planning: analyze activities
linked to roles, find bottlenecks, see the operations flow map, and run
5S management — with all data saved on your device.

**Live app:** https://startup.opensaashub.com/ (branded **Startup
Planner**) · **Version:** 2.0.0 · **User guide:**
[docs/USER_GUIDE.md](docs/USER_GUIDE.md)

![Startup Operations — planner board with operating lanes](docs/images/planner-desktop.png)

## What it does

Startup Operations helps a solo founder design how the business runs,
assign who owns what, and hand it off clearly. It combines a value
chain planner with operational discipline tools in one local-first app:

- **Multiple startups** — create, open, rename, delete (with a
  data-loss confirmation), and switch between isolated startup
  workspaces from the header; each has its own profile, products,
  planner, 5S board, documents, and backup/restore. Your existing
  workspace becomes your first startup automatically.
- **Secure documents** — an encrypted vault per startup for
  business, financial, legal, contract, product, SOP, and report
  files: AES-256-GCM with a master password and one-time recovery
  code, protected vault/workspace backups for device transfer, and
  auto-lock. See [docs/SECURITY_MODEL.md](docs/SECURITY_MODEL.md).
- **Startup profile & industry templates** — name, logo, industry,
  business model, stage, founding date, vision/mission, value
  proposition, and objectives; nine industry templates (SaaS,
  E-commerce, Marketplace, Software Agency, Manufacturing,
  Professional Services, Education, Media & Content, Other) suggest
  processes, roles, activities, and KPIs you add selectively —
  templates never overwrite your work.
- **Products & value model** — products/services with value
  propositions, customer segments, customer outcomes, and product
  pillars, linked to the activities that serve them, plus KPIs.
- **Planner (value chain board)** — organize activities into operating
  lanes (Inbound Logistics, Operations, Outbound Logistics, Marketing &
  Sales, and Service by default; fully editable in Setup). Each activity
  carries a purpose, trigger, inputs/outputs, expected outcome,
  execution steps, time/cost/efficiency metrics (actual and expected
  time, frequency, measurement period, selectable currency — EGP by
  default), a Healthy / At Risk / Critical status, and Lean waste tags
  (the seven wastes: Transport, Inventory, Motion, Waiting,
  Overproduction, Overprocessing, Defects).
- **Activity & role documentation** — sectioned activity editor
  (objective, inputs/outputs, execution, metrics, RACI, related
  products/outcomes, SOPs, an in-activity flow map, dependencies,
  linked 5S work) with a fixed save bar; a central Roles tab
  (purpose, responsibilities, skills, authority, reporting, KPIs,
  SOPs) with a generated role description showing its sources and a
  preserved manual description; bidirectional activity <-> role
  navigation. See [docs/ACTIVITY_MODEL.md](docs/ACTIVITY_MODEL.md) and
  [docs/ROLE_MODEL.md](docs/ROLE_MODEL.md).
- **Operational tasks & execution** — a general task module
  independent of 5S (status/priority/dates/assignee/related activity,
  product, and contact/dependencies/recurrence/attachments/checklist/
  comments) with List, Board, Calendar, My Tasks, Overdue, Upcoming,
  By Activity, By Role, and By Startup views; activity execution
  records (actual duration/cost/outcome/blockers/handoffs) kept
  separate from the activity definition with planned-vs-actual
  comparison; daily/weekly routines with local reminders. See
  [docs/TASK_MODEL.md](docs/TASK_MODEL.md).
- **Contacts & relationships** — customers, suppliers, partners,
  investors, mentors, team members, and custom types, as people or
  organizations, with profiles, interaction history, linked
  activities/roles/tasks/products/companies, and a Network Map.
  Contacts are local data, not user accounts; a contact can hold
  several roles and holder changes never edit the role. See
  [docs/CONTACT_MODEL.md](docs/CONTACT_MODEL.md).
- **Activity analysis linked to roles** — every activity gets a RACI
  assignment (Accountable, Responsible, Consulted, Informed) with
  warnings when ownership is missing or ambiguous, and documented
  subtasks (owner role, status, expected output, notes) with a
  completion percentage, so a future teammate can pick the work up with
  context.
- **Operations flow map** (top of the Reports page) — link activities with "Connects To" and see
  the whole chain across lanes, including back-links to earlier lanes.
  Click a node for details and incoming/outgoing highlighting; zoom,
  fit-to-screen, pan, touch, and keyboard navigation are supported.
  Flow analysis lists independent activities (informational, not a
  problem), starting/end points, branching, complex handoffs, circular
  dependencies, and the critical operational path.
- **Dashboard** — the landing tab: operational health score (formula
  shown), KPIs, upcoming events, overdue tasks, activities needing
  attention, bottlenecks, roadmap progress, improvement status, and
  recent history, all derived live from your records.
- **Operational intelligence** — local rule-based reports (no AI, no
  invented indicators): activity health, task completion/on-time/
  cycle time, execution success, paired planned-vs-actual time and
  cost, handoff analytics, process efficiency, role workload,
  improvement measured effect, root-cause analysis with recurrence,
  roadmap progress, trends, and historical period comparison. Every
  metric shows its formula, period, and record count; metrics
  without data are unavailable, never zero-filled. See
  [docs/REPORTING.md](docs/REPORTING.md).
- **Reports & bottlenecks** — KPI totals grouped by measurement period
  (unlike units are never summed), an independent bottleneck engine
  that explains each finding (rule, severity, measured value,
  threshold, baseline, suggested investigation) with baseline-aware
  time comparison and user-defined thresholds, manual risk status kept
  separate from detected bottlenecks, actual vs expected time,
  operational health and risk summaries, Lean waste frequency, role
  load, and a handoff readiness score whose formula is shown to you.
- **5S management** — Sort, Set in Order, Shine, Standardize, and
  Sustain boards. Add your own tasks or pull them from planner
  activities, give each an owner role, priority, and due date, and move
  tasks through the 5S cycle by drag & drop or the Move-to menu
  (touch/keyboard). Overdue badges, priority distribution, an 8-week
  completion trend, and section progress are reported in the 5S tab and
  in Reports.
- **Continuous improvement** — Improvement Actions created from an
  activity, execution, bottleneck, Lean waste, or performance issue
  (or manually), with problem/objective/proposed action, owner,
  priority, status, target date, expected vs actual impact, and
  before/after activity-metric snapshots. Tracked from the 5S tab
  (source shown) and the activity editor; independent of 5S tasks
  with no automatic sync, and deleting a source keeps the history.
- **Operational history** — an audit trail of important changes,
  execution history (who/when/result/duration/problems/handoff
  receivers), a startup timeline, historical performance (actual vs
  expected, trends, improvement results), and immutable snapshots of
  activity documentation/flow/roles, SOPs, roles, and the operating
  model that you can view and restore. Recorded names are data, not
  accounts. See [docs/HISTORY_MODEL.md](docs/HISTORY_MODEL.md).
- **Live roadmap** — initiatives and milestones linked to objectives,
  pillars, products, activities, tasks, improvements, and expected
  outcomes, with progress/status derived live from the real work,
  timeline, and planned-vs-actual tracking.
- **Unified calendar** — every module's dates in monthly/weekly/
  daily/agenda/timeline views; dragging an entry edits its source
  record, with recurrence, local reminders, time zones, and `.ics`
  export. No copies, no external calendar dependency.
- **Product pillars** — pick the value dimensions that matter to your
  customers (Functionality, Usability, Reliability, Performance, and
  more) and keep them visible in the header.
- **Data safety** — versioned storage with lossless migration from
  older versions (including v1.0.0 data), referential-integrity repair,
  a recovery flow that preserves corrupt or newer-schema data instead
  of overwriting it, save-failure (including quota) reporting, Undo
  for deletions (toast action or Ctrl/Cmd+Z), and a save-state
  indicator in the header.
- **Backup & portability** — Setup → Backup & portability downloads a
  dated full-workspace backup (planner + 5S + theme in one JSON file)
  and restores it with validation, schema-compatibility checks, a
  summary confirmation, preservation of the replaced data, and undo.
  Header Export/Import moves the planner document; the 5S board exports
  its own JSON report. See [docs/BACKUP_RESTORE.md](docs/BACKUP_RESTORE.md).
- **Accessible, mobile-friendly UI** — responsive layout (lanes stack
  on phones, unified Actions menu), keyboard navigation, labelled
  fields, visible focus, status as text (not colour alone), reduced
  motion, WCAG AA contrast, and dark mode.

Everything runs in your browser (or the desktop app): data is stored in
`localStorage` on your device, there is no account, no backend, and no
tracking. Web and desktop copies are independent — move data between
them with a backup file.

![Operations flow map with downstream and back-links](docs/images/flow-map-desktop.png)

More screenshots: [Reports](docs/images/reports-desktop.png) ·
[5S](docs/images/five-s-desktop.png) · [Setup](docs/images/setup-desktop.png) ·
[Planner on mobile](docs/images/planner-mobile.png) ·
[5S on mobile](docs/images/five-s-mobile.png)

> Screenshots predate the Dashboard and intelligence reports (v2.0.0)
> and show the earlier tab layout; they will be refreshed. The
> Planner, Flow Map, 5S, and Setup surfaces themselves are unchanged.

## Desktop app

Download the installer for your platform from the
[latest release](https://github.com/aboudeif/startup-operations/releases/latest):
Windows (`.exe` setup / `.msi`), macOS universal (`.dmg` / `.tar.gz`),
and Linux (`.AppImage` / `.deb` / `.rpm`). Verify downloads against
`SHA256SUMS.txt` in the same release.

The desktop build is a [Tauri 2](https://tauri.app) shell around the
exact same React app, bundled as a static SPA — it works fully offline,
with a Content Security Policy and no Tauri permissions granted to the
frontend. Installing a newer version over an older one keeps your data (same
app identifier); stored data from every earlier version migrates
automatically on first load.
Download a backup first anyway — it takes one click.

> **Unsigned builds:** installers are not code-signed yet. On macOS, if
> Gatekeeper blocks the app, right-click it and choose **Open**, or run
> `xattr -dr com.apple.quarantine "/Applications/Startup Operations.app"`.
> On Windows, SmartScreen may ask for confirmation — choose **More info
> → Run anyway**.

## Documentation

- [User guide](docs/USER_GUIDE.md) — how to use every tab and feature.
- [Backup, restore, and portability](docs/BACKUP_RESTORE.md)
- [Product vision](docs/PRODUCT_VISION.md) ·
  [Product requirements](docs/PRODUCT_REQUIREMENTS.md) ·
  [Master roadmap](docs/MASTER_ROADMAP.md)
- [Domain model](docs/DOMAIN_MODEL.md) ·
  [Architecture](docs/ARCHITECTURE.md) ·
  [Module integration](docs/MODULE_INTEGRATION.md)
- [Security model](docs/SECURITY_MODEL.md) ·
  [Storage schema, migration, and recovery](docs/STORAGE_SCHEMA.md) ·
  [Data flow](docs/DATA_FLOW.md) ·
  [Migration strategy](docs/MIGRATION_STRATEGY.md)
- [Bottleneck rules](docs/BOTTLENECK_RULES.md) ·
  [Handoff readiness formula](docs/HANDOFF_READINESS.md) ·
  [Flow map](docs/FLOW_MAP.md) · [5S management](docs/FIVE_S.md)
- [Reporting & intelligence](docs/REPORTING.md) ·
  [Testing strategy](docs/TESTING_STRATEGY.md) · [Testing](docs/TESTING.md) ·
  [Bug register](docs/BUG_REGISTER.md) ·
  [Stabilization plan](docs/STABILIZATION_PLAN.md) ·
  [Release notes](docs/RELEASE_NOTES.md)

## Tech stack

- [React 19](https://react.dev) + [TypeScript](https://www.typescriptlang.org)
  (strict)
- [TanStack Start / Router](https://tanstack.com/start) on
  [Vite 7](https://vite.dev) — static SPA for both the web deployment
  and the desktop bundle
- [Tailwind CSS 4](https://tailwindcss.com) +
  [shadcn/ui](https://ui.shadcn.com) (Radix primitives) +
  [Lucide](https://lucide.dev) icons
- [Tauri 2](https://tauri.app) for the desktop app
- [Vitest](https://vitest.dev) unit/integration tests and
  [Playwright](https://playwright.dev) E2E + axe accessibility tests

## Run locally

Requires Node 22+.

```bash
npm install
npm run dev        # web dev server
```

Other scripts:

```bash
npm run build            # production web build (dist/client)
npm run build:desktop    # static SPA bundle for Tauri (dist/client/index.html)
npm run desktop:dev      # Tauri desktop in dev mode (needs Rust toolchain)
npm run desktop:build    # Tauri installers for your platform
npm run typecheck        # tsc --noEmit
npm run lint             # eslint
npm test                 # vitest unit tests (incl. migration)
npm run test:integration # integration + migration scenarios
npm run test:e2e         # Playwright E2E + axe accessibility (desktop bundle)
```

## Project structure

- `src/config/app-config.ts` — centralized configuration: app name,
  version, URLs, storage keys/schema, thresholds, and layout constants.
- `src/config/i18n-en.ts` — English UI strings for the planner feature.
- `src/features/startup-planner/` — the planner, reports, flow map,
  setup, and 5S management feature. Domain logic (storage envelope,
  integrity, deletions, bottleneck engine, flow analysis, 5S reporting,
  undo) lives in React-free modules with unit tests beside them.
- `src/components/ui/` — vendored shadcn/ui components.
- `src-tauri/` — Tauri 2 desktop shell.
- `e2e/` — Playwright E2E + accessibility suite (see `docs/TESTING.md`).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Security reports:
[SECURITY.md](SECURITY.md). Release history: [CHANGELOG.md](CHANGELOG.md).

## License

[Apache-2.0](LICENSE) © Abdallah Aboudeif
