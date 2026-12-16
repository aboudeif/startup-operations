# Operations Flow Map — Startup Operations

Implemented in M4 (stabilization Phase 3). Code:
`src/features/startup-planner/flow-analysis.ts` (React-free analysis),
`flow-geometry.ts` (pure layout/edge geometry), and
`components/flow-map.tsx` (rendering + interaction, at the top of
the Reports page under the summary indicators — its original page;
Abdullah's 2026-12-16 correction superseded the M10 move to the
Planner page).
Viewport constants live in `FLOW_MAP` in `src/config/app-config.ts`;
all strings in `STRINGS.flow` in `src/config/i18n-en.ts`.

## Visualization

- Nodes sit in lane columns. Within a lane they are ordered by the
  barycenter of their neighbours (forward/backward sweeps over
  normalized rows) to reduce crossing connections; shorter columns are
  vertically centered against the tallest lane. Nodes never leave
  their lane.
- Long activity names wrap to two lines (word-aware, ellipsis only
  when they still cannot fit); the full name is the node tooltip and
  its accessible label.
- Reciprocal/parallel edges take a lane offset so they do not draw on
  top of each other; same-lane links bow out to the side; back-links
  leave/enter on the facing edges (arrowhead always at the target).
- Relationship type is shown by line style + legend, by tooltip, and
  as a label on edges incident to the selected/hovered node:
  **downstream** (solid, to a later lane), **back-link** (dashed
  amber, returns to an earlier lane), **same-lane** (dotted).
- Unconnected activities are visible with a dashed border and an
  "independent" badge. Branching/converging nodes show in/out counts.
  Branching (one activity handing off to several) and back-links to
  earlier lanes are fully supported by the model and rendering.

## Interaction

- Click/tap a node: selects it, shows activity details (lane, risk
  status, time/cost/efficiency, owner, roles, subtasks) and highlights
  incoming (green) and outgoing connections while dimming the rest.
  "Open activity" (or double-click) opens the activity editor.
- Incoming/outgoing lists in the details panel navigate to related
  activities; analysis lists do the same.
- Zoom in/out (buttons, Ctrl/⌘+mouse wheel or trackpad pinch —
  plain wheel scrolls the page), Fit to Screen (whole graph
  visible) separated from Reset View (100% default), and pan by
  dragging (mouse or touch; a short press still selects).
  Clicking empty space, pressing Esc, or the panel close button
  deselects and restores every node to full opacity; pan-dragging
  does not deselect. Selected-node details open inside the map.
- Keyboard: Tab to a node, Enter/Space selects, ArrowRight moves to
  the first outgoing activity, ArrowLeft to the first incoming,
  ArrowUp/Down within the lane, `+`/`-` zoom, `0` fits. Nodes expose
  an accessible label with lane and in/out counts.

## Analysis (`analyzeFlow`, React-free)

- **Independent** activities (no links either way) are listed for
  visibility only — some activities are independent by nature and are
  **not** flagged as problems.
- **No incoming** = flow starting points; **no outgoing** = end
  points (the same set as "without dependencies": in this model the
  declared dependencies are the outgoing "Connects To" links).
- **Branching/converging**: out-degree or in-degree ≥ 2.
- **Complex handoffs**: a link that crosses lanes while the
  accountable owner changes, skips a lane, or loops back to an
  earlier lane. Reasons are listed per handoff.
- **Circular dependencies**: strongly connected sets (Tarjan), shown
  as loops.
- **Critical operational path**: the directed chain with the greatest
  total execution time per run (DP over the SCC condensation, so
  cycles contribute their members' time once and cannot loop
  forever). Ties break toward more steps, deterministically.
- Dangling/duplicate links (already integrity-repaired on load) are
  ignored by analysis instead of crashing it.
