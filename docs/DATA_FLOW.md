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
