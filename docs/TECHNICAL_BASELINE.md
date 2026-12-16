# Technical Baseline — Startup Operations (M0)

Baseline audit for the stabilization plan (`docs/STABILIZATION_PLAN.md`, Phase 0).
Recorded 2026-12-16 against `main` at commit `87f86f69`, app version `1.0.0`
(`package.json`, `src/config/app-config.ts`, `src-tauri/tauri.conf.json`).
This document describes the state **before** M1 changes; it is a snapshot, not
living documentation. No behavior was changed in M0. For the current
v1.1.0 state see `docs/USER_GUIDE.md`, `docs/DOMAIN_MODEL.md`,
`docs/STORAGE_SCHEMA.md`, `docs/DATA_FLOW.md`, and
`docs/RELEASE_1.1.0.md`; the bug register records how each baseline
finding was resolved.

## Product and architecture snapshot

- Local-first single-page app: React 19 + TanStack Router/Start (SPA mode) +
  Vite 7 + Tailwind CSS 4 + shadcn/ui (Radix primitives in
  `src/components/ui/`, 46 files). No backend, no accounts, no network calls
  for core function; all user data lives in `localStorage`.
- Desktop: Tauri 2 (`src-tauri/`), identifier
  `com.aboudeif.startup-operations`, bundles the same SPA offline
  (`npm run build:desktop` → `dist/client/index.html` via
  `scripts/prepare-desktop.mjs`). CSP is `null` in `tauri.conf.json`
  (see bug register B-14).
- Web deployment config (do not break): `vercel.json` rewrites everything to
  `dist/client/index.html` (single route prerendered in full, B-26); `wrangler.jsonc` exists for the Cloudflare
  toolchain. Live site: https://startup.opensaashub.com/.
- Central config per Technical Requirements §6: `src/config/app-config.ts`
  (app metadata, storage keys, export filenames, metric limits, bottleneck
  thresholds, layout constants, currency label) and `src/config/i18n-en.ts`
  (UI strings). Some user-facing strings are still hardcoded in components
  (bug register B-15).

## Routes and components inventory

There is exactly one route. All "screens" are tabs inside it.

| Route / component | File | Notes |
| --- | --- | --- |
| Root shell, 404 | `src/routes/__root.tsx` (75 lines) | Head metadata from `APP_CONFIG`, stylesheet, favicon |
| `/` index | `src/routes/index.tsx` (17 lines) | Renders `StartupPlannerPage` |
| Router + error boundary | `src/router.tsx` (67 lines) | `DefaultErrorComponent` with retry |
| Page shell + tabs + import/export/reset/theme | `src/features/startup-planner/startup-planner-page.tsx` (488) | Owns planner `AppState`; lazy-loads modal, 5S, Reports, Setup |
| Planner board (lanes × activity cards) | `components/chain-tab.tsx` (185) | Add-activity inline form per lane |
| Activity card | `components/activity-card.tsx` (100) | Click opens the editor modal |
| Activity editor modal | `components/activity-modal.tsx` (557) | Name, description, metrics, warning, wastes, RACI, flow links, subtasks; delete activity/subtask confirms |
| Reports tab | `components/reports-tab.tsx` (378) | KPIs, bottlenecks, waste frequency, handoff coverage, flow map, 5S completion card; all calculations inline in the component |
| Flow map (SVG) | `components/flow-map.tsx` (224) + `flow-geometry.ts` (99) | Lane columns; edges from `activity.flow`; hover tooltip; geometry is a pure, tested module |
| 5S tab | `components/five-s/five-s-tab.tsx` (362) | Owns `FiveSState`; drag-and-drop between sections; charts |
| 5S section / task list / task item | `components/five-s/section-card.tsx` (237), `task-list.tsx` (53), `task-item.tsx` (256) | Free-text + from-activity task creation, owner/due date/priority editing, delete confirm |
| Setup tab | `components/setup-tab.tsx` (305) | Lanes, roles, product pillars; delete lane/role confirms |
| Confirm dialog | `components/confirm-dialog.tsx` (53) | In-app replacement for native `confirm()` |
| Shared bits | `components/shared.tsx` (77) | `EmptyState`, `SummaryPill`, `KpiCard` |

Domain/service modules (React-free): `types.ts`, `five-s-types.ts`,
`constants.ts` (defaults, labels, palette), `storage.ts` (planner
sanitize/load), `5sService.ts` (5S sanitize/load/save/create/update/move/
summarize/export), `validation.ts` (activity form validation, metric/name
sanitizers), `helpers.ts` (currency format, `uid`, primary-role helpers),
`flow-geometry.ts`.

## localStorage census (every read/write at baseline)

Keys are centralized in `STORAGE_KEYS` (`src/config/app-config.ts:29-34`):
`startup-planner-v2` (planner), legacy `value-chain-studio-v1`,
`startup-planner-5s-v1` (5S), `startup-planner-theme`.

