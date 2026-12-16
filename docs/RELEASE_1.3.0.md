# Startup Operations v1.3.0 — Release C (M13)

## Highlights

- **Organized activity documentation** — the activity editor is split
  into navigable sections (Overview, Inputs & outputs, Execution,
  Metrics & risk, Roles, Products & outcomes, SOPs, Flow map,
  Dependencies & links) with a fixed full-width bottom bar, so
  Save/Cancel are always reachable and never overlap content. New:
  activity objective and direct related-product links.
- **Central Role Documentation** — a Roles tab where each role is
  defined once: purpose, responsibilities, skills, authority,
  reporting line (cycle-safe), KPIs, and SOPs. Related activities,
  inputs/outputs, and handoffs are derived from the workspace.
- **Generated role description with sources** — built automatically
  from responsibilities, RACI, subtasks, flow steps, handoffs, and
  outputs; every line shows where it came from. Your manual
  description is preserved exactly and never overwritten.
- **Activity Flow Map** — map the steps inside one activity (start,
  actions, decisions, handoffs, end) with responsible roles,
  inputs/outputs, and dependencies. The Operations Flow Map stays on
  the Reports page.
- **SOP records** — minimal central SOPs (title/purpose/steps) linked
  from activities and roles, created inline in the editor or managed
  in the Roles tab. Linked 5S improvement tasks show in the activity;
  general tasks (M14) and improvement actions (M16) come later.
- **Bidirectional navigation** — activity ↔ role documentation, with
  your unsaved editor draft kept across the round trip.

## Upgrading

Install over v1.2.0: data migrates automatically (storage schema v7)
and the pre-migration payload is preserved in the backup slot.
Multi-startup isolation is unchanged — documentation and SOPs belong
to their startup workspace. Download a backup first anyway
(Setup -> Backup & portability).
