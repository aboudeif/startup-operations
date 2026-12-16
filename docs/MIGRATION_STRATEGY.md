# Migration Strategy — Startup Operations

## Rules

1. **Versioned envelope.** Every stored/exported document carries
   `schemaVersion`. Current: v14 (M20, `improvement.rootCause`).
   Legacy raw JSON (v1.0.0) is v1; every version v1–v13 migrates
   losslessly (migration-chain tests in `migration.test.ts`).
2. **Lossless, additive migrations.** New fields default in through
   the sanitizers; existing entities and values are never rewritten
   in meaning. A migration must load every older supported version.
3. **Preserve before overwrite.** When load migrates or repairs data,
   the original raw payload is copied to the backup slot first; if
   that write fails, autosave for that document stays blocked (B-27).
4. **Newer is unsupported, not corrupt.** Data written by a newer app
   version is reported and preserved, never mangled or replaced.
5. **Repair, don't drop.** Referential-integrity repair re-IDs
   duplicates and cleans dangling references deterministically;
   entities are dropped only when their parent is gone (M11 value
   model) and the repair is counted and surfaced.
6. **Tests per version.** `migration.test.ts` loads fixtures from
   every schema version; new schema versions add a fixture and a
   round-trip test before release.

## Version history

| Schema | Milestone | Change                                                                                                                  |
| ------ | --------- | ----------------------------------------------------------------------------------------------------------------------- |
| v1     | v1.0.0    | Raw state JSON, no envelope                                                                                             |
| v2     | M1        | Envelope `{schemaVersion, appVersion, exportedAt, data}`                                                                |
| v3     | M2        | Activity documentation, subtask expected output, extended metrics, workspace currency                                   |
| v4     | M3        | User-defined bottleneck thresholds                                                                                      |
| v5     | M5        | 5S `completedAt` completion history                                                                                     |
| v6     | M11       | Startup profile, products/services, customer segments/outcomes, product pillars, KPIs, activity -> outcome/pillar links |

Workspace-level changes that are not document schema carry their own
version fields and migrate independently. M12: the startup registry
(format v1) migrates the legacy single workspace by verified copy
into the first startup's namespace, keeping legacy keys as the
pre-migration backup; failure falls back to legacy operation and
retries. The vault (format v1) is new data, no migration needed.
