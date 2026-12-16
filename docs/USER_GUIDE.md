# User Guide — Startup Operations

Startup Operations (branded **Startup Planner** in the app) helps a solo
founder design how the business runs, assign who owns what, and hand it
off clearly. This guide describes the app as it actually behaves in
v2.0.0, on the web (https://startup.opensaashub.com/) and in the desktop
app — both are the same app.

## The local-first model (read this first)

- There is **no account, no backend, and no tracking**. Your data lives
  in your browser's (or the desktop app's) local storage **on your
  device** and is saved automatically as you work. The header shows
  "Saved on this device" with the time, or a warning if saving fails.
- Data survives reloads, browser restarts, and closing/reopening the
  desktop app. It does **not** sync between browsers, devices, or the
  web and desktop copies — move it with a backup file (see
  [Backup & restore](#backup-restore-and-moving-data)).
- Private/incognito windows and "clear site data" can discard local
  storage. Download a backup regularly, and always before updating.
- If stored data is ever damaged or was written by a newer version of
  the app, the app **preserves it and shows a recovery panel** instead
  of replacing it with empty defaults (see
  [Recovery](#if-something-goes-wrong-recovery)).

## Getting started

A new workspace starts with five operating lanes (Inbound Logistics,
Operations, Outbound Logistics, Marketing & Sales, Service) and a few
starter roles, and no activities. The app opens on the **Dashboard**.
The tabs are **Dashboard**, **Startup**, **Products**, **Planner**,
**Roles**, **Tasks**, **Contacts**, **5S Management** (shown as "5S"
on phones), **Roadmap**, **Calendar**, **History**, **Reports**,
**Documents**, and **Setup**. Use the header switcher
to move between startups, or **Manage startups** to create, rename,
back up, restore, or delete them.

A practical order:

1. **Startup** — fill in your startup profile, or start from an
   industry template and add only the suggestions you want.
2. **Products** — define products/services, customer segments,
   customer outcomes, product pillars, and KPIs.
3. **Setup** — rename/add lanes to match your business, define roles,
   pick product pillars, set your currency.
4. **Planner** — add activities to lanes; open each activity to document
   it, assign RACI roles, add subtasks, link "Connects To", and link
   the customer outcomes/pillars it serves.
5. **Reports** — check bottlenecks, handoff readiness, and the flow map.
6. **5S Management** — run workplace-improvement tasks through Sort →
   Sustain.

## Dashboard

The landing tab: your startup at a glance. The **operational health
score** is a weighted mean of activity health, task completion,
execution success, improvement progress, 5S completion, roadmap
progress, and handoff readiness — the formula and each component's
record count are shown, and components without data are excluded
rather than counted as zero. Below it: KPIs, upcoming calendar
entries, overdue tasks, activities needing attention, bottlenecks,
roadmap progress, improvement status, and recent history, each with
a **View all** link to its tab. The Flow Map itself lives on
Reports; the Dashboard links to it. Everything is derived live from
your records — nothing on the Dashboard is stored separately.

## Startup profile & industry templates

The **Startup** tab holds your startup's identity: name and logo
(shown in the header), industry, business model, stage, founding
date, description, vision, mission, value proposition, and
objectives. Edits save with **Save profile**.

**Industry Templates** suggest processes (lanes), roles, activities,
and KPIs for nine industries. Tick exactly what to add, then apply:
templates only add, they never overwrite or delete your work, and
applying the same template twice adds nothing the second time.
Everything added can be edited or deleted like anything you created.

## Products & value model

The **Products** tab connects what you sell to why it matters:
Product/Service -> Value Proposition -> Customer Outcome -> Product
Pillar -> Activities. Add customer segments, products/services with
their value proposition and target segments, outcomes under each
product, and pillars under each outcome. Link activities to outcomes
and pillars in the activity editor (**Customer Value Links**); the
Products tab then shows which activities serve each outcome/pillar
and flags outcomes nobody serves yet. KPIs (optionally per product)
live here too. Deleting a product/outcome/pillar asks first and
unlinks activities instead of deleting them.

## Multiple startups

Each startup is a fully isolated workspace — its own profile,
products, planner, 5S board, and secure documents. Your existing
data became your first startup automatically. Create more from
**Manage startups** in the header; switch with the header dropdown.
Deleting a startup asks for confirmation and permanently removes
only that startup's data (download its backup first from the manager
if you might need it). Per-startup backup/restore in the manager
moves one startup without touching the others.

## Secure documents

The **Documents** tab is an encrypted vault for this startup's
business, financial, legal, contract, product, SOP, and report
files. Set a master password (at least 10 characters) and save the
one-time recovery code somewhere safe: **if you lose both, the
documents cannot be recovered** — nobody can reset them for you.
Files (up to 25 MB each) are encrypted before storage, names
included; the vault locks manually, on startup switch, and after 15
minutes idle. Export a **protected vault backup** or a
**password-protected workspace backup** to move to another device;
both are safe to transfer because they contain only ciphertext.
Planner/5S data itself is not encrypted on the device — see
`docs/SECURITY_MODEL.md` for exactly what is and is not protected.

## Setup

- **Operating Lanes** — add, rename, recolour, or delete lanes. Deleting
  a lane also deletes its activities; the confirmation dialog tells you
  exactly what is affected (activities removed, flow links cleaned, 5S
  tasks unlinked but kept). Deletions can be undone (see below).
- **Roles** — add roles with a name and summary. Deleting a role
  unassigns it from activities, subtasks, and 5S tasks (nothing else is
  deleted). Setup also lists **activities without an accountable owner**
  and the **role distribution** (how many activities each role is
  Accountable/Responsible/Consulted/Informed on, plus subtasks owned).
- **Product Pillars** — choose the value dimensions that matter to your
  customers; selected pillars stay visible in the header.
- **Workspace settings** — currency (EGP by default; changing it
  relabels amounts, it never converts them) and **bottleneck
  thresholds** (low-efficiency percent, high-time factor, optional
  absolute time ceiling — see [Reports](#reports)).
- **Backup & portability** — download a backup, export the full
  workspace, restore from a backup, and see approximate on-device
  storage usage. See [Backup & restore](#backup-restore-and-moving-data).

## Planner

Activities are cards inside their lane, showing owner, time, cost,
efficiency, role count, subtask completion, open subtasks, waste tags,
and risk status as text (Healthy / At Risk / Critical).

- **Add activity** — use the "Add activity" button at the bottom of a
  lane, type a name, press Enter. Then click the card to document it.
- **Activity editor** — everything about one activity:
  - **Name** (required) and **business lane**.
  - **Purpose / description** — why the activity exists.
  - **Trigger** — what starts it. **Inputs / outputs** — what it
    consumes and produces (one per line). **Expected outcome** — the
    result that means it succeeded. **Execution steps** — a summary;
    detailed steps belong in subtasks.
  - **Risk status** — your own judgement (Healthy / At Risk / Critical).
    This is _manual_ risk; Reports keeps it separate from automatically
    detected bottlenecks.
  - **Metrics** — time and cost are **per single run** of the activity.
    _Expected time_ is your planned target per run (optional; used for
    actual-vs-expected and bottleneck baselines). _Efficiency_ is a
    self-assessed 0–100%. _Frequency_ + _measurement period_ (per-run,
    daily, weekly, monthly) describe how often it runs; totals are only
    ever grouped within one period, never summed across periods.
  - **RACI assignments** — assign roles as **Accountable** (owns the
    outcome and final decision — exactly one per activity),
    **Responsible** (does the work — can be several), **Consulted**
    (advises), or **Informed** (kept in the loop). The editor warns if
    there is no Accountable, several Accountable, or no Responsible;
    warnings don't block saving.
  - **Subtasks** — the documented steps: title (required — a blank
    title blocks saving), owner role, status (Planned / Active / Done),
    expected output, and notes/instructions. The card and editor show
    completion as "N of M subtasks done (P%)".
  - **Lean waste tags** — tag the wastes this activity risks (Transport,
    Inventory, Motion, Waiting, Overproduction, Overprocessing,
    Defects).
  - **Connects To** — link to the activities this one hands off to.
    Links may go to a later lane, back to an earlier lane (rework /
    returns), or within the same lane; branching to several next steps
    is fine.
- **Deleting** an activity, lane, role, or 5S task asks for confirmation
  with the impact spelled out, then offers **Undo** — in the toast or
  with Ctrl/Cmd+Z — restoring the exact prior workspace, including flow
  links, assignments, and 5S references. Reset (below) is the one
  destructive action with no undo.
- On phones, lanes stack vertically and header actions (Export, Import,
  Reset, Meet Us) live under the **Actions** button.

## Roles & SOPs

The **Roles** tab is the central documentation for each role: purpose,
responsibilities, skills, authority, who it reports to, linked KPIs
and SOPs. Related activities, inputs/outputs, and handoffs are derived
from your workspace — click an activity to open it. The **generated
role description** is built from responsibilities, RACI assignments,
subtasks, flow steps, handoffs, and outputs, with the source shown for
every line; your **manual description** is kept exactly as written and
is only replaced if you copy the generated text into it. SOP records
(title/purpose/steps) are managed at the bottom of the Roles tab and
linked from activities and roles.

In the activity editor, use the section buttons at the top to jump
between Overview, Inputs & outputs, Execution, Metrics & risk, Roles,
Products & outcomes, SOPs, Flow map, and Dependencies & links. The
**Flow map** section maps the steps inside the activity (start,
actions, decisions, handoffs, end); the whole-operations Flow Map
stays on Reports. Opening a role's documentation from the editor keeps
your unsaved edits — go back through the role's related activities.
Save/Cancel stay fixed at the bottom of the editor at every size.

## Reports

Reports is read-only analysis computed from your planner and 5S data:

- **KPIs** — activities, time/cost per run (grouped by measurement
  period), detected bottlenecks, handoff readiness, 5S completion.
- **Operational health summary** — manual risk counts, detected
  bottlenecks, unowned activities, most frequent waste, average handoff
  readiness, most loaded role.
- **Detected bottlenecks** — computed by rules, each finding showing its
  reason, severity, the activity's own efficiency, and a suggested
  investigation:
  - _Low efficiency_ — below your threshold (default 50%).
  - _High execution time_ — above a baseline × factor (default 1.5×).
    The baseline is the activity's own expected duration if set,
    otherwise the median of its lane peers (needs at least 2 peers);
    unlike activities are never compared against a global average. An
    optional absolute ceiling (hours per run) can also flag activities.
  - _Missing accountable owner._
    Thresholds are yours to change in Setup. Full rules:
    [docs/BOTTLENECK_RULES.md](BOTTLENECK_RULES.md).
- **Operational risk summary** — the activities _you_ marked At Risk or
  Critical. Your judgement, kept separate from detected bottlenecks.
- **Actual vs expected time** — for activities with an expected duration.
- **Handoff readiness** — a 0–100 score per activity (accountable owner,
  responsible executor, purpose, execution instructions, expected
  outputs, subtask documentation, status clarity), averaged for the
  workspace, with the formula shown in the app and the missing criteria
  listed per activity. See
  [docs/HANDOFF_READINESS.md](HANDOFF_READINESS.md).
- **Role load** and **Lean waste frequency** (count and share of
  activities).
- **5S reporting** — completion, overdue summary, priority distribution,
  8-week completion trend, and per-section progress.
- **Operational intelligence** — local rule-based reports over your
  real records (no AI, no invented indicators): startup overview
  health score, activity health, task completion/on-time/cycle time,
  execution success, paired planned-vs-actual time and cost,
  operational cost, handoff analytics, process efficiency, role
  workload, bottleneck indicators, improvement progress with
  measured before/after effect, **root-cause analysis** (improvement
  actions grouped by their recorded root cause, with recurrence),
  roadmap progress, monthly trends, and historical comparison.
  Pick a period (all time / 30 / 90 / 365 days); every metric shows
  its formula and record count, and a metric without data reads
  "Unavailable" instead of a made-up number. See
  [docs/REPORTING.md](REPORTING.md). Record a root cause when
  editing an improvement action (5S tab or activity editor) to link
  problems to their cause.
- **Flow Map** (top of this Reports page, under the summary
  indicators) — your activities as nodes in lane columns, arrows
  following the real "Connects To" direction: solid = downstream,
  dashed amber = back-link to an earlier lane, dotted = same lane,
  dashed border = independent (no links — visibility only, not a
  problem). Click/tap a node to see its details and highlight incoming
  (green) and outgoing connections; "Open activity" (or double-click)
  opens the editor. Zoom with the buttons or Ctrl/⌘+scroll (plain scroll moves the
  page); **Fit to screen** and **Reset view** are separate toolbar
  actions; drag to pan; click empty space to deselect.
  Keyboard: Tab to a node, Enter selects, arrow keys move to related
  activities, `+`/`−` zoom, `0` fits. **Flow analysis** below the map
  lists independent activities, starting/end points, branching and
  converging, complex handoffs (cross-lane owner changes, lane skips,
  back-links), circular dependencies, and the critical operational path
  (longest chain by total execution time per run). See
  [docs/FLOW_MAP.md](FLOW_MAP.md).

## 5S Management

Five sections — **Sort, Set in Order, Shine, Standardize, Sustain** —
each a task list with progress. A task has a title, owner role (or
Unassigned), priority (low/medium/high), due date, and completion state.

- **Create** tasks as free text in any section, or from a planner
  activity. Each section's collapsed "Owner, priority & due date for
  new tasks" row sets those fields for the tasks you create next. Creating from an activity copies its name and keeps a
  "From activity" link for reference — after that the task is
  independent: renaming or completing one side does not change the
  other, and deleting the source activity keeps the task and clears the
  link. Deleting the owner role unassigns the task.
- **Move** tasks by drag & drop, or with each task's **Move to** menu —
  the touch and keyboard alternative. A move can never duplicate a task.
- **Edit** validates in place (blank title, impossible due date, deleted
  owner, invalid priority are explained, not silently fixed).
- **Due dates** are calendar days: open tasks show "Overdue by N days"
  or due-today badges; completed tasks show their completion date and
  are never overdue.
- **Improvement Actions** — below the board, continuous-improvement
  actions with their source (activity, execution, bottleneck, Lean
  waste, performance issue, or manual), problem/objective/proposed
  action, owner, priority, status, target date, and expected vs
  actual impact. Create them here or from an activity's Improvements
  section, an execution row in Tasks, or a bottleneck/performance
  row in Reports. Completing one captures the activity's current
  metrics as "after" and compares them with the "before" snapshot
  from creation. They are independent of 5S tasks — nothing syncs
  automatically — and deleting the source activity keeps the action
  and its history.
- **Reporting** — summary panel, overdue list, priority distribution,
  8-week completion trend, and section/overall progress, mirrored in
  Reports. **Export JSON** downloads the board plus a report block; the
  file stays restorable as a 5S board. See [docs/FIVE_S.md](FIVE_S.md).

## History

The **History** tab shows this startup's operational history,
recorded automatically as you work:

- **Startup timeline** — process and role changes, executions,
  improvements, achievements, tasks, and product changes, newest
  first, filterable by category and activity, including roadmap
  initiative/milestone/outcome changes.
- **Execution history** — who executed (recorded name/role, not an
  account), when, result, duration vs expected, problems, and who
  received each handoff.
- **Historical performance** — actual vs expected per activity,
  weekly trend, and measured improvement results.
- **Historical snapshots** — immutable copies of activity
  documentation/flow/roles, SOPs, roles, and the operating model,
  taken on important changes. View any old version, or restore it
  into the live record; restoring snapshots the current version
  first and is itself recorded. Deleting an activity never deletes
  its history. Each activity's editor also has a History section.

## Roadmap

The **Roadmap** tab links strategic objectives → product pillars →
products → initiatives → milestones → activities → tasks →
improvement actions → expected outcomes. Add an initiative or
milestone, link the real work, choose how progress is measured
(weighted, tasks, activities, improvements, outcomes, or manual),
and set planned dates: progress, status (planned / in progress /
blocked / delayed / completed), planned-vs-actual variance, the
timeline, and objective rollups update live from the linked records.
Nothing is copied — completing a task in Tasks moves the roadmap.
Changes are recorded in History. See
[docs/ROADMAP_MODEL.md](ROADMAP_MODEL.md).

## Calendar

The **Calendar** tab shows every dated record of this startup —
tasks, executions and activity reviews, improvements, 5S due dates,
role handoffs and routines, contact meetings and follow-ups,
roadmap milestones, SOP reviews, and startup/performance-review
events — in Monthly, Weekly, Daily, Agenda, and Timeline views,
filterable by module, role, and contact. Entries are live views of
their source records: drag an entry to another day (or edit its
date) and the source record changes; **Open original** jumps to the
owning module. Create events (meetings, launches, performance
reviews) and tasks from the calendar, set recurrence and local
reminders, pick the display time zone, and export an `.ics` file
for Google/Outlook/Apple Calendar. See
[docs/CALENDAR_MODEL.md](CALENDAR_MODEL.md).

## Backup, restore, and moving data

Full details: [docs/BACKUP_RESTORE.md](BACKUP_RESTORE.md). In short:

- **Download backup** (Setup → Backup & portability) saves
  `startup-operations-backup-YYYY-MM-DD.json` — planner, 5S board, and
  theme in one versioned file. **Export full workspace** writes the same
  contents as `startup-operations-workspace.json`.
- **Restore from backup** validates the file first: invalid files are
  rejected with nothing changed; a backup from a newer app version is
  rejected as unsupported (update the app — it is never downgraded); an
  older backup migrates losslessly. You see a summary (date, format
  version, counts) and confirm before anything is replaced. The replaced
  data is preserved on-device, and the restore itself can be undone.
- The same backup file restores identically in the web and desktop apps
  — that is the supported way to move between them, or to a new device.
- Header **Export/Import** moves only the planner document
  (`startup-planner.json`), kept for compatibility with older export
  files, including v1.0.0 raw exports. Import validates and repairs
  broken references, and keeps the replaced planner restorable.
- **Reset** (header/Actions) clears planner and 5S data and their
  on-device backups after confirmation; theme is kept. There is no
  undo — export a backup first.

## Updating

- **Web:** a new deployment keeps the same origin, so your data carries
  over. **Desktop:** installing a newer version over the old one keeps
  the same app identifier, so your data persists.
- Data written by older versions (including v1.0.0) **migrates
  automatically and losslessly** on first load; new fields get sensible
  defaults. Data written by a _newer_ version is preserved untouched
  with an update-the-app message — never downgraded or overwritten.
- Either way, download a backup before updating.

## Desktop app

Download from the
[latest release](https://github.com/aboudeif/startup-operations/releases/latest):
Windows `.exe` setup or `.msi`, macOS universal `.dmg` (or `.tar.gz`),
Linux `.AppImage` / `.deb` / `.rpm`. Verify against `SHA256SUMS.txt`.
The app works fully offline.

Installers are **unsigned**: on Windows, SmartScreen may ask — choose
**More info → Run anyway**. On macOS, if Gatekeeper blocks the app,
right-click it and choose **Open**, or run
`xattr -dr com.apple.quarantine "/Applications/Startup Operations.app"`.

## If something goes wrong (recovery)

If a stored document is corrupt or from a newer schema, autosave for
that document stops, the original payload is preserved, and a recovery
panel offers:

1. **Restore backup** — restore the on-device backup slot (written
   before migrations, repairs, imports, and restores).
2. **Export damaged data** — download the original payload exactly as
   stored, for safekeeping or support.
3. **Start fresh** — explicit confirmation; starts from defaults while
   the original payload stays in the backup slot.

Save failures (for example a full browser storage quota) are reported
with an export-a-backup warning; the app never claims success for a
save that failed. Storage format and migration details:
[docs/STORAGE_SCHEMA.md](STORAGE_SCHEMA.md).

## Accessibility and keyboard

- Full keyboard operation: tabs, forms, dialogs (focus returns to the
  opener), 5S Move-to menus, and the flow map (Tab/Enter/arrows/`+`/`−`/`0`).
- Ctrl/Cmd+Z undoes the last deletion or restore (suppressed while
  typing in a field).
- Labelled fields, visible focus indicators, status shown as text not
  colour alone, reduced-motion support, WCAG AA contrast in both
  themes, and a skip link. Dark mode is the moon toggle in the header.

## Tasks, executions & routines

The **Tasks** tab is for general operational work — separate from 5S
improvement tasks. Create tasks with status, priority, dates, an
assigned role/person, related activity/product, dependencies,
recurrence, attachment links, a checklist, and comments. Switch
between List, Board, Calendar, My Tasks (set "I act as" to your
role), Overdue, Upcoming, By Activity, By Role, and By Startup
views — they all show the same tasks. Completing a recurring task
creates its next occurrence.

Below the tasks, record **activity executions**: each actual run with
start/end, executor, actual duration/cost, outcome, blockers, and
handoffs. Planned (activity definition) vs actual is compared for
you; actuals never overwrite the definition. **Routines** cover
daily tasks, weekly reviews, recurring activities, and checklists;
reminders for overdue/upcoming work appear at the top of the tab
(on this device only).

## Contacts & relationships

The **Contacts** tab keeps the people and organizations your startup
deals with — customers, suppliers, partners, investors, mentors,
team members, and custom types. Each contact has a profile (contact
info, organization, position, notes), links to roles they hold,
activities, tasks, products, and companies, and an interaction
history (meetings, calls, emails, notes). The **Network Map** shows
people and organizations connected to their roles, activities, and
companies. Contacts are local data in this startup's workspace, not
user accounts — nobody signs in as a contact, and changing who holds
a role never changes the role itself.

## FAQ

- **Where is my data?** In local storage on this device/browser (web)
  or in the desktop app's webview storage. Nowhere else — there is no
  server copy. Back it up.
- **Can I use it offline?** Yes — the desktop app is fully offline; the
  web app needs the page loaded once, after which your data is local.
- **Why is an activity not flagged as a bottleneck?** Time findings need
  a baseline: set an expected duration, or have at least two other
  activities in the same lane. Independent (unlinked) activities are
  never flagged just for being unlinked.
- **Does completing a 5S task complete the activity?** No — the link is
  provenance only; the two are independent after creation.
- **I opened my data in an older app version.** It is preserved and the
  recovery panel explains a newer app wrote it. Update the app; do not
  start fresh unless you mean to.
