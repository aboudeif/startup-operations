# Contributing

Thanks for your interest in Startup Operations.

## Setup

Requires Node 22+.

```bash
npm install
npm run dev
```

Desktop development additionally needs a Rust toolchain
(https://rustup.rs) and the Tauri prerequisites for your OS
(https://tauri.app/start/prerequisites/); then `npm run desktop:dev`.

## Before you open a pull request

Run the full check suite — CI runs the same commands:

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run build:desktop
```

## Code conventions

- **Centralized configuration** — app name, URLs, storage keys,
  thresholds, and layout constants live in `src/config/app-config.ts`;
  no magic numbers or environment-dependent values in components.
- **Data separate from code** — domain data (lanes, roles, pillars,
  wastes, palette) lives in
  `src/features/startup-planner/constants.ts`, and pure computations
  (sanitizing, validation, flow geometry, 5S summary) live in their own
  modules with unit tests beside them.
- **Strings in translation files** — new user-facing text goes in
  `src/config/i18n-en.ts` (add a sibling file for a new language).
- **No invented data** — the app must never fabricate metrics or
  relationships; unknown stays unknown.
- **Backward-compatible storage** — data saved by older versions must
  keep loading; new fields get safe defaults in the sanitizers.
- Keep the web and desktop builds both working; the desktop bundle must
  stay fully offline-capable, and the live web deployment config
  (`vercel.json`) must not break.
- `src/components/ui/` is vendored shadcn/ui — avoid editing it beyond
  formatting.

## Reporting bugs

Open a GitHub issue with steps to reproduce, expected vs. actual
behaviour, and your platform/browser. For security issues, see
[SECURITY.md](SECURITY.md).
