# Data Flow — Startup Operations

## Load

```text
storage-service.load()
  -> recover interrupted restore first (rollback or block autosave)
  -> load planner + 5S documents (envelope classification)
       valid     -> sanitize -> integrity repair -> state
       corrupt / unsupported -> recovery panel, autosave blocked,
                                original preserved in backup slot
       none      -> defaults
  -> cross-repair 5S references against the planner
  -> migrated/repaired originals preserved in backup slots BEFORE
     autosave may overwrite them (failure blocks that document)
```

## Edit / autosave

Every mutation goes through the page's commit functions, which save
immediately through the storage service and only then show success
feedback. Autosave effects cover draft-style edits. Guards: recovery
state, pending backup preservation, and pending restore recovery each
block saving the affected document — preserved data always wins over
new writes.

## Import / backup / restore

- Planner import and workspace-backup restore validate + migrate the
  file first, show a summary, preserve the replaced documents in the
  backup slots, then apply. Workspace restore is transaction-like
  (staging + manifest + rollback; docs/BACKUP_RESTORE.md).
- Exports are the same versioned envelope the app stores, so a backup
  from any supported schema version restores into the current one.

## Derived views

Reports, flow map, bottleneck detection, handoff readiness, 5S
reporting, and the Products chain/coverage are computed from the
stored documents at render time. Nothing derived is persisted, so
views can never disagree with the source data.

## Startup switching (M12)

The header switcher / manager persists the active startup in the
registry, swaps the page's storage service to that startup's
namespaced keys, and reloads through the identical load path
(recovery, migration, backup preservation). Transient state (undo,
pending backups, recovery) never carries across startups; the vault
locks on switch. Per-startup backup/restore uses that startup's own
service and restore transaction, so other startups are untouched.

## Vault flow (M12)

Create: generate DEK + recovery code, store only wrapped copies.
Unlock: derive wrapping key from password/recovery code, unwrap DEK
into memory, decrypt metadata to list files. Upload: encrypt bytes +
metadata, store ciphertext in IndexedDB. Download: decrypt to a
Blob. Lock: drop the DEK. Export/import move ciphertext + wrapped
keys only. See `docs/SECURITY_MODEL.md`.

## Analytics flow (M20)

Dashboard and Reports derive every figure from the loaded planner +
5S documents on read (`intelligence.ts`, pure functions). Nothing
is written back; the only M20 stored field is
`improvement.rootCause`, saved through the normal planner commit
path (audited like any improvement edit). See `docs/REPORTING.md`.
