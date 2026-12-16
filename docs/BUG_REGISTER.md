# Bug Register — Startup Operations

Initial register from the M0 baseline audit (2026-12-16, `main` `87f86f69`,
v1.0.0), combining code audit with prior hands-on findings. Severity:
**P0** = data loss / app unusable, **P1** = wrong data or blocked workflow,
**P2** = misleading output or degraded UX, **P3** = polish/consistency.
"Milestone" is where the stabilization plan addresses it
(`docs/STABILIZATION_PLAN.md`). Status is updated as milestones land; do not
delete rows.

Prior findings re-verified at baseline: delete confirmations now exist for
activity, subtask, 5S task, lane, role, and reset (fixed before M0);
free-text 5S task creation, owner/due date/priority, and 5S completion in
Reports now exist (fixed before M0); leftward/same-lane flow links now draw
in the correct direction (`flow-geometry.ts`, tested). Items below are what
remains.

| ID   | Severity | Milestone | Status     | Finding                                                                                                                                                                                                                                                                                                                                                                        |
| ---- | -------- | --------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| B-01 | P0       | M1        | Fixed (M1) | **Corrupt storage silently replaced by defaults, then overwritten.** `loadState()` (`storage.ts:122-136`) and `loadFiveSState()` (`5sService.ts:87-96`) catch every error and return defaults/empty; the autosave effects then persist those defaults over the user's original payload. No distinction between no data / valid / corrupt / unsupported, no backup, no message. |
| B-02 | P1       | M1        | Fixed (M1) | **No schema versioning.** Stored and exported JSON is raw state with no `schemaVersion`/`appVersion`/timestamp and no migration layer; a future shape change cannot be detected or migrated safely, and a newer app's data opened in an older app would be silently mangled.                                                                                                   |
| B-03 | P1       | M1        | Fixed (M1) | **Save failures invisible.** Planner autosave (`startup-planner-page.tsx:98`) and 5S save (`5sService.ts:100`) have no try/catch; quota errors throw uncaught, and success toasts ("Activity updated", "Data imported", …) fire regardless of whether persistence worked.                                                                                                      |
| B-04 | P1       | M1        | Fixed (M1) | **No referential-integrity validation.** Duplicate IDs, activity→role, subtask→role, flow→activity, and 5S→role/activity/subtask references are never checked on load/import; dangling flow targets and unknown role assignments survive sanitize and are silently ignored at render. Importing a planner also leaves existing 5S references dangling.                         |
| B-05 | P1       | M1        | Fixed (M1) | **Lane deletion leaves dangling references.** `removeType` (`setup-tab.tsx:40-45`) removes the lane and its activities but not flow links from surviving activities to the removed ones, nor 5S tasks sourced from removed activities/subtasks. The confirm text does not mention the activity count or 5S impact.                                                             |
| B-06 | P1       | M1        | Fixed (M1) | **Activity deletion does not clean 5S.** Page `onDelete` (`startup-planner-page.tsx:463-472`) cleans flow links only; 5S tasks with `sourceActivityId`/`sourceSubtaskId` pointing at the deleted activity/subtasks dangle.                                                                                                                                                     |
| B-07 | P2       | M1        | Fixed (M1) | **Role deletion does not clean 5S owners.** `removeRole` (`setup-tab.tsx:64-76`) cleans assignments and subtask owners; 5S tasks keep `ownerRoleId` of the deleted role and display as unassigned.                                                                                                                                                                             |
| B-08 | P2       | M1        | Fixed (M1) | **Subtask deletion does not clean 5S.** Removing a subtask in the editor leaves 5S `sourceSubtaskId` dangling; the confirm text does not mention linked 5S tasks.                                                                                                                                                                                                              |
| B-09 | P2       | M2        | Fixed (M2) | **Validation gaps.** Subtasks can be saved with blank titles (editor `saveBlocked` only checks activity name/metrics, `activity-modal.tsx:65-66`); lane/role creation silently ignores blank names with no message (`setup-tab.tsx:34,58`, strings exist in `i18n-en.ts` but are unused); activity name/metrics validation itself is correct and tested.                       |
| B-10 | P2       | M2        | Fixed (M2) | **RACI invariants unenforced.** Zero or multiple Accountable roles per activity are allowed without warning; duplicate role assignments survive import. Reports flags zero-Accountable only after the fact.                                                                                                                                                                    |
| B-11 | P2       | M1        | Fixed (M1) | **Import accepts wrong-shape JSON as success.** Any parseable JSON sanitizes into some state (e.g. `{}` → default lanes/roles, no activities) and shows "Data imported", replacing the user's data. No shape/version check, no preview, no backup of replaced data.                                                                                                            |
| B-12 | P2       | M3        | Fixed (M3) | **Reports show average efficiency on bottleneck cards.** `reports-tab.tsx:216-218` renders `Avg eff: {avgEff}%` per activity instead of that activity's efficiency; manual red status and auto-detected bottlenecks are merged in one list; high-time rule compares unlike activities against the global mean.                                                                 |
| B-13 | P3       | M1        | Fixed (M1) | **`uid()` collision risk.** 8-char `Math.random` IDs (`helpers.ts:6`) with no uniqueness check; collisions would corrupt references silently. (M1 integrity repair dedupes on load/import; stronger ID generation can follow.)                                                                                                                                                 |
| B-14 | P2       | M7        | Fixed (M7) | **Tauri CSP is `null`** (`src-tauri/tauri.conf.json`), and desktop data persistence across updates/installers has no automated test; native builds only verified in release CI.                                                                                                                                                                                                |
| B-15 | P3       | M6/M9     | Fixed (M6) | **§6 leftovers.** Many user-facing strings are hardcoded in components (toasts, tab labels, headers) instead of `src/config/i18n-en.ts`; a few layout numbers live in components. Central config exists and is used for keys/thresholds/limits.                                                                                                                                |
| B-16 | P2       | M4        | Fixed (M4) | **Flow map limitations.** Edges can cross and pass over nodes; long names truncate at 20 chars; no zoom/pan/fit, no click-to-open, hover-only highlighting (no touch/keyboard path), unconnected activities not called out. Direction handling (left/same-lane) is fixed and tested.                                                                                           |
| B-17 | P2       | M5/M6     | Fixed (M5) | **5S drag-and-drop has no alternative.** Moving tasks requires HTML5 drag (mouse); no Move-To menu, touch, or keyboard path. Task action buttons are hover-revealed on ≥sm screens (`task-item.tsx:222`, always visible on mobile — verified), so touch users can delete/edit, but cannot move tasks between sections.                                                         |
| B-18 | P3       | M6        | Fixed (M6) | **Mobile header actions** are split: Export/Import/Meet Us hide below `sm`, Reset below `md`, behind an Actions dialog that exists only below `md` — between `sm` and `md` Reset is reachable only via the dialog; pillar badges truncate. Functional, but inconsistent.                                                                                                       |
| B-19 | P3       | M8        | Open       | **Test coverage is thin.** 16 unit tests at baseline (sanitize/validation, 5S service, flow geometry); no component, integration, E2E, accessibility, migration, or storage-failure tests; CI has no dependency audit.                                                                                                                                                         |

