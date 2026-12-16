# Storage Schema, Migration, and Recovery — Startup Operations

Implemented in M1 (stabilization Phase 1); the storage service
abstraction and full-workspace backup landed in M7 (Phase 7, see
`docs/BACKUP_RESTORE.md`). Code:
`src/features/startup-planner/storage-service.ts` (the interface
components use: load/save/import/export/backup/restore/migration),
`envelope.ts` (envelope + classification), `storage.ts` (planner),
`5sService.ts` (5S), `integrity.ts` (validation/repair),
`deletions.ts` (centralized deletes). Components never touch
`localStorage` directly — only `envelope.ts` resolves the browser
store, and the service accepts an injected store for tests. Keys and
schema versions are centralized in `src/config/app-config.ts`.

## Documents and keys

| Document                | Main key                                                   | Legacy keys             | Backup key                        |
| ----------------------- | ---------------------------------------------------------- | ----------------------- | --------------------------------- |
| Planner (`AppState`)    | `startup-planner-v2`                                       | `value-chain-studio-v1` | `startup-planner-v2-backup`       |
| 5S board (`FiveSState`) | `startup-planner-5s-v1`                                    | —                       | `startup-planner-5s-v1-backup`    |
| Theme                   | `startup-planner-theme`                                    | —                       | — (best-effort)                   |
| Restore transaction     | `startup-planner-restore-manifest` + staging/rollback keys | —                       | Removed on commit/rollback (B-28) |

## Envelope (schema version 5, current)

Every stored and exported document is wrapped:

```json
{
  "schemaVersion": 5,
  "appVersion": "1.1.0",
  "exportedAt": "2026-12-16T00:00:00.000Z",
  "data": {
    "types": [],
    "roles": [],
    "pillars": [],
    "activities": [],
    "settings": { "currency": "EGP" }
  }
}
```

- `schemaVersion` — storage format version (`STORAGE_SCHEMA.current`).
  Bump only together with a migration in the storage layer.
- `appVersion` — `APP_CONFIG.version` of the writing app (informational).
- `exportedAt` — ISO timestamp of the write/export.
- `data` — the document itself (`AppState` or `FiveSState`).

## Schema versions and migration

- **Version 1 (legacy, implicit):** raw document JSON with no envelope,
  written by v1.0.0 and earlier (planner key, legacy key, 5S key, and old
  export files). Also accepted as an explicit v1 envelope.
- **Version 2:** the envelope above with the v1 document shape inside
  `data`; migration from v1 was lossless (load → sanitize →
  integrity-repair → autosave writes the envelope; original raw payload
  copied to the backup key before the upgrade write).
- **Version 3 (M2):** planner `data` gains activity documentation
  fields (`trigger`, `inputs`, `outputs`, `expectedOutcome`,
  `executionSteps`), subtask `expectedOutput`, extended metrics
  (`expectedTime`, `frequency`, `measurementPeriod`), and workspace
  `settings` (`currency`, EGP default). Migration is additive and
  lossless: the sanitizers fill new fields with defaults (`""`, `null`,
  `per-run`, EGP) and never drop existing values, so v1 raw, v1/v2
  envelope, and v3 payloads all load. The 5S document shape is unchanged;
  it simply also writes the current envelope version. An older app
  opening v3 data classifies it `unsupported` and preserves it.
- **Version 4 (M3):** workspace `settings` gains user-defined
  bottleneck thresholds (`settings.bottleneck`: low-efficiency percent,
  high-time factor, optional absolute time ceiling; see
  `docs/BOTTLENECK_RULES.md`). Additive migration: older data gets the
  defaults from `DEFAULT_BOTTLENECK_SETTINGS`; values are clamped on
  load/import.
- **Version 5 (current, M5):** 5S tasks gain `completedAt` (completion
  history for trend reporting; see `docs/FIVE_S.md`). Additive
  migration: legacy completed tasks get their `updatedAt` as the
  completion estimate, open tasks get `null`. The planner document
  shape is unchanged; it simply also writes the current envelope
  version.
