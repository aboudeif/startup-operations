# Startup Operations

A value chain management tool for startup planning: analyze activities
linked to roles, find bottlenecks, see the operations flow map, and run
5S management — with all data saved on your device.

**Live app:** https://startup.opensaashub.com/ (branded **Startup
Planner**)

![Startup Operations — operations flow map](docs/images/flow-map.jpg)

## What it does

Startup Operations helps a solo founder design how the business runs,
assign who owns what, and hand it off clearly. It combines a value
chain planner with operational discipline tools in one local-first app:

- **Planner (value chain board)** — organize activities into operating
  lanes (Inbound Logistics, Operations, Outbound Logistics, Marketing &
  Sales, and Service by default; fully editable in Setup). Each activity
  carries time, cost, and efficiency metrics, a Healthy / At Risk /
  Critical status, and Lean waste tags (the seven wastes: Transport,
  Inventory, Motion, Waiting, Overproduction, Overprocessing, Defects).
- **Activity analysis linked to roles** — every activity gets a RACI
  assignment (Accountable, Responsible, Consulted, Informed) and
  documented subtasks with owner roles and statuses, so a future
  teammate can pick the work up with context.
- **Operations flow map** — link activities with "Connects To" and see
  the whole chain as a flow map across lanes, including links back to
  earlier lanes.
- **Reports & bottlenecks** — KPI totals (activities, time, cost),
  automatic bottleneck detection (critical status, low efficiency, or
  high cycle time), Lean waste frequency, handoff readiness, role load,
  and 5S completion.
- **5S management** — Sort, Set in Order, Shine, Standardize, and
  Sustain boards. Add your own tasks or pull them from planner
  activities, give each an owner role, priority, and due date, and drag
  tasks through the 5S cycle with progress reporting.
- **Product pillars** — pick the value dimensions that matter to your
  customers (Functionality, Usability, Reliability, Performance, and
  more) and keep them visible in the header.
- **Import / export** — your planner data is a single JSON file you can
  back up, share, or move between the web and desktop versions; the 5S
  board exports its own JSON report.
- **Dark mode** and a responsive layout with mobile quick actions.

Everything runs in your browser (or the desktop app): data is stored in
`localStorage` on your device, there is no account, no backend, and no
tracking.

## Desktop app

Download the installer for your platform from the
[latest release](https://github.com/aboudeif/startup-operations/releases/latest):
Windows (`.exe` / `.msi`), macOS (`.dmg`), and Linux (`.AppImage` /
`.deb` / `.rpm`). Verify downloads against `SHA256SUMS.txt` in the same
release.

The desktop build is a [Tauri 2](https://tauri.app) shell around the
exact same React app, bundled as a static SPA — it works fully offline.

> **Unsigned builds:** installers are not code-signed yet. On macOS, if
> Gatekeeper blocks the app, right-click it and choose **Open**, or run
> `xattr -dr com.apple.quarantine "/Applications/Startup Operations.app"`.
> On Windows, SmartScreen may ask for confirmation — choose **More info
> → Run anyway**.

## Tech stack

- [React 19](https://react.dev) + [TypeScript](https://www.typescriptlang.org)
  (strict)
- [TanStack Start / Router](https://tanstack.com/start) on
  [Vite 7](https://vite.dev) — static SPA for both the web deployment
  and the desktop bundle
- [Tailwind CSS 4](https://tailwindcss.com) +
  [shadcn/ui](https://ui.shadcn.com) (Radix primitives) +
  [Lucide](https://lucide.dev) icons
- [Tauri 2](https://tauri.app) for the desktop app
- [Vitest](https://vitest.dev) for unit tests

## Run locally

Requires Node 22+.

```bash
npm install
npm run dev        # web dev server
```

Other scripts:

```bash
npm run build          # production web build (dist/client)
npm run build:desktop  # static SPA bundle for Tauri (dist/client/index.html)
npm run desktop:dev    # Tauri desktop in dev mode (needs Rust toolchain)
npm run desktop:build  # Tauri installers for your platform
npm run typecheck      # tsc --noEmit
npm run lint           # eslint
npm test               # vitest unit tests (incl. migration)
npm run test:integration # integration + migration scenarios
npm run test:e2e       # Playwright E2E + axe accessibility (desktop bundle)
```

## Project structure

- `src/config/app-config.ts` — centralized configuration: app name,
  URLs, storage keys, thresholds, and layout constants.
- `src/config/i18n-en.ts` — English UI strings for the planner feature.
- `src/features/startup-planner/` — the planner, reports, flow map,
  setup, and 5S management feature (components, storage/sanitizing,
  validation, flow geometry, and unit tests beside the logic).
- `src/components/ui/` — vendored shadcn/ui components.
- `src-tauri/` — Tauri 2 desktop shell.
- `e2e/` — Playwright E2E + accessibility suite (see `docs/TESTING.md`).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Security reports:
[SECURITY.md](SECURITY.md). Release history: [CHANGELOG.md](CHANGELOG.md).

## License

[Apache-2.0](LICENSE) © Abdallah Aboudeif