## Notes

- B-01…B-08, B-11, and B-13 were fixed in M1 (see
  `docs/STORAGE_SCHEMA.md`): load states are distinguished, corrupt or
  unsupported payloads are preserved with a recovery flow, storage uses a
  versioned envelope with lossless v1 migration, integrity repair runs on
  load/import, deletions are centralized with impact warnings, and save
  failures are surfaced. Failure scenarios are covered by
  `storage-envelope.test.ts`, `integrity.test.ts`, and
  `deletions.test.ts`.
- Severity reflects user impact for a local-first app where the stored JSON
  is the only copy of the user's operating model; that is why silent
  overwrite (B-01) outranks every functional bug.

- B-09 and B-10 were fixed in M2: blank subtask titles block saving in the
  editor (per-subtask error), lane/role creation shows its required-name
  message, and `raciIssues()` warns on zero/multiple Accountable and zero
  Responsible in the editor, with an unassigned-activities view and role
  distribution in Setup. Schema v3 adds the activity documentation fields,
  subtask expected output, extended metrics, and workspace currency with
  additive migration (see `docs/DOMAIN_MODEL.md`, `docs/STORAGE_SCHEMA.md`).

- B-12 was fixed in M3: bottleneck detection is an independent engine
  (`bottleneck.ts`) returning activity, rule, severity, metric value,
  threshold, baseline, and (via i18n) reason + suggested investigation;
  manual risk status and detected bottlenecks are reported separately;
  cards show the activity's own efficiency; high-time comparison is
  baseline-aware (expected duration, then lane median, never a global
  average) with user-defined thresholds in settings (schema v4). Reports
  add actual vs expected, operational health/risk summaries, role load,
  waste frequency with shares, and the documented handoff readiness score
  (`docs/BOTTLENECK_RULES.md`, `docs/HANDOFF_READINESS.md`).

