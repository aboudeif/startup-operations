import type { CurrencyCode, MeasurementPeriod } from "../../config/app-config";

export type { CurrencyCode, MeasurementPeriod };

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
  /** Required: the editor refuses to save a subtask without a title. */
  title: string;
  ownerRoleId: string | null;
  status: SubtaskStatus;
  /** What "done" produces, so a teammate can verify completion. */
  expectedOutput: string;
  /** Notes / instructions (SOP hints) for whoever executes the step. */
  notes: string;
}

/**
 * Operational metrics for one activity. Time and cost are per single
 * execution; frequency says how often it runs per measurement period.
 * See METRIC_LIMITS in src/config/app-config.ts for the full definitions.
 */
export interface ActivityMetrics {
  /** Actual execution time, hours per run. */
  time: number;
  /** Planned/target execution time, hours per run; null = no target. */
  expectedTime: number | null;
  /** Execution cost per run, in the workspace currency. */
  cost: number;
  /** Self-assessed efficiency, 0-100 percent. */
  efficiency: number;
  /** Runs per measurement period; null = not tracked. */
  frequency: number | null;
  measurementPeriod: MeasurementPeriod;
}

export interface Activity {
  id: string;
  name: string;
  typeId: string;
  /** Purpose / description: why this activity exists. */
  description: string;
  /** What starts the activity (event, schedule, request, threshold). */
  trigger: string;
  /** Inputs the activity consumes (free text, one per line). */
  inputs: string;
  /** Outputs the activity produces (free text, one per line). */
  outputs: string;
  /** Expected outcome: the result that means the activity succeeded. */
  expectedOutcome: string;
  /** Execution steps summary; detailed steps live in subtasks. */
  executionSteps: string;
  /** Manual risk status set by the user (not auto-detected). */
  warning: WarningLevel;
  wastes: WasteKey[];
  metrics: ActivityMetrics;
  /** Dependencies: IDs of activities this one connects to ("Connects To"). */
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

/** User-defined bottleneck thresholds (docs/BOTTLENECK_RULES.md). */
export interface BottleneckSettings {
  /** Efficiency (%) below which an activity is flagged. */
  lowEfficiencyPercent: number;
  /** Time above this multiple of its baseline is flagged. */
  highTimeFactor: number;
  /** Optional absolute ceiling in hours/run; null = disabled. */
  absoluteTimeHours: number | null;
}

/** Workspace-wide settings, persisted inside the planner document. */
export interface WorkspaceSettings {
  /** Currency label for all costs; relabels amounts, never converts. */
  currency: CurrencyCode;
  bottleneck: BottleneckSettings;
}

export interface AppState {
  types: ChainType[];
  roles: Role[];
  pillars: string[];
  activities: Activity[];
  settings: WorkspaceSettings;
}
