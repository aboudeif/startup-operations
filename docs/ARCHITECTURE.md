# Architecture — Startup Operations

One React + TypeScript app (TanStack Start prerender for web, static
SPA bundle inside Tauri 2 for desktop). No backend: all state lives
on the device.

## Layers

```text
src/config/app-config.ts    Central config: keys, schema versions,
                            limits, enums, thresholds (no magic
                            numbers elsewhere — Technical Req. §6)
src/config/i18n-en.ts       All user-facing strings
src/features/startup-planner/
  types.ts / five-s-types.ts  Domain types (React-free)
  domain.ts, bottleneck.ts, analytics.ts, flow-analysis.ts,
  value-model.ts, industry-templates.ts, deletions.ts,
  integrity.ts, validation.ts
                            Pure domain logic: rules, relations,
                            templates, repair. Unit-tested, no React,
                            no storage.
  envelope.ts               Versioned storage envelope + payload
                            classification (valid/corrupt/unsupported)
  storage.ts, 5sService.ts  Per-document sanitize/load/save
  startup-registry.ts       Multi-startup index, migration, isolation
  vault-crypto.ts           Vault encryption (WebCrypto, storage-free)
  vault-store.ts            IndexedDB ciphertext persistence
  storage-service.ts        The interface components use: load, save,
                            import, export, backup, restore
                            (transaction-like), migration, recovery
  components/*.tsx          Tabs and editors; read/write through the
                            page's commit functions, never storage
  startup-planner-page.tsx  Owns workspace state, autosave guards
                            (recovery / backup preservation / restore
                            recovery), header, navigation
```

## Rules

- Domain logic is React-free and storage-free; components render and
  dispatch, they do not decide business rules.
- Relations are stored once, on the child; reverse views are derived
  (`value-model.ts`, flow analysis, reports).
- Mutations persist first, then report success; save state is
  per-document and never claims "Saved" after a failed save.
- Corrupt or newer-schema data is preserved and surfaced through the
  recovery flow, never overwritten with defaults.
- Each startup gets its own storage service bound to its namespaced
  keys; the page swaps services on switch and reloads through the
  same load path, so recovery guards are identical per startup.
- New modules (M11 profile/products, M12 startups/documents) follow
  the same split: config + strings + pure domain + storage service +
  tab component.
- Analytics (M20) are pure derivations in `intelligence.ts` over the
  same source records; the Dashboard and Reports store nothing.
  Navigation follows MASTER_ROADMAP §5 with established labels
  (mapping in `docs/REPORTING.md`).

Data movement: `docs/DATA_FLOW.md`. Storage format:
`docs/STORAGE_SCHEMA.md`. Migrations: `docs/MIGRATION_STRATEGY.md`.
