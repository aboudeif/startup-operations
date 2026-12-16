# Product Vision — Startup Operations

Startup Operations is a local-first workspace for running a startup:
the founder defines the business (profile, products, value), designs
how it operates (lanes, activities, roles), executes and improves it
(tasks, 5S, history), and sees whether execution matches the plan
(roadmap, calendar, reports) — in one place, on their own device.

The goal is a clear relation between planning, execution, and
results: data is not static documentation, it is the actual operating
state of the company. Every module reads from a single source of
truth (MASTER_ROADMAP §2.3); views never fork the data they display.

## Principles

- **Local-first.** No backend, no account, no tracking. The user owns
  their data and backups. Web and desktop run the same app.
- **Multi-startup.** Each startup is an isolated workspace (M12);
  switching never mixes data.
- **Modular.** Profile, products, operations, tasks, contacts, 5S,
  history, roadmap, calendar, reports, and secure documents are
  separate modules with explicit relations, not duplicated features.
- **Data integrity first.** Versioned storage, safe migrations,
  backup preservation, transaction-like restore, and recovery flows
  outrank new features (M10).
- **Honest UI.** No fake functionality: every visible control works,
  formulas are shown, and missing data is reported as missing.
- **Extensible, not bloated.** Cloud sync, collaboration, and AI
  intelligence are future independent decisions (Intelligence
  Studio), never silent scope creep in the core.

Full plan: `docs/MASTER_ROADMAP.md`. Requirements:
`docs/PRODUCT_REQUIREMENTS.md`.

Status: delivered at v2.0.0 (M20, Release G) — the full workspace
above is implemented local-first; AI-powered intelligence remains
the future independent Intelligence Studio, by design.
