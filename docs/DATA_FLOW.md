# Data Flow — Startup Operations

How data moves through the app. Written at the M0 baseline (v1.0.0) and
updated for M1 storage/recovery; see `docs/STORAGE_SCHEMA.md` for the
envelope, migration, and recovery rules, `docs/TECHNICAL_BASELINE.md` for
the baseline census, and `docs/DOMAIN_MODEL.md` for entities.

## Overview

```text
localStorage ──load──▶ sanitize ──▶ React state ──▶ tabs/components
     ▲                                  │
     └──────────── autosave effect ◀────┘ (every state change)
Export: state ──▶ JSON file download
Import: JSON file ──▶ parse ──▶ sanitize ──▶ replace state ──▶ autosave
```

Everything is client-side. The web build is a static SPA shell
(`vercel.json` rewrites to `_shell.html`); the Tauri desktop build bundles
the same shell and runs it in a webview, where `localStorage` persists per
installation. Web and desktop data are independent copies — moving data
between them is export/import.

## Planner data

1. **Initial render** uses `DEFAULT_STATE` (5 lanes, 4 roles, no
   activities) so server/prerender output is deterministic.
2. **Hydration**: `loadPlanner()` / `loadFiveS()` classify each stored
   document as none / valid / corrupt / unsupported (M1). Valid data is
   sanitized and integrity-repaired (5S cross-repaired against the
   planner); legacy v1.0.0 raw data migrates losslessly with the original
   preserved in a backup slot. Corrupt/unsupported data is preserved and
   shown a recovery panel — it is never replaced with defaults.
3. **Autosave**: once hydrated, every state change writes the whole
   document in the versioned envelope, **except** while that document is
   in recovery. Save results are checked: quota/other failures show an
   error toast (once per episode) and success feedback is only shown
   after a successful save.
4. **Mutations** flow through `update(patch)` in the page (Setup, Planner
   board) or direct `setState` (activity modal save/delete, import, reset).
   Components compute the next arrays themselves; there is no domain
   service layer for planner operations yet.
5. **Export** downloads the envelope JSON as `startup-planner.json`.
   **Import** accepts v1 raw, v1 envelope, and v2 envelope files;
   wrong-shape or newer-schema files are rejected with an error and
   change nothing. Imported data is sanitized + integrity-repaired, the
   replaced planner is kept in the backup slot, and existing 5S
   references are repaired against the imported planner.

## 5S data

1. The page owns both documents (since M1, so deletions can clean
   cross-references): `loadFiveS()` classifies the board like the
   planner; corrupt/unsupported boards get the recovery panel in the 5S
   tab and are never overwritten.
2. Autosave writes the whole board in the envelope on every change,
   with the same save-failure reporting as the planner. Mutations commit
   through the page (persist first, then success feedback).
3. Task creation has two sources: free-text (title + owner/due
   date/priority) and from a planner activity (title copied, defaults from
   the activity's primary role, `sourceActivityId` recorded). There is no
   live sync afterwards — renaming the activity does not rename the task.
4. Reports receives the live 5S board from the page (and an
   "unavailable" flag while the board is in recovery).
5. 5S export downloads the sanitized board in the envelope as
   `5s-management-report.json`. No 5S import exists.

## Reset

Header Reset (confirm dialog) removes the planner, legacy, and 5S keys
**and their backups**, restores defaults + an empty board, and clears any
recovery state. The autosave effects then persist the defaults. Theme is
kept. There is no undo (export first).

## Derived data (Reports + flow map)

All derived values are computed at render from `AppState` (+ 5S summary):

- **Bottlenecks** (`reports-tab.tsx:71-76`): manual `warning === "red"`,
  efficiency below `BOTTLENECK_THRESHOLDS.lowEfficiencyPercent` (50), or
  time above 1.5× the mean activity time. Activities with no Accountable
  role are listed alongside. The badge on each bottleneck card shows the
  **average** efficiency of all activities, not that activity's (B-12).
- **Handoff coverage**: share of activities with an Accountable role and at
  least one subtask. **Role coverage, waste frequency, totals** are simple
  counts/sums (cost summed in EGP, time in hours, across all activities).
- **Flow map**: nodes placed by lane column × position within lane; edges
  drawn from `activity.flow` with direction-aware bezier paths
  (`flow-geometry.ts`). Links whose target ID no longer exists are skipped
  silently at render (they remain in stored data). Edges can cross each
  other and pass over nodes in dense maps; there is no crossing avoidance,
  zoom, or pan (plan Phase 3, B-16).

## Sanitization boundary

Untrusted data (storage, import) is first classified by shape and schema
version (`envelope.ts`), then passes through `sanitizeState` /
`sanitizeFiveSState` (coerce types, trim names, clamp metrics, validate
enums/dates, fill defaults) and referential-integrity repair
(`integrity.ts`). Wrong-shape or newer-schema payloads are rejected or
sent to recovery instead of being sanitized into defaults.
