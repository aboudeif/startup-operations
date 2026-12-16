# Product Requirements — Startup Operations

Baseline v1.1.2; completed at v2.0.0 (M20, Release G). Every
milestone M10–M20 is delivered; the authoritative list with
acceptance criteria is `docs/MASTER_ROADMAP.md`, and the definition
of done (§10) is verified by the final comprehensive test pass
(`docs/TESTING_STRATEGY.md`).

## Delivered through M10

Value-chain planner (lanes, activities, RACI roles, subtasks,
metrics), flow map + analysis, reports/bottlenecks/handoff readiness,
5S management, backup/restore with transaction-like safety, recovery
flows, undo, accessibility, desktop builds (Windows/macOS/Linux).

## M11 — Startup Context & Domain Model (delivered)

- **Startup Profile:** name, logo (image upload, capped, stored with
  the data), industry, business model, stage, founding date,
  description, vision, mission, value proposition, objectives.
- **Industry Templates:** SaaS, E-commerce, Marketplace, Software
  Agency, Manufacturing, Professional Services, Education, Media &
  Content, Other/Custom. Each suggests processes (lanes), roles,
  activities, and KPIs. The user selects exactly what to add;
  applying never overwrites or deletes existing work and is
  idempotent; everything added stays editable.
- **Product & Value Model:** Product/Service -> Value Proposition ->
  Customer Outcome -> Product Pillar -> Activities, with customer
  segments and KPIs. Activities link to customer outcomes and product
  pillars from the activity editor; the Products tab shows the chain
  and coverage gaps.
- **Compatibility:** pre-M11 workspaces migrate losslessly (storage
  schema v6); profile/context default empty.

## M12 — Multi-Startup & Secure Storage (delivered)

Create/open/edit/delete (confirmed, data-loss warning)/switch
startups with isolation and per-startup backup/restore; encrypted
internal document storage (WebCrypto, master password + recovery
code), protected backups, device-transfer recovery, documented
threat model. Local-first throughout: no backend, no accounts.

## M13–M20 (delivered)

M13 activity/role documentation, M14 tasks/execution, M15 contacts,
M16 5S & continuous improvement, M17 history/audit, M18 live
roadmap, M19 unified calendar, M20 operational intelligence &
reporting with Dashboard (local rule-based analytics, no AI, no
invented indicators; `docs/REPORTING.md`). See MASTER_ROADMAP for
acceptance criteria per milestone and RELEASE_NOTES.md for the
release mapping.