- **Newer than current:** classified `unsupported`. The payload is
  preserved untouched and the recovery flow explains that a newer app
  wrote it. It is never downgraded or overwritten silently.
- Import accepts v1 raw and v1–v5 envelope planner files.
  Wrong-shape JSON (parseable but not planner data) is rejected with an
  error and changes nothing. Before an import replaces current data, the
  replaced planner is written to the backup slot so it stays restorable.

## Load states — never overwrite on read failure

Each document load returns exactly one of:

| State         | Meaning                                       | App behavior                                                                                                                                                   |
| ------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `none`        | No payload stored                             | Start from defaults/empty; autosave on                                                                                                                         |
| `valid`       | Payload parsed, sanitized, integrity-repaired | Use it; toast if migrated or repaired; autosave on (writes current envelope)                                                                                   |
| `corrupt`     | Unparseable or wrong-shape payload            | **Autosave off for that document**; original preserved (backup slot only when empty, so a restorable backup is never overwritten — B-20); recovery panel shown |
| `unsupported` | `schemaVersion` newer than this app           | Same as corrupt, with an update-the-app message                                                                                                                |

The first present key wins (current before legacy): a corrupt current
payload goes to recovery instead of silently falling back to older legacy
data. Planner recovery replaces the tabs; 5S recovery replaces the 5S tab
content (Reports shows 5S as unavailable). While the planner is in
recovery, 5S cross-references are not repaired against defaults — they may
be valid against the preserved planner data.

## Recovery flow

For a corrupt/unsupported document the user can:

1. **Restore backup** — parse the backup slot (any schema version this app
   understands), integrity-repair it (including 5S cross-references), save
   it as the main document.
2. **Export damaged data** — download the original raw payload exactly as
   stored (`startup-planner-corrupt-backup.json` /
   `5s-corrupt-backup.json`) for safekeeping or support.
3. **Start fresh** — explicit confirmation; clears the main (and legacy)
   keys and starts from defaults/empty. The original payload **stays in
   the backup slot**. Starting the planner fresh keeps 5S tasks but
   unlinks them from the old planner.

The backup slot is written before migration, integrity repair, import
replacement, and restore — never by routine autosave, and corruption
detection never overwrites an existing restorable backup (B-20).
If a backup-slot write fails (e.g. quota), the original is NOT
overwritten: valid loads report `backupPreserved: false` and autosave
for that document stays blocked (retrying preservation) until it
succeeds; import/restore/start-fresh abort with recovery state intact,
and recovery state clears only after the replacement document has
actually saved (B-27). Backup writes are readback-verified.
The explicit full Reset saves the defaults over the mains first
(verified per document), then clears backup slots and legacy keys;
success is claimed only when both documents saved.

Workspace restore is transaction-like (B-28): snapshot exact prior
payloads, stage incoming documents + rollback snapshots under a
manifest (`startup-planner-restore-*` keys, format centralized in
`app-config.ts`), preserve current documents in the backup slots,
apply both documents with verified writes, commit by removing the
manifest. Any failure rolls back to the exact prior payloads; an
interrupted restore is rolled back on next load, and while recovery
is pending autosave is blocked. See `docs/BACKUP_RESTORE.md`.

## Multi-startup registry + vault (M12)

The registry (`startup-operations-registry-v1`, format v1) indexes
startups on the device: `{version, activeStartupId, startups[]}`.
Each startup's planner/5S documents, backup slots, and restore
transaction keys live under `startup-operations:startup:<id>:…`
(`startupWorkspaceKeys` in app-config), so isolation is structural.
Theme remains a global device preference.

First load after M12 migrates the legacy single workspace: documents
and backup slots are copied with verified writes into the first
startup's namespace and the legacy keys are kept untouched as a
pre-migration backup. If the copy fails (quota), nothing is
half-migrated — the app runs on the legacy keys and retries next
load. A corrupt/lost registry is preserved in
`startup-operations-registry-v1-backup` and rebuilt by scanning
namespaced keys; without key enumeration the app falls back to the
legacy workspace rather than orphaning startups.

