# Data Flow — Startup Operations

How data moves through the app at v1.0.0 (M0 baseline). See
`docs/TECHNICAL_BASELINE.md` for the storage census and
`docs/DOMAIN_MODEL.md` for entities.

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
2. **Hydration** (`startup-planner-page.tsx:88-95`): `loadState()` reads
   `startup-planner-v2`, falling back to legacy `value-chain-studio-v1`,
   parses and sanitizes. Theme is read and applied. `hydrated` flips true.
3. **Autosave** (`:97-99`): once hydrated, every state change writes the
   whole `AppState` as raw JSON to `startup-planner-v2`. There is no
   debounce, envelope, or error handling at baseline — a quota failure
   throws inside the effect and the user is not told (bug register B-03),
   and a corrupt stored payload is silently replaced by defaults on load
   and then **overwritten by the autosave**, destroying the original
   (B-01, the top M1 fix).
4. **Mutations** flow through `update(patch)` in the page (Setup, Planner
   board) or direct `setState` (activity modal save/delete, import, reset).
   Components compute the next arrays themselves; there is no domain
   service layer for planner operations yet.
5. **Export** downloads `JSON.stringify(state)` as `startup-planner.json`.
   **Import** reads a file, parses, sanitizes, and replaces state
   wholesale; invalid JSON shows an error toast, but a valid-JSON file of
   the wrong shape sanitizes into defaults/empty data with a success toast
   (B-11). Import does not touch the 5S board, so 5S references into the
   old planner can dangle after import (B-04).

## 5S data

1. The 5S tab owns its state: on mount `loadFiveSState()` reads
   `startup-planner-5s-v1` (parse + sanitize; errors → empty board, B-01).
2. Autosave effect writes the whole board on every change
   (`five-s-tab.tsx:107-109`), no error handling (B-03).
3. Task creation has two sources: free-text (title + owner/due
   date/priority) and from a planner activity (title copied, defaults from
   the activity's primary role, `sourceActivityId` recorded). There is no
   live sync afterwards — renaming the activity does not rename the task.
4. Reports reads the 5S board read-only on mount and when `resetToken`
   changes; it does not subscribe to 5S edits made in the same session
   until remounted (tabs unmount on switch, so this is mostly invisible).
5. 5S export downloads the sanitized board as
   `5s-management-report.json`. No 5S import exists.

## Reset

Header Reset (confirm dialog) removes the planner, legacy, and 5S keys,
restores `DEFAULT_STATE`, and bumps `resetToken` so the 5S and Reports tabs
drop their in-memory copies. The autosave effects then persist the defaults.
Theme is kept. There is no undo.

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

Untrusted data (storage, import) passes through `sanitizeState` /
`sanitizeFiveSState`, which coerce types, trim names, clamp metrics,
validate enums/dates, and fill defaults. Sanitization is intentionally
forgiving — it never rejects — which is why shape validation, schema
versioning, and referential-integrity checks are M1 work rather than
baseline behavior.
