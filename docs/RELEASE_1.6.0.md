# Startup Operations v1.6.0 — Release F (M18–M19)

## Highlights

- **Live Roadmap (M18)** — a new Roadmap tab linking strategic
  objectives → product pillars → products → initiatives → milestones
  → activities → tasks → improvement actions → expected outcomes.
  Progress and status (planned / in progress / blocked / delayed /
  completed) are computed live from the linked records by the
  measurement rule you choose per item (weighted, tasks, activities,
  improvements, outcomes, or explicit manual %). Timeline,
  dependencies, planned-vs-actual variance, objective rollups, and
  per-item history from the audit trail. The roadmap stores links
  only — completing a task in Tasks moves the roadmap; nothing is
  copied. See `docs/ROADMAP_MODEL.md`.
- **Unified Calendar (M19)** — a new Calendar tab with every dated
  record of the startup: tasks, activity executions and reviews,
  improvements, 5S due dates, role handoffs and routines, contact
  meetings and follow-ups, roadmap milestones, SOP reviews, startup
  and performance-review events. Monthly / Weekly / Daily / Agenda /
  Timeline views, filters by module/role/contact, overdue and
  upcoming panels, create event/task from the calendar, drag-drop
  rescheduling that edits the source record, open-original
  navigation, recurrence, local reminders, IANA time zones, and
  `.ics` export for Google/Outlook/Apple Calendar (no external
  account or dependency). See `docs/CALENDAR_MODEL.md`.

## Upgrading

Install over v1.5.0: data migrates automatically (storage schema
v12 for the roadmap, v13 for the calendar) and the pre-migration
payload is preserved in the backup slot. Multi-startup isolation is
unchanged — roadmap and calendar belong to their startup workspace.
Download a backup first anyway (Setup -> Backup & portability).

Desktop builds are unsigned: on Windows choose "More info -> Run
anyway" if SmartScreen asks; on macOS right-click the app and choose
Open. Verify downloads against `SHA256SUMS.txt`.