Deleting a startup removes its namespaced keys and its vault.
Reset clears only the current startup's documents/backups.

The document vault lives in IndexedDB (`startup-operations-vault`):
`vault-meta` (wrapped keys per startup) and `vault-files`
(ciphertext records). See `docs/SECURITY_MODEL.md`.

## Save failures and quota

Saves return a result instead of throwing. Quota errors
(`QuotaExceededError` and equivalents) are distinguished from other
failures. The UI shows an error toast once per failure episode ("storage
is full — export a backup") and never shows a success toast for a change
whose save failed: mutations persist first, then report success.
Save state is tracked per required document (`save-state.ts`; required
documents centralized in `app-config.ts`): the header claims "Saved"
only when both the planner and the 5S board's latest saves succeeded,
names failed documents otherwise, and shows pending/recovery honestly
instead of a default "Saved" (B-29).

## Schema v6 (M11)

The planner document gains `profile`, `products`,
`customerSegments`, `customerOutcomes`, `productPillars`, and `kpis`,
and activities gain `customerOutcomeIds` / `productPillarIds`.
Pre-v6 payloads migrate through the sanitizers with empty context;
the original is preserved in the backup slot before the upgraded
document is saved. Logo data URLs are validated (image type + size
cap) on sanitize. See `docs/MIGRATION_STRATEGY.md`.

## Schema v7 (M13)

Activities gain `objective`, `productIds`, `sopIds`, `flowSteps`;
roles gain central documentation fields; the planner gains `sops`.
Pre-v7 payloads migrate losslessly through the sanitizers (empty
documentation defaults); integrity repair covers dangling
product/SOP/KPI/reporting/flow-step references and reporting cycles.

## Schema v8 (M14)

The planner gains `tasks[]`, `executions[]`, `routines[]`, and
`settings.myRoleId`. Pre-v8 payloads migrate losslessly (empty
collections, `myRoleId: null`). Task `contactId` (M15) and
`roadmapItemId` (M18) are opaque IDs preserved verbatim. See
`docs/TASK_MODEL.md`.

## Schema v9 (M15)

The planner gains `contacts[]` with interaction history and
role/activity/product/company links. Pre-v9 payloads migrate
losslessly (no contacts). Task `contactId` and execution
`executorContactId` (stored opaquely since v8) become validated
references. See `docs/CONTACT_MODEL.md`.

## Schema v10 (M16)

The planner gains `improvements[]` (Improvement Actions with source
kind/activity/execution links + name snapshots, problem/objective/
proposed action, owner, priority, status, target/actual completion,
expected/actual impact, before/after metric snapshots). Pre-v10
payloads migrate losslessly (no improvements). The 5S document is
unchanged. See `docs/FIVE_S.md`.

## Schema v11 (M17)

The planner gains `auditEvents[]` and `snapshots[]` (operational
history: audit trail + immutable historical snapshots). Pre-v11
payloads migrate losslessly (empty history; recording starts with
the first change after upgrade, no invented backfill). Audit
references are historical and are never cleared by deletion or
repair. See `docs/HISTORY_MODEL.md`.

## Schema v12 (M18)

The planner gains `roadmapInitiatives[]`, `roadmapMilestones[]`, and
`expectedOutcomes[]` (Live Roadmap: links to objectives/pillars/
products/activities/improvements, planned/actual dates, measurement
rule; task links reuse `task.roadmapItemId`). Pre-v12 payloads
migrate losslessly (empty roadmap). Progress/status are derived from
linked records, never stored. See `docs/ROADMAP_MODEL.md`.

## Schema v13 (M19)

The planner gains `calendarEvents[]` (standalone meetings/handoffs/
launches/performance reviews/startup events with multi-links,
recurrence, reminders), dated source fields on activities
(next execution/review), SOPs (review date/owner), contacts (next
follow-up), and `settings.calendarTimeZone`. All other calendar
entries are derived from source records, never stored. Pre-v13
payloads migrate losslessly. See `docs/CALENDAR_MODEL.md`.

## Schema v14 (M20)

Improvement Actions gain `rootCause` (recorded free text, `""` =
not yet identified). Pre-v14 actions migrate losslessly with an
empty cause — analytics never invent one. Operational intelligence
itself stores nothing: health scores, reports, and the Dashboard
are derived from source records on every read. See
`docs/REPORTING.md`. The migration chain v1→v14 is covered by
`migration.test.ts` (every supported version loads losslessly;
newer-than-current is unsupported, never mangled).

## Referential integrity

`validateWorkspace(planner, fiveS)` reports, and `repairWorkspace` fixes:
duplicate lane/role/activity/subtask/5S-task IDs, pillars, and M11
value-model IDs (first keeps
the ID, later duplicates get fresh IDs — entities are never dropped);
activities in missing lanes (moved to the first lane, or a "Recovered
lane" is created when no lanes exist); role assignments to missing roles
or duplicated per activity (dropped); self/duplicate/dangling flow links
(dropped); subtask owners pointing at missing roles (cleared); 5S owners
pointing at missing roles (cleared) and 5S source activity/subtask
references that dangle or mismatch (unlinked, task kept; a source subtask
without a source activity is re-linked to its activity). Applied on load
(planner, 5S, and cross-repair when both load), on import, and on backup
restore. Repairs are counted and surfaced to the user; the pre-repair
original is preserved in the backup slot.

## Centralized deletion rules

All deletes go through `deletions.ts` and return an impact report used to
warn before confirming:

- **Delete lane** — removes the lane and its activities; flow links from
  surviving activities are cleaned; 5S tasks sourced from removed
  activities/subtasks are kept but unlinked.
- **Delete activity** — cleans incoming flow links; unlinks sourced 5S
  tasks.
- **Delete role** — unassigns the role from activities, clears subtask
  owners, flow-step roles, and reporting lines, clears 5S task owners
  (unassigned).
- **Delete SOP** — unlinks it from activities and roles (counted in the
  impact warning); linked entities are kept.
- **Delete activity/role/product (M14)** — operational tasks, routines,
  and execution records are unlinked and kept; executions keep their
  activity name snapshot. Deleting a role also clears
  `settings.myRoleId`.
- **Delete task / execution / routine (M14)** — task deletion removes
  dependency links and unlinks executions; execution/routine deletion
  removes only that record.
- **Delete activity/execution/role (M16)** — Improvement Actions are
  unlinked (source/owner cleared, snapshots kept), never deleted.
- **Delete contact (M15)** — removes the contact and its interaction
  history; tasks/executions and other contacts' company links are
  unlinked and kept; roles it held keep existing.
- **Delete roadmap initiative / milestone / expected outcome (M18)**
  — milestones, outcomes, dependents, and tasks are unlinked and
  kept; deleting an activity/improvement/product/pillar removes
  roadmap links to it. Audit history is never deleted.
- **Delete subtask** — unlinks 5S tasks sourced from it (including
  subtasks removed in the editor draft and then saved).

While the 5S board is in recovery, planner deletions proceed but 5S
cleanup is skipped with an explicit warning, so the preserved 5S payload
is never overwritten.

## Full-workspace backup envelope (M7)

A workspace backup/export is the same envelope with
`data = { kind: "startup-operations-workspace", planner, fiveS, theme }`.
Validation (`validateWorkspaceBackup`) rejects non-JSON, wrong-shape,
and single-document files, reports newer schemas as unsupported, and
migrates older schemas through the sanitizers before the user
confirms the restore. Restoring preserves the replaced documents in
the backup slots. See `docs/BACKUP_RESTORE.md`.
