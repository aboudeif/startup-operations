# Testing — Startup Operations

Strategy: `docs/TESTING_STRATEGY.md`. This document describes the
suites, how to run them, and what CI enforces. The final
comprehensive verification ran at M20 (v2.0.0) — counts below.
The app is local-first: no test needs a backend, an account, or
network access (Playwright's browser download in CI aside).

## Suites

| Suite                   | Command                    | What it covers                                                                                                            |
| ----------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Unit                    | `npm test`                 | All Vitest tests beside the domain logic in `src/features/startup-planner/*.test.ts`                                      |
| Integration + migration | `npm run test:integration` | Cross-module scenarios (§4 contract + M8 seven) + schema migration chain (subset of the unit run, named separately in CI) |
| E2E + accessibility     | `npm run test:e2e`         | Playwright against the desktop SPA bundle, incl. axe-core scans and a mobile-viewport smoke test                          |

### Unit coverage by area

- **Storage / envelope** — `storage.test.ts`, `storage-envelope.test.ts`,
  `storage-service.test.ts`: sanitize, envelope classification
  (valid/corrupt/unsupported), quota failures, backup slots, import
  classification, large-workspace round-trip.
- **Data reliability (M10-D)** — `data-reliability.test.ts`: B-27
  backup-preservation failures never overwrite the original, B-28
  restore-transaction failure injection at every phase and per
  document plus interrupted-restore recovery, B-29 per-document save
  state. `e2e/hydration.spec.ts` guards B-26 (no page/console errors
  on load, empty/legacy/corrupt storage).
- **Migration** — `migration.test.ts`: every supported schema version
  (v1 raw, v2–v13 envelopes) loads losslessly into v14 with defaults
  filled in (incl. v13 improvement → unrecorded root cause); current
  schema round-trips exactly; newer schemas are unsupported, never
  mangled. See `docs/STORAGE_SCHEMA.md`.
- **Cross-module (§4)** — `cross-module.test.ts`: all twelve
  MASTER_ROADMAP §4 examples. **Intelligence (M20)** —
  `intelligence.test.ts`: health-score renormalization, no invented
  indicators, task/execution/role/improvement analytics, root-cause
  grouping/recurrence, periods/trends/historical comparison,
  dashboard aggregation.
- **Validation** — `validation.test.ts`: metric sanitizers, editor
  validation boundaries, blank-subtask blocking.
- **Domain rules / RACI** — `domain.test.ts`, `domain-rules.test.ts`,
  `integrity.test.ts`, `deletions.test.ts`, `undo.test.ts`: RACI
  warnings, role distribution, referential-integrity repair,
  centralized deletions, undo snapshots.
- **Flow relationships** — `flow-analysis.test.ts`,
  `flow-geometry.test.ts`: link classification, complex handoffs,
  cycles, critical path, node layout/edge geometry.
- **Bottleneck engine / handoff / reports** — `bottleneck.test.ts`,
  `analytics.test.ts`: detection rules and baselines, handoff
  readiness scoring, role load, waste frequency, operational health,
  actual-vs-expected. See `docs/BOTTLENECK_RULES.md`,
  `docs/HANDOFF_READINESS.md`.
- **5S** — `5sService.test.ts`, `five-s-report.test.ts`,
  `five-s-due.test.ts`: sanitize, duplicate-proof moves, due-date
  rules, reporting/trend. See `docs/FIVE_S.md`.
- **Helpers / contrast / fixture** — `helpers.test.ts`,
  `contrast.test.ts`, `fixtures/sample-workspace.test.ts`.

### Integration scenarios (`integration.test.ts`)

1. Create Lane → Activity → Assign Roles (persist + reload)
2. Activity → Connect → Flow Map data (analysis + layout)
3. Delete Lane → references clean (flow + 5S, reload)
4. Delete Role → assignments clean (activities, subtasks, 5S owners)
5. Import → Sanitize → Save → Reload (messy file repaired)
6. Corrupted Storage → Recovery (good backup stays restorable, B-20)
7. Planner Activity → 5S Task → Delete Source Activity (task kept,
   unlinked, still movable)

### E2E scenarios (`e2e/`, Playwright)

Runs against the **desktop SPA bundle** (`npm run build:desktop` →
`dist/client/index.html`, served by `scripts/serve-dist.mjs`), i.e.
the exact static app shipped in the Tauri build and on the web.
Selectors use accessible roles/labels. Every test starts from empty
localStorage in its own browser context.

1. Create workspace (default lanes/roles, persisted on reload)
2. Add lanes (and a role) in Setup
3. Add activities
4. Assign RACI
5. Subtasks (+ completion on the card)
6. Link activities (Connects To → flow map in Reports)
7. Reports (detected bottleneck + handoff readiness)
8. Create 5S tasks (free-text and from a planner activity)
9. Move 5S tasks between sections (Move-to menu)
10. Export backup → reset → restore from file
11. Corrupted-storage recovery UI (restore the good backup)
12. Mobile viewport smoke (Pixel 7: all tabs, no horizontal overflow)
13. Accessibility: axe-core (WCAG 2.0/2.1 A+AA) on Dashboard
    (empty + populated), Planner, Reports (incl. intelligence), 5S,
    Setup, and the activity editor — zero critical/serious
    violations is the gate; lesser findings are logged.
14. Dashboard landing + intelligence reports + realistic large
    workspace render (200 activities / 300 tasks / 300 executions)
    in `dashboard.spec.ts`; multi-startup isolation + vault,
    calendar, contacts, roadmap, tasks/executions, documentation,
    startup context, flow-map interactions, hydration.

First run locally: `npx playwright install chromium` (the pinned
`@playwright/test` version determines the browser revision).

## CI (`.github/workflows/ci.yml`)

- **check** — typecheck, lint, unit tests (incl. migration),
  integration + migration tests, web build + entry check, desktop
  bundle build + entry check.
- **e2e** — Playwright E2E + axe accessibility (Chromium installed
  with system deps); the HTML report is uploaded on failure.
- **audit** — `npm audit` with findings printed as PR annotations
  (`scripts/check-audit.mjs`); the job fails on high/critical
  vulnerabilities so they are fixed or explicitly triaged rather
  than silently shipped. Note: TanStack packages are pinned exact
  to the first patched releases that still support Vite 7 (newer
  TanStack requires Vite 8 — a separate migration), and
  `cross-spawn` is forced to ^8 via `overrides`.

## Final verification (M20, v2.0.0)

Local final pass: **359 unit tests (36 files)** including the
37-test integration/migration/cross-module subset, **42 Playwright
E2E tests** (desktop + mobile projects, axe zero critical/serious),
typecheck clean, lint 0 errors (7 pre-existing vendored-ui
warnings), Prettier clean on changed files, web build + desktop
bundle build with entry checks, dependency audit in CI (the local
VM audit endpoint is policy-blocked; CI is the audit evidence).
Areas verified: migration chain v1→v14, vault encryption/recovery,
multi-startup isolation, calendar-source sync, §4 cross-module
contract, data integrity/storage failure/backup-restore, drag &
drop, flow interactions, desktop external links/icons config,
responsive, large-workspace render. Human/device checks remain in
`docs/RELEASE_2.0.0.md`.

## Earlier verification (M8, re-verified for the v1.1.0 release in M9)

The M8 pass verified, locally and headlessly: 168 unit/integration
tests, 14 Playwright E2E tests (including axe scans with zero
critical/serious violations and a mobile-viewport smoke test),
typecheck, lint, web build, desktop bundle build, rendering with the
sample workspace and a large workspace (500 activities / 2,000
subtasks / 1,000 5S tasks), a Technical Requirements §6 audit of the
feature codebase, `npm audit` with zero findings, and the bug register
end state (B-01–B-25 fixed, no P0/P1 open; `docs/BUG_REGISTER.md`).
M9 re-ran the suites and builds for the v1.1.0 documentation/release
change and verified the desktop release assets against
`SHA256SUMS.txt`. Native Tauri installers on real operating systems
and real-device checks remain human verification (see
`docs/BACKUP_RESTORE.md` and `docs/RELEASE_1.1.0.md`).
