# Testing Strategy — Startup Operations

The strategy behind the suites; `docs/TESTING.md` is the operational
reference (commands, coverage map, CI). MASTER_ROADMAP §6 areas are
all covered; the final comprehensive verification ran at M20
(Release G, v2.0.0) per the execution amendment: one checklist, code
written to completion under Technical Requirements §6, a §6 audit
after each milestone, and comprehensive tests once at the end.

## Principles

1. **Domain logic is pure and React-free** (`src/features/startup-planner/*.ts`),
   so rules are unit-tested directly with real-shaped fixtures —
   no mocks of our own modules.
2. **Realistic scale and shape.** Verification includes a large
   seeded workspace render (E2E) and synthetic payloads larger than
   real user data where limits exist; small-fixture-only green is
   not accepted as proof.
3. **Failure paths are first-class**: storage quota/failure, corrupt
   and newer-schema payloads, interrupted restore rollback, vault
   tampering, wrong password/recovery code.
4. **Migration chain**: every supported schema version (v1 raw
   through v13) loads losslessly into the current schema (v14);
   newer-than-current is reported unsupported, never mangled.
5. **Cross-module contract**: each MASTER_ROADMAP §4 example is an
   explicit test in `cross-module.test.ts`, driving the real domain
   modules together.
6. **Accessibility is gated**: axe-core (WCAG 2.0/2.1 A+AA) on every
   tab surface including Dashboard and Reports intelligence; zero
   critical/serious violations.
7. **No invented data in tests either**: analytics tests assert
   `null`/unavailable for missing source data, not defaults.

## Suites

| Suite       | Command                                  | Scope                                                                |
| ----------- | ---------------------------------------- | -------------------------------------------------------------------- |
| Unit        | `npm test`                               | Domain, storage, migration chain, vault crypto, analytics, integrity |
| Integration | `npm run test:integration`               | Cross-module scenarios + migration, named separately for attribution |
| E2E + a11y  | `npm run test:e2e`                       | Playwright over the desktop SPA bundle + axe scans                   |
| Typecheck   | `npm run typecheck`                      | TypeScript strict                                                    |
| Lint/format | `npm run lint`                           | ESLint + Prettier (0 errors; vendored-ui warnings documented)        |
| Builds      | `npm run build`, `npm run build:desktop` | Web prerender + Tauri static bundle                                  |
| Audit       | CI `audit` job                           | `npm audit`, fails on high/critical (`scripts/check-audit.mjs`)      |

## Coverage by §6 area

Data integrity, storage failure, backup/restore, migration,
cross-module relations, snapshot integrity, calendar-source sync,
drag & drop (5S board, calendar reschedule, flow interactions),
multi-startup isolation, encryption & recovery, desktop external
links, Windows icons (bundling config + release assets), responsive
(mobile viewport project), accessibility (axe). Human checks that
only a real device can settle are listed in each release note —
they are never claimed as verified by automation.
