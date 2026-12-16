# Backup, Restore, and Portability — Startup Operations

Implemented in M7 (stabilization Phase 7). Code:
`src/features/startup-planner/storage-service.ts` (the storage service
abstraction every component goes through — load, save, import, export,
backup, restore, migration), on top of `envelope.ts`, `storage.ts`,
and `5sService.ts`. There is no backend and no account: a backup is a
JSON file you download and keep wherever you like.

## Where your data lives

- **Web:** the browser's `localStorage` for the site's origin, in
  three documents (planner, 5S board, theme) plus backup slots — see
  `docs/STORAGE_SCHEMA.md` for keys and the envelope format.
- **Desktop (Tauri):** the same documents in the webview's
  `localStorage`, stored per app identifier
  (`com.aboudeif.startup-operations`) in the OS user profile. The app
  works fully offline; the bundled frontend makes no network requests
  (enforced by the Tauri Content Security Policy in
  `src-tauri/tauri.conf.json`, and the frontend is granted no Tauri
  permissions at all in `src-tauri/capabilities/default.json`).
- Data survives reload, browser restart, and closing/reopening the
  desktop app. It does **not** sync between browsers, devices, or the
  web and desktop copies — use a backup file to move it.
- Private/incognito windows and "clear site data" can discard
  localStorage. Browser storage quotas are typically ~5–10 MB per
  origin (varies by browser); the Setup tab shows approximate usage,
  and a quota failure is reported with an export-a-backup warning
  instead of a false success message.

## Manual backup (recommended before updates)

Setup → **Backup & portability** → **Download backup** saves
`startup-operations-backup-YYYY-MM-DD.json`: one versioned envelope
containing the full workspace — planner (lanes, roles, activities,
settings), 5S board, and theme:

```json
{
  "schemaVersion": 5,
  "appVersion": "1.1.0",
  "exportedAt": "2026-12-16T00:00:00.000Z",
  "data": {
    "kind": "startup-operations-workspace",
    "planner": { "types": [], "roles": [], "activities": [] },
    "fiveS": { "sort": [], "setInOrder": [], "shine": [], "standardize": [], "sustain": [] },
    "theme": "light"
  }
}
```

**Export full workspace** writes the same contents as
`startup-operations-workspace.json`. The header **Export/Import**
buttons move only the planner document (kept for compatibility with
older export files); the 5S tab export contains the board plus a
report block and stays restorable as a board.

## Restore / import workspace

Setup → **Restore from backup** → choose a backup file. Before
anything changes, the file is validated:

1. It must be JSON with a supported `schemaVersion` envelope and the
   `startup-operations-workspace` kind, with planner and 5S documents
   of the right shape. Invalid files are rejected with an error and
   **nothing is changed**.
2. A backup from a **newer** schema version is rejected as
   unsupported — update the app first; it is never downgraded.
3. A backup from an **older** schema version migrates losslessly
   through the same sanitizers used on load (new fields get defaults),
   and broken references are repaired and counted.
4. You see a summary (backup date, format version, lane/role/
   activity/5S-task counts) and confirm before restoring.
5. On restore, your current planner and 5S documents are preserved in
   the on-device backup slots, and the restore itself can be undone
   immediately (toast action or Ctrl/Cmd+Z).

Restore is a transaction-like protocol (B-28), because localStorage
has no multi-key transactions and a half-restored workspace (new
planner, old 5S board) must never be the final state:

1. The exact current payloads (both mains, both backup slots, theme)
   are snapshotted; a read failure aborts before any write.
2. The incoming documents are staged and the prior payloads copied to
   rollback keys under a restore manifest. Staging duplicates the
   workspace temporarily, so a nearly-full store can fail here with a
   quota error — the restore then aborts with your current data
   exactly untouched (free space or export first, then retry).
3. Your current documents are preserved in the backup slots with
   verified writes. If that preservation fails, the restore aborts
   and rolls the backup slots back; the originals are never
   overwritten without their backup copy (B-27). During recovery the
   damaged payload itself is preserved, unless the slot already holds
   a valid restorable copy (B-20/B-21).
4. Both documents are applied from the staged bytes with verified
   writes. A failure on either rolls both mains, the backup slots,
   and the theme back to the exact prior payloads.
5. Removing the manifest commits the restore; staging/rollback keys
   are then cleaned up. A crash or interruption before that point is
   detected on next load and rolled back automatically (an
   unacknowledged restore does not stand); if rollback itself cannot
   complete, saving stays paused and recovery is retried on load so
   nothing overwrites the data recovery still needs.

Theme is a best-effort preference: a theme write failure is reported
but never rolls back the restored documents.

The same file restores identically in the web app and the desktop
app, which is the supported way to move between them.

## Updating the app with your data

- **Web:** a new deployment keeps the same origin, so localStorage —
  and your data — carries over. Schema changes ship with migrations;
  corrupt or newer-than-app data is preserved with a recovery flow,
  never overwritten silently.
- **Desktop:** installing a newer version over the old one keeps the
  same app identifier, so the webview storage (your data) persists.
  Uninstalling may or may not remove it depending on the OS and
  installer choices.
- Either way, download a backup before updating. It takes one click
  and makes every update reversible.

## Reliability notes

- Saves report failures (including quota) instead of throwing or
  claiming success; the header shows per-document save state and only
  claims "Saved" when both the planner and the 5S board saved (B-29).
- Backup-preservation failures (migration/repair, import, restore,
  start-fresh) never overwrite the original: the action aborts or
  saving stays blocked, recovery state stays explicit, and the UI
  says so instead of claiming a backup was kept (B-27).
- Import/restore validation, migration, quota handling, reload
  persistence, and a large workspace (500 activities / 2,000 subtasks /
  1,000 5S tasks) are covered by `storage-service.test.ts`;
  restore-transaction phase/document failures, interrupted-restore
  recovery, backup-preservation failures, and per-document save state
  by `data-reliability.test.ts`.
- Supported browsers are the current Chrome, Edge, Firefox, and
  Safari; the app needs `localStorage`, `structuredClone`, and file
  download/upload, all broadly available there. Desktop builds use
  the OS webview (WebView2 / WKWebView / WebKitGTK).

## Per-startup and protected backups (M12)

Backups are per startup: the header manager downloads/restores one
startup's workspace without touching others, and Setup backup/
restore always applies to the current startup. The Documents tab
adds password-protected workspace backups (encrypted; restore asks
for the password, then the normal confirmation) and protected vault
backups for the encrypted documents. See `docs/SECURITY_MODEL.md`.
