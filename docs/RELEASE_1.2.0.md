# Startup Operations v1.2.0 — Release B (M11 + M12)

## Highlights

- **Startup Profile** — name, logo, industry, business model, stage,
  founding date, description, vision, mission, value proposition,
  objectives. Your startup identity shows in the header.
- **Industry Templates** — nine industries with suggested processes,
  roles, activities, and KPIs. You choose exactly what to add;
  templates never overwrite your work.
- **Product & Value Model** — Product/Service -> Value Proposition ->
  Customer Outcome -> Product Pillar -> Activities, with customer
  segments and KPIs. Link activities to the customer outcomes they
  serve.
- **Multiple startups** — create, open, rename, delete, and switch
  between isolated startup workspaces. Your existing workspace
  becomes your first startup automatically; per-startup
  backup/restore included.
- **Secure documents** — an encrypted vault per startup
  (AES-256-GCM, master password + recovery code) for business,
  financial, legal, contract, product, SOP, and report files, with
  protected backups for device transfer and auto-lock. Read
  `docs/SECURITY_MODEL.md` — including the honest limits: planner
  data is not encrypted on the device, and losing both the password
  and recovery code loses the vault by design.

## Upgrading

Install over v1.1.x: data migrates automatically (storage schema
v6, startup registry v1) and the pre-migration workspace is kept as a
backup on the device. Download a backup first anyway
(Setup -> Backup & portability).

Desktop builds remain unsigned: on Windows choose
"More info -> Run anyway" if SmartScreen asks; on macOS right-click
the app and choose Open. Verify downloads against SHA256SUMS.txt.
