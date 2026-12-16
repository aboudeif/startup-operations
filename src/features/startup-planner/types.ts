import type {
  CurrencyCode,
  FlowStepKind,
  IndustryId,
  MeasurementPeriod,
  ProductKind,
  StartupStage,
} from "../../config/app-config";

export type {
  CurrencyCode,
  FlowStepKind,
  IndustryId,
  MeasurementPeriod,
  ProductKind,
  StartupStage,
};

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

/**
 * One node of an activity's own flow map (M13): start/end markers,
 * actions, decisions, and handoffs, in execution order. Inputs/outputs
 * are per-step (the activity-level fields summarize the whole), the
 * responsible role is a central Role reference, and dependencies point
 * at other activities this step waits on or hands to.
 */
export interface ActivityFlowStep {
  id: string;
  kind: FlowStepKind;
  title: string;
  description: string;
  roleId: string | null;
  inputs: string;
  outputs: string;
  dependencyActivityIds: string[];
}

export interface Activity {
  id: string;
  name: string;
  typeId: string;
  /** Purpose / description: why this activity exists. */
  description: string;
  /** Objective (M13): the measurable aim this activity serves. */
  objective: string;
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
  /**
   * Product & Value Model links (M11): the customer outcomes this
   * activity exists to produce, and the product pillars it supports.
   * Empty for pre-v6 data and for internal activities.
   */
  customerOutcomeIds: string[];
  productPillarIds: string[];
  /** Related products/services directly (M13), beyond outcome links. */
  productIds: string[];
  /** SOP records documenting this activity (M13). */
  sopIds: string[];
  /** This activity's own flow map, in order (M13). */
  flowSteps: ActivityFlowStep[];
}

export interface ChainType {
  id: string;
  name: string;
  color: string;
}

/**
 * A central role definition (M13, docs/ROLE_MODEL.md): defined once,
 * referenced by every activity (RACI), subtask, and flow step.
 * `summary` is the legacy one-liner (pre-v7); `purpose` is the fuller
 * statement and falls back to `summary` when empty. Related
 * activities, inputs/outputs, and handoffs are derived from the
 * activities — never copied here — so they cannot drift.
 * `manualDescription` is the user's own role description; the
 * generated description is computed on demand and never overwrites it.
 */
export interface Role {
  id: string;
  name: string;
  summary: string;
  purpose: string;
  /** Manual responsibilities, one per line. */
  responsibilities: string;
  skills: string;
  authority: string;
  /** Role this role reports to, or null (top / not set). */
  reportsToRoleId: string | null;
  kpiIds: string[];
  sopIds: string[];
  manualDescription: string;
}

/**
 * A standard operating procedure record (M13, minimal): the written
 * procedure itself. Activities and roles link to it by ID; the full
 * SOP & Knowledge module is a later milestone, so this record stays
 * deliberately small (title/purpose/steps) without fake workflow.
 */
export interface Sop {
  id: string;
  title: string;
  purpose: string;
  /** Procedure steps, one per line. */
  steps: string;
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

/** One strategic objective of the startup (M11; roadmap link in M18). */
export interface StartupObjective {
  id: string;
  title: string;
  description: string;
}

/**
 * Startup Profile (M11): the business context every other module reads.
 * All fields are optional in practice — a half-filled profile is still
 * data — and pre-v6 workspaces migrate to the empty profile.
 */
export interface StartupProfile {
  name: string;
  /** Inline data URL (LOGO_LIMITS in app-config), or null when unset. */
  logoDataUrl: string | null;
  /** Industry template ID, or "" when not chosen yet. */
  industry: IndustryId | "";
  /** Free text, e.g. "Subscription", "Commission", "Project fees". */
  businessModel: string;
  stage: StartupStage | "";
  /** ISO calendar date (YYYY-MM-DD), or "" when unset. */
  foundingDate: string;
  description: string;
  vision: string;
  mission: string;
  /** The startup-level value proposition (per-product ones live on Product). */
  valueProposition: string;
  objectives: StartupObjective[];
}

/** A customer segment the startup serves (M11). */
export interface CustomerSegment {
  id: string;
  name: string;
  description: string;
}

/**
 * A product or service (M11). Head of the value chain:
 * Product/Service -> Value Proposition -> Customer Outcome ->
 * Product Pillar -> Activities (docs/DOMAIN_MODEL.md).
 */
export interface Product {
  id: string;
  name: string;
  kind: ProductKind;
  description: string;
  valueProposition: string;
  /** Target customer segments (CustomerSegment IDs). */
  segmentIds: string[];
}

/** The result a customer gets from a product (M11). */
export interface CustomerOutcome {
  id: string;
  productId: string;
  title: string;
  description: string;
  /** Segment this outcome is for, or null for all of the product's. */
  segmentId: string | null;
}

/**
 * A product pillar (M11): a capability/theme under one customer
 * outcome that activities support. Distinct from the legacy planning
 * pillars (`AppState.pillars`, selected labels shown as header badges).
 */
export interface ProductPillar {
  id: string;
  outcomeId: string;
  name: string;
  description: string;
}

/** A key performance indicator (M11; suggested by industry templates). */
export interface Kpi {
  id: string;
  name: string;
  /** How it is measured — a KPI without a definition is a slogan. */
  definition: string;
  target: string;
  unit: string;
  /** Product it belongs to, or null for a startup-wide KPI. */
  productId: string | null;
}

export interface AppState {
  types: ChainType[];
  roles: Role[];
  pillars: string[];
  activities: Activity[];
  settings: WorkspaceSettings;
  /** Startup context (M11, schema v6). */
  profile: StartupProfile;
  products: Product[];
  customerSegments: CustomerSegment[];
  customerOutcomes: CustomerOutcome[];
  productPillars: ProductPillar[];
  kpis: Kpi[];
  /** SOP records (M13, schema v7). */
  sops: Sop[];
}
