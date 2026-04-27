import type { LucideIcon } from "lucide-react";

export type FiveSSectionKey = "sort" | "setInOrder" | "shine" | "standardize" | "sustain";

export interface FiveSTask {
  id: string;
  title: string;
  completed: boolean;
  createdAt: string;
  updatedAt: string;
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
