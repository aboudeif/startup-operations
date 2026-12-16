# Startup Operations v1.4.0 — Release D (M14–M15)

## Highlights

- **Operational Tasks** — a general task module independent of 5S:
  title/description/status/priority/start/due/completion dates,
  assigned role/person/contact, related activity/product (roadmap
  link stored ready for M18), dependencies (cycle-safe, with
  blocked-by), recurrence (daily/weekly/monthly — completing spawns
  the next occurrence), attachment links, checklist, and comments.
  Views: List, Board, Calendar, My Tasks, Overdue, Upcoming,
  By Activity, By Role, By Startup — all over the same records.
- **Activity executions (actuals)** — record each actual run
  (start/end, executor role/person/contact, actual duration/cost,
  outcome, blockers, notes, handoffs). Planning (the activity
  definition) and actuals stay separate, with a planned-vs-actual
  comparison; history survives activity deletion via a name snapshot.
- **Daily/weekly routines** — daily tasks, weekly reviews, recurring
  activities, and routine checklists with local reminders (in-app,
  plus optional browser notifications). No server, no account.
- **Contacts & Relationships** — customers, potential customers,
  suppliers, partners, investors, stakeholders, mentors, advisors,
  employees, contractors, professional and custom types; people or
  organizations; profile with contact info, notes, and interaction
  history; linked activities, roles, tasks, products, and companies.
- **Network Map** — people and organizations connected to the roles
  they hold, activities they take part in, organization membership,
  and related companies (with a text list of every relation).
- **Role vs Contact separation** — a contact can hold several roles;
  changing who holds a role never changes the role definition.
  Contacts are local data in your startup workspace, not user
  accounts.

## Upgrading

Install over v1.3.0: data migrates automatically (storage schema
v8 for tasks/executions/routines, v9 for contacts) and the
pre-migration payload is preserved in the backup slot.
Multi-startup isolation is unchanged — tasks, executions, routines,
and contacts belong to their startup workspace. The Operations Flow
Map stays on the Reports page. Download a backup first anyway
(Setup -> Backup & portability).
