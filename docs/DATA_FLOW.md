# Data Flow — Startup Operations

How data moves through the app at v1.1.0. Written at the M0 baseline
and updated through M7 (storage service, backup/restore); see
`docs/STORAGE_SCHEMA.md` for the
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

Everything is client-side. The web build prerenders the single route
in full to a static `index.html` (`vercel.json` rewrites to it; B-26 —
the earlier masked SPA shell caused hydration mismatch #418); the Tauri
desktop build bundles the same file and runs it in a webview, where `localStorage` persists per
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
4. **Mutations** flow through the page, which owns both documents.
   Deletions go through the centralized `deletions.ts` rules with impact
   reports, and reversible deletions (activity, lane, role, 5S task,
   restore) snapshot the exact prior workspace in `undo.ts` for the
   Undo toast / Ctrl/Cmd+Z. All persistence goes through the storage
   service (`storage-service.ts`, M7) — components never touch
   `localStorage` directly.
5. **Export** downloads the envelope JSON as `startup-planner.json`.
   **Import** accepts v1 raw and v1–v5 envelope files;
   wrong-shape or newer-schema files are rejected with an error and
   change nothing. Imported data is sanitized + integrity-repaired, the
   replaced planner is kept in the backup slot, and existing 5S
   references are repaired against the imported planner. Setup →
   Backup & portability additionally exports/restores the **full
   workspace** (planner + 5S + theme, one envelope) with validation,
   schema-compatibility checks, summary confirmation, preservation of
   the replaced documents, and undo (`docs/BACKUP_RESTORE.md`).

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
5. 5S export downloads the board in the envelope as
   `5s-management-report.json`, with a `report` block added (the file
   stays restorable as a board). There is no separate 5S-only import;
   the board moves via full-workspace backup/restore.

## Reset

Header Reset (confirm dialog) removes the planner, legacy, and 5S keys
**and their backups**, restores defaults + an empty board, and clears any
recovery state. The autosave effects then persist the defaults. Theme is
kept. Reset has no undo (export a backup first); ordinary deletions and
restores are undoable.

## Derived data (Reports + flow map)

All derived values are computed by React-free modules from `AppState`
(+ the 5S board); Reports and the flow map only render them:

- **Bottlenecks** (`bottleneck.ts`, M3): manual critical status is
  reported separately from detected findings (low efficiency, baseline-
  aware high execution time, missing Accountable), each with reason,
  severity, metric, threshold, and suggested investigation. Thresholds
  are user-defined in Setup. See `docs/BOTTLENECK_RULES.md`.
- **Handoff readiness** (`analytics.ts`, M3): weighted 0–100 score per
  activity with the formula shown to the user
  (`docs/HANDOFF_READINESS.md`). Role load, waste frequency, actual vs
  expected, health/risk summaries, and per-period metric totals (never
  summed across measurement periods) live in the same module.
- **Flow map** (`flow-analysis.ts` + `flow-geometry.ts`, M4): nodes in
  lane columns ordered by neighbour barycenter, direction-aware edges
  with relationship types, zoom/fit/pan/touch/keyboard interaction, and
  analysis (independent, starting/end, branching, complex handoffs,
  cycles, critical path). Dangling links are already integrity-repaired
  on load and ignored by analysis. See `docs/FLOW_MAP.md`.
- **5S reporting** (`fiveSReport` in `5sService.ts`, M5): overdue
  summary, priority distribution, 8-week completion trend from
  `completedAt`, section progress. See `docs/FIVE_S.md`.

## Sanitization boundary

Untrusted data (storage, import) is first classified by shape and schema
version (`envelope.ts`), then passes through `sanitizeState` /
`sanitizeFiveSState` (coerce types, trim names, clamp metrics, validate
enums/dates, fill defaults) and referential-integrity repair
(`integrity.ts`). Wrong-shape or newer-schema payloads are rejected or
sent to recovery instead of being sanitized into defaults.