| # | Operation | Location | Behavior at baseline |
| --- | --- | --- | --- |
| 1 | Read planner (+ legacy fallback) | `storage.ts:122-136` `loadState()` | Parse + `sanitizeState()`; **any error silently returns defaults** (B-01) |
| 2 | Write planner (autosave effect) | `startup-planner-page.tsx:97-99` | `JSON.stringify(state)` raw, no envelope, **no try/catch** — quota errors throw inside the effect (B-03) |
| 3 | Read theme | `startup-planner-page.tsx:90` | `"dark"` check |
| 4 | Write theme | `startup-planner-page.tsx:101-106` | On toggle after hydration |
| 5 | Remove planner + legacy + 5S (reset) | `startup-planner-page.tsx:147-155` | After confirm dialog; theme kept |
| 6 | Read 5S | `5sService.ts:87-96` `loadFiveSState()` | Parse + sanitize; **any error silently returns empty board** (B-01) |
| 7 | Write 5S (autosave effect) | `5sService.ts:98-101` via `five-s-tab.tsx:107-109` | Raw JSON, **no try/catch** (B-03) |
| 8 | Read 5S (Reports) | `reports-tab.tsx:61-63` | Read-only; reloads when `resetToken` changes |

No `sessionStorage`, IndexedDB, cookies, or Cache Storage usage in `src/`.
Export/import: planner export downloads raw `AppState` JSON
(`startup-planner-page.tsx:110-119`); import parses + sanitizes, replacing
state wholesale (`:121-133`). 5S export downloads the sanitized board
(`5sService.ts:188-200`); there is no 5S import. Stored/imported JSON has
**no schema version, app version, or timestamp** (B-02).

## CI workflows review

- `.github/workflows/ci.yml` — on push to `main` and on pull requests,
  `contents: read`, Node 22, `npm ci`, then typecheck, lint, unit tests,
  web build (+ asserts `dist/client/index.html` exists), desktop bundle
  build (+ asserts `dist/client/index.html` references `/assets/`).
  Gaps: no E2E, no accessibility checks, no dependency audit, no Tauri
  native compile (frontend bundle only), lint warnings do not fail.
- `.github/workflows/release.yml` — on `v*` tags / manual dispatch; builds
  unsigned Tauri installers (Windows, macOS universal, Ubuntu) via
  `tauri-apps/tauri-action`, publishes a GitHub Release and
  `SHA256SUMS.txt`. Ad-hoc signing only (no Apple Developer account);
  Windows unsigned (SmartScreen expected). `contents: write`.

## Local verification results (2026-12-16, this machine, Node 22)

| Check | Command | Result |
| --- | --- | --- |
| Unit tests | `npm test` | **16 passed** at baseline (3 files: `storage.test.ts` 5, `5sService.test.ts` 7, `flow-geometry.test.ts` 4); 20 passed after adding the fixture test in M0 |
| Typecheck | `npm run typecheck` | Pass, no errors |
| Lint | `npm run lint` | Pass with 7 warnings (0 errors), all `react-refresh/only-export-components` in shadcn UI files and `src/router.tsx` |
| Web build | `npm run build` | Pass; `dist/client/index.html` emitted (route prerendered in full, B-26); chunk-size/unused-import warnings from TanStack server code only |
| Desktop bundle build | `npm run build:desktop` | Pass; `dist/client/index.html` emitted and references bundled `/assets/` |
| Tauri native build | `npm run desktop:build` | **Not run** — this VM is Linux without the WebKitGTK/Tauri system toolchain; native installers are verified by `release.yml` on tag builds and by Abdullah's real-device test |
| Manual desktop/mobile test | — | **Not done in M0** (no browser/device in this environment); remains a human check before release (plan Phase 0/10) |

## Sample test dataset

`src/features/startup-planner/fixtures/sample-workspace.json` — a realistic
small Egyptian e-commerce startup: 5 lanes, 5 roles, 3 pillars, 10
activities (flow chain incl. a leftward return link from Returns to Receive
stock, red/yellow warnings, waste tags, EGP costs), 9 subtasks, and 6 5S
tasks across all five sections with owner/due-date/priority and
source-activity/subtask references. Shape is the v1.0.0 raw format
(`{ planner: AppState, fiveS: FiveSState }`).
`fixtures/sample-workspace.test.ts` proves it loads losslessly through the
real sanitizers and that every reference resolves. To try it manually,
import the `planner` object via the app's Import button (the whole file is
not a planner export).

## Known structural observations

- Planner state and 5S state have separate owners (page vs 5S tab) and
  separate storage keys; cross-references (5S → role/activity/subtask) are
  only cleaned up where a component happens to do it (see B-05…B-08).
- Reports/bottleneck/handoff calculations live inside `reports-tab.tsx`,
  not in a domain service (plan Phase 4).
- `uid()` (`helpers.ts:6`) is `Math.random().toString(36).slice(2, 10)` —
  8 base-36 chars, no collision check on create (B-13).
- Delete confirmations **are** present at baseline for activity, subtask
  (when titled), 5S task, lane, role, and full reset — verified in code
  (`activity-modal.tsx:534,543`, `task-item.tsx:245`, `setup-tab.tsx:283`,
  `startup-planner-page.tsx:477`). Prior "delete without confirmation"
  findings are fixed; remaining gaps are about *what the warnings say* and
  *which relations get cleaned*, not missing dialogs.
