export type WasteKey =
  | "transport"
  | "inventory"
  | "motion"
  | "waiting"
  | "overproduction"
  | "overprocessing"
  | "defects";

export type WarningLevel = "green" | "yellow" | "red";
export type ResponsibilityLevel = "accountable" | "responsible" | "consulted" | "informed";
export type SubtaskStatus = "planned" | "active" | "done";

export interface ActivityRoleAssignment {
  roleId: string;
  responsibility: ResponsibilityLevel;
}

export interface Subtask {
  id: string;
  title: string;
  ownerRoleId: string | null;
  status: SubtaskStatus;
  notes: string;
}

export interface Activity {
  id: string;
  name: string;
  typeId: string;
  description: string;
  warning: WarningLevel;
  wastes: WasteKey[];
  metrics: { time: number; cost: number; efficiency: number };
  flow: string[];
  roles: ActivityRoleAssignment[];
  subtasks: Subtask[];
}

export interface ChainType {
  id: string;
  name: string;
  color: string;
}

export interface Role {
  id: string;
  name: string;
  summary: string;
}

export interface AppState {
  types: ChainType[];
  roles: Role[];
  pillars: string[];
  activities: Activity[];
}
