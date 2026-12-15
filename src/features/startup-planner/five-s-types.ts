import type { LucideIcon } from "lucide-react";

export type FiveSSectionKey = "sort" | "setInOrder" | "shine" | "standardize" | "sustain";

export const FIVE_S_SECTION_KEYS: FiveSSectionKey[] = [
  "sort",
  "setInOrder",
  "shine",
  "standardize",
  "sustain",
];

export type FiveSPriority = "low" | "medium" | "high";

export const FIVE_S_PRIORITIES: FiveSPriority[] = ["low", "medium", "high"];

export const DEFAULT_FIVE_S_PRIORITY: FiveSPriority = "medium";

export interface FiveSTask {
  id: string;
  title: string;
  completed: boolean;
  /**
   * ISO timestamp of the latest completion, or null while open (M5,
   * schema v5). Set when the task is completed, cleared when reopened;
   * legacy completed tasks migrate with `updatedAt` as the estimate.
   * This is the completion history behind the trend report.
   */
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  /** Planner role responsible for the task, or null when unassigned. */
  ownerRoleId: string | null;
  /** Due date as an ISO calendar date (YYYY-MM-DD), or null when unset. */
  dueDate: string | null;
  priority: FiveSPriority;
  sourceActivityId?: string;
  sourceSubtaskId?: string;
}

export interface FiveSState {
  sort: FiveSTask[];
  setInOrder: FiveSTask[];
  shine: FiveSTask[];
  standardize: FiveSTask[];
  sustain: FiveSTask[];
}

export interface FiveSSectionMeta {
  key: FiveSSectionKey;
  title: string;
  subtitle: string;
  icon: LucideIcon;
  accentClass: string;
}
