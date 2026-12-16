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
  "appVersion": "1.0.0",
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
  claiming success; the header shows the save state.
- Import/restore validation, migration, quota handling, reload
  persistence, and a large workspace (500 activities / 2,000 subtasks /
  1,000 5S tasks) are covered by `storage-service.test.ts`.
- Supported browsers are the current Chrome, Edge, Firefox, and
  Safari; the app needs `localStorage`, `structuredClone`, and file
  download/upload, all broadly available there. Desktop builds use
  the OS webview (WebView2 / WKWebView / WebKitGTK).
