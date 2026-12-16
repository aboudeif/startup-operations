import { REQUIRED_DOCUMENTS, type RequiredDocument } from "../../config/app-config";
import type { SaveResult } from "./envelope";

/**
 * Per-document save state (B-29).
 *
 * The planner and the 5S board are separate stored documents with
 * separate save results. The old single shared status let one
 * document's successful save flip the header to "Saved" while the
 * other document's last save had failed (e.g. planner quota failure
 * masked by the next 5S autosave) — a false claim about the only copy
 * of the user's data. State is therefore tracked per required
 * document and aggregated honestly:
 *
 * - `saved` only when EVERY required document's latest save succeeded;
 * - `error` when any required document's latest save failed;
 * - `recovery` when any required document is preserved awaiting
 *   recovery (its original must not be overwritten);
 * - `pending` otherwise (not yet saved in this session — never shown
 *   as "Saved").
 *
 * Pure functions, so every transition is unit-testable without a DOM.
 */

export type DocumentSaveStatus = "pending" | "saved" | "error" | "recovery";

export interface DocumentSaveState {
  status: DocumentSaveStatus;
  /** When this document last saved successfully (null = not this session). */
  lastSavedAt: Date | null;
  /** Failure classification of the latest save, when status is `error`. */
  failureReason: "quota" | "unavailable" | "unknown" | null;
}

export type WorkspaceSaveState = Record<RequiredDocument, DocumentSaveState>;

export function initialSaveState(): WorkspaceSaveState {
  const pending = (): DocumentSaveState => ({
    status: "pending",
    lastSavedAt: null,
    failureReason: null,
  });
  return { planner: pending(), fiveS: pending() };
}

/** Record one document's save result; the other document is untouched. */
export function recordSaveResult(
  state: WorkspaceSaveState,
  document: RequiredDocument,
  result: SaveResult,
  now: Date = new Date(),
): WorkspaceSaveState {
  const next: DocumentSaveState = result.ok
    ? { status: "saved", lastSavedAt: now, failureReason: null }
    : {
        status: "error",
        lastSavedAt: state[document].lastSavedAt,
        failureReason: result.reason,
      };
  return { ...state, [document]: next };
}

/**
 * Mark a document as preserved-for-recovery, or clear that mark.
 * Clearing returns the document to `pending` (not `saved`): recovery
 * ends only when a replacement has actually been saved, which the
 * caller records with {@link recordSaveResult}.
 */
export function recordRecovery(
  state: WorkspaceSaveState,
  document: RequiredDocument,
  inRecovery: boolean,
): WorkspaceSaveState {
  const current = state[document];
  if (inRecovery) {
    if (current.status === "recovery") return state;
    return { ...state, [document]: { ...current, status: "recovery", failureReason: null } };
  }
  if (current.status !== "recovery") return state;
  return { ...state, [document]: { ...current, status: "pending" } };
}

export interface AggregateSaveState {
  status: DocumentSaveStatus;
  /** Latest per-document save time; only set when status is `saved`. */
  lastSavedAt: Date | null;
  /** Required documents whose latest save failed. */
  failedDocuments: RequiredDocument[];
  /** Required documents preserved awaiting recovery. */
  recoveryDocuments: RequiredDocument[];
  /** Required documents not yet saved in this session. */
  pendingDocuments: RequiredDocument[];
}

export function aggregateSaveState(state: WorkspaceSaveState): AggregateSaveState {
  const failedDocuments = REQUIRED_DOCUMENTS.filter((doc) => state[doc].status === "error");
  const recoveryDocuments = REQUIRED_DOCUMENTS.filter((doc) => state[doc].status === "recovery");
  const pendingDocuments = REQUIRED_DOCUMENTS.filter((doc) => state[doc].status === "pending");
  if (recoveryDocuments.length > 0) {
    return {
      status: "recovery",
      lastSavedAt: null,
      failedDocuments,
      recoveryDocuments,
      pendingDocuments,
    };
  }
  if (failedDocuments.length > 0) {
    return {
      status: "error",
      lastSavedAt: null,
      failedDocuments,
      recoveryDocuments,
      pendingDocuments,
    };
  }
  if (pendingDocuments.length > 0) {
    return {
      status: "pending",
      lastSavedAt: null,
      failedDocuments,
      recoveryDocuments,
      pendingDocuments,
    };
  }
  const times = REQUIRED_DOCUMENTS.map((doc) => state[doc].lastSavedAt?.getTime() ?? 0);
  return {
    status: "saved",
    lastSavedAt: new Date(Math.max(...times)),
    failedDocuments,
    recoveryDocuments,
    pendingDocuments,
  };
}