- B-16 was fixed in M4: the flow map (`flow-analysis.ts` +
  `flow-geometry.ts` + `components/flow-map.tsx`, see
  `docs/FLOW_MAP.md`) orders nodes by neighbour barycenter and centers
  short columns, wraps long names to two lines, offsets
  reciprocal/parallel edges, shows relationship type (downstream /
  back-link / same-lane) by line style, legend, tooltip, and incident
  labels, marks unconnected activities as independent (not a problem),
  and supports click-to-details with incoming/outgoing highlighting
  and navigation, zoom/fit/pan, touch (drag + pinch), and keyboard
  navigation. Analysis covers independent / no-incoming / no-outgoing
  activities, branching, complex handoffs (cross-lane owner change,
  lane skip, back-link), circular dependencies, and the critical
  operational path by total execution time.

- B-17 was fixed in M5: every 5S task has a Move-to menu (touch +
  keyboard alternative to drag & drop, which is kept), edit/delete
  actions are always visible, and moves are duplicate-proof
  (`moveFiveSTask` removes every copy of the id before appending
  once). M5 also adds edit validation with in-place messages,
  overdue/due-today badges, priority/owner/source badges, the
  documented 5S↔activity sync rules (`docs/FIVE_S.md`, shown in the
  tab), schema v5 `completedAt` history with legacy migration, and
  reporting: overdue summary, priority distribution, 8-week
  completion trend, section progress, and an export report that stays
  restorable as a board. Role/source deletion cleanup from M1 was
  verified (existing `deletions.test.ts` coverage) and is documented
  in the sync rules.

- B-15 and B-18 were fixed in M6: every user-facing string in the
  feature components (page/header/nav, planner, activity editor,
  setup, reports, 5S, flow map, recovery, 404) now lives in
  `src/config/i18n-en.ts`; what remains in `constants.ts` is catalog /
  seed data (pillar catalogue, default lanes/roles, palette), which is
  data separate from code under §6. Header actions are unified: one
  Actions dialog below `lg`, inline actions at `lg` and up, at every
  width. M6 also adds undo for deletions (activity, 5S task, lane,
  role — exact workspace snapshot, toast action + Ctrl/Cmd+Z), a
  save-state/local-data indicator, focus return for state-opened
  dialogs, labelled form fields, `aria-pressed` toggles, progress-bar
  labels, a chart text alternative, skip link, reduced-motion
  support, larger touch targets, status shown as text (not colour
  alone), and contrast fixes verified by `contrast.test.ts`
  (light primary/destructive/success and dark destructive-foreground
  now meet WCAG AA 4.5:1 for the pairs the UI uses).

- B-14 was fixed in M7: the Tauri CSP is set (not `null`) to a
  self-only policy (`default-src 'self'`, inline script/style allowed
  only because the TanStack SPA shell ships inline bootstrap scripts,
  `connect-src` limited to self + Tauri IPC, `object-src 'none'`) and
  was verified against the real desktop bundle in headless Chromium
  (renders, zero CSP violations, reload persistence intact). The
  frontend capability grants **no** Tauri permissions (it uses no
  Tauri APIs). Native installer/update persistence remains a human
  check on real Windows/macOS/Linux; the update-with-data behaviour
  and backup guidance are documented in `docs/BACKUP_RESTORE.md`.
  M7 also adds the storage service abstraction (components no longer
  touch localStorage) and full-workspace backup/restore with
  validation, schema-compatibility checks, and undo.
