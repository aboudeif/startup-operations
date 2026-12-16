# Role Model — Startup Operations (M13, schema v7)

A role is defined **once** in the Roles tab (central Role
Documentation) and referenced everywhere else: activity RACI
assignments, subtask owners, flow-step responsibility, 5S task owners.
Editing the role updates every view; nothing copies role text into
activities.

## Stored fields

Name, one-line summary (legacy), purpose, responsibilities (one per
line), skills, authority, reports-to (another role; cycles are
prevented in the editor and repaired on load), linked KPIs (`kpiIds`),
linked SOPs (`sopIds`), and the manual role description.

## Derived (never stored)

- **Related activities** — RACI assignments + owned subtasks + owned
  flow steps, each linking back to the activity editor (bidirectional
  navigation; an unsaved activity draft survives the round trip).
- **Inputs / outputs** — gathered from those activities and the role's
  own flow steps, each line keeping its source activity.
- **Handoffs** — "Connects To" links out of assigned activities plus
  dependency links on flow steps the role owns.
- **Direct reports** — roles whose reports-to points here.

## Generated description

`generateRoleDescription` (domain, React-free, string-free) builds the
description from manual responsibilities, RACI assignments, owned
subtasks, owned flow steps, handoffs, and produced outputs. Every
generated line is shown **with its source** (e.g. "Source: RACI
assignment on Pack orders"). The manual description is stored
separately and is never overwritten by generation; copying the
generated text into it is an explicit user action.

## SOPs

SOP records (title/purpose/steps) live centrally under the Roles tab
and link from both activities and roles. Deleting an SOP unlinks it
everywhere with an impact count and undo. The full SOP & Knowledge
module remains a later milestone; this record is deliberately minimal
and fully real — no placeholder workflow.
