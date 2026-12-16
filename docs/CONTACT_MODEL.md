# Contact Model — Contacts & Relationships (M15)

Implemented in M15 (storage schema v9). Code:
`src/features/startup-planner/contacts.ts` (pure domain logic,
React-free), `components/contacts-tab.tsx` (UI), types in `types.ts`,
enums/layout in `src/config/app-config.ts`, strings in
`src/config/i18n-en.ts`.

## Contacts are data, not accounts

`AppState.contacts[]` (`Contact`) holds people and organizations the
startup has relationships with, inside that startup's isolated
workspace document. Contacts cannot sign in; there are no user
accounts, passwords, or permissions attached to them. Executor /
assignee identity recorded elsewhere (tasks, executions) is likewise
recorded data, not authentication.

## Types and profile

Kind: `person` or `organization`. Type: customer, potential
customer, supplier, partner, investor, stakeholder, mentor, advisor,
employee, contractor, professional contact, or custom (with a
free-text label). Profile: name, organization (written name and/or a
linked organization contact), related companies, position, email,
phone, website, address, notes, and interaction history. The list
supports type classification (with per-type counts) and free-text
search over profile fields.

## Relations (single source of truth)

Stored on the contact: `roleIds[]` (roles held), `activityIds[]`,
`productIds[]`, `organizationContactId`, `relatedCompanyIds[]`, and
`interactions[]` (each optionally linked to a task/activity).
Derived, never copied: related tasks (`task.contactId`, stored since
M14 and validated from v9), executions performed
(`execution.executorContactId`), organization members, and role
holders. The profile shows all of these from their source records.

## Role vs Contact separation

A Role is a central definition (purpose, responsibilities, authority,
KPIs — `docs/ROLE_MODEL.md`); a Contact is a person/organization who
may hold several roles at once. Changing a holder edits contacts
only (`assignRoleHolder`, optionally exclusive) and never modifies
the Role. Deleting a role unlinks it from holders; deleting a
contact keeps its roles, tasks, and executions (unlinked).

## Interaction history

Each interaction records when, kind (meeting/call/email/message/
note/other), summary, notes, and optional related task/activity.
History is shown newest first; the list shows the last interaction
date. Deleting a contact deletes its history with it (undoable);
deleting a linked task/activity unlinks the interaction, keeping the
history entry.

## Network Map

A deterministic radial SVG (no physics): contacts and organizations
on the outer ring, roles held and activities on the inner ring, edges
for holds-role, works-at (organization membership), related-company,
and activity participation. Every edge is also listed as text under
the map for accessibility. Rendering is capped
(`NETWORK_MAP.maxNodes`) for readability; the list view always shows
every contact, and truncation is reported, never silent.

## Integrity and deletions

Sanitize defaults pre-v9 data to no contacts and coerces
kind/type/interaction enums; self-company links are dropped.
`validateWorkspace`/`repairWorkspace` cover duplicate contact IDs and
dangling role/activity/product/organization/company/interaction
links, plus task/execution contact references. Centralized deletions
unlink instead of destroying (activity/role/product deletion clears
contact links; contact deletion unlinks tasks/executions and other
contacts' company links). All deletions are undoable.

## Acceptance (M15)

Contacts CRUD + classification (all types incl. custom), profile with
interaction history, linked activities/roles/tasks/products/
companies, Network Map (people/organizations/relations/roles held),
Role vs Contact separation with holder changes, local data not user
accounts. Covered by `contacts.test.ts` and `e2e/contacts.spec.ts`.
