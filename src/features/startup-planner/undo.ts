import type { Workspace } from "./integrity";

/**
 * Undo snapshots for reversible operations (M6, plan Phase 6).
 *
 * A snapshot is a deep copy of the whole workspace (planner + 5S)
 * taken immediately before a deletion. Restoring it brings back the
 * exact prior state — including flow links, RACI assignments, and 5S
 * owner/source references that the deletion cleaned up — rather than
 * trying to re-insert a single entity and re-derive its relations.
 * Both directions clone, so later edits can never mutate a snapshot
 * that is still offered for undo, and restoring twice is safe.
 */
export type UndoSnapshot = Workspace;

export function createUndoSnapshot(workspace: Workspace): UndoSnapshot {
  return structuredClone(workspace);
}

export function restoreUndoSnapshot(snapshot: UndoSnapshot): Workspace {
  return structuredClone(snapshot);
}
