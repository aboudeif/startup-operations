import type {
  ContactKind,
  ContactType,
  CurrencyCode,
  ExecutionOutcome,
  InteractionKind,
  FlowStepKind,
  AuditEntityKind,
  CalendarEventKind,
  AuditEventKind,
  AuditSource,
  ImprovementPriority,
  ImprovementSourceKind,
  ImprovementStatus,
  IndustryId,
  MeasurementPeriod,
  SnapshotKind,
  ProductKind,
  RoutineCadence,
  RoadmapMeasurementRule,
  RoutineKind,
  StartupStage,
  TaskPriority,
  TaskRecurrence,
  TaskStatus,
} from "../../config/app-config";
import type { FiveSSectionKey } from "./five-s-types";

export type {
  AuditEntityKind,
  AuditEventKind,
  CalendarEventKind,
  AuditSource,
  ContactKind,
  ContactType,
  CurrencyCode,
  ExecutionOutcome,
  InteractionKind,
  FlowStepKind,
  ImprovementPriority,
  ImprovementSourceKind,
  ImprovementStatus,
  IndustryId,
  MeasurementPeriod,
  ProductKind,
  RoutineCadence,
  RoadmapMeasurementRule,
  RoutineKind,
  SnapshotKind,
  StartupStage,
  TaskPriority,
  TaskRecurrence,
  TaskStatus,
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
  /** Next planned execution date (M19 calendar), or "". */
  nextExecutionDate: string;
  /** Next activity review date (M19 calendar), or "". */
  reviewDate: string;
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
  /** Next review/update date (M19 calendar), or "". */
  reviewDate: string;
  /** Role owning the review (M19), or null. */
  ownerRoleId: string | null;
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
  /**
   * The role the local user acts as (M14): "My Tasks" filters by it.
   * This is a view preference recorded as data, not an account.
   */
  myRoleId: string | null;
  /** IANA time zone for calendar display (M19); "" = device local. */
  calendarTimeZone: string;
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
  /** Operational tasks (M14, schema v8), independent of 5S tasks. */
  tasks: OperationalTask[];
  /** Activity execution records (M14, schema v8). */
  executions: ExecutionRecord[];
  /** Daily/weekly routines (M14, schema v8). */
  routines: Routine[];
  /** Contacts & relationships (M15, schema v9). */
  contacts: Contact[];
  /** Improvement Actions (M16, schema v10), independent of 5S tasks. */
  improvements: ImprovementAction[];
  /** Audit trail (M17, schema v11); execution records stay separate. */
  auditEvents: AuditEvent[];
  /** Immutable historical snapshots (M17, schema v11). */
  snapshots: HistoricalSnapshot[];
  /** Live Roadmap initiatives (M18, schema v12). */
  roadmapInitiatives: RoadmapInitiative[];
  /** Live Roadmap milestones (M18, schema v12). */
  roadmapMilestones: RoadmapMilestone[];
  /** Expected outcomes measured against actuals (M18, schema v12). */
  expectedOutcomes: ExpectedOutcome[];
  /** Standalone calendar events (M19, schema v13). */
  calendarEvents: CalendarEvent[];
}

/** One checklist line inside a task or routine (M14). */
export interface ChecklistItem {
  id: string;
  title: string;
  done: boolean;
}

/** A link attached to a task (M14); files themselves live in the vault. */
export interface TaskAttachment {
  id: string;
  label: string;
  /** http(s) URL, validated on save and on import. */
  url: string;
}

/** A comment / note on a task (M14). Author is recorded data. */
export interface TaskComment {
  id: string;
  authorName: string;
  body: string;
  /** ISO timestamp. */
  createdAt: string;
}

/**
 * A general operational task (M14, docs/TASK_MODEL.md) — independent
 * of 5S improvement tasks, which keep their own board/document.
 * Dates are local ISO calendar dates (YYYY-MM-DD) or "" when unset;
 * `completedAt` is an ISO timestamp or null. Relations are IDs into
 * this startup's workspace (single source of truth): activity,
 * product, assigned role. `contactId` (M15) and `roadmapItemId`
 * (M18) are stored as opaque IDs already so those modules link
 * without a schema change; until then they are preserved verbatim.
 * `assignedPersonName` records a person who is not (yet) a contact.
 */
export interface OperationalTask {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  startDate: string;
  dueDate: string;
  completedAt: string | null;
  assignedRoleId: string | null;
  assignedPersonName: string;
  contactId: string | null;
  activityId: string | null;
  productId: string | null;
  roadmapItemId: string | null;
  /** Tasks that must finish before this one (cycle-safe). */
  dependencyTaskIds: string[];
  recurrence: TaskRecurrence;
  /** Every N days/weeks/months (TASK_RECURRENCE_LIMITS). */
  recurrenceInterval: number;
  /** Last date a recurring occurrence may start, or "". */
  recurrenceEndDate: string;
  attachments: TaskAttachment[];
  checklist: ChecklistItem[];
  comments: TaskComment[];
  createdAt: string;
  updatedAt: string;
}

/** One handoff recorded during an execution (M14). */
export interface ExecutionHandoff {
  id: string;
  toRoleId: string | null;
  toPersonName: string;
  note: string;
  /** ISO timestamp, or "" when not recorded. */
  at: string;
}

/**
 * One actual run of an activity (M14): planning (the Activity
 * definition and its expected metrics) vs actual (this record) are
 * deliberately separate. `activityNameSnapshot` keeps history
 * readable after the activity is deleted; `activityId` then clears.
 */
export interface ExecutionRecord {
  id: string;
  activityId: string | null;
  activityNameSnapshot: string;
  taskId: string | null;
  /** ISO timestamps; endedAt "" while still running / unrecorded. */
  startedAt: string;
  endedAt: string;
  executorRoleId: string | null;
  executorName: string;
  /** Contact who executed (M15 link, opaque ID until then). */
  executorContactId: string | null;
  /** Actual duration in minutes; null = derive from start/end. */
  actualDurationMinutes: number | null;
  /** Actual cost of this run, workspace currency. */
  actualCost: number;
  outcome: ExecutionOutcome;
  outcomeNotes: string;
  blockers: string;
  notes: string;
  handoffs: ExecutionHandoff[];
  createdAt: string;
}

/**
 * A daily/weekly routine (M14): a standing operational rhythm with
 * its own checklist and a local reminder time. Completing it stamps
 * `lastCompletedDate`; it becomes due again on its next cadence day.
 */
export interface Routine {
  id: string;
  title: string;
  kind: RoutineKind;
  cadence: RoutineCadence;
  /** Weekday for weekly routines (0 = Sunday); ignored when daily. */
  weekday: number;
  activityId: string | null;
  roleId: string | null;
  checklist: ChecklistItem[];
  /** Local reminder time "HH:MM", or "" for none. */
  reminderTime: string;
  notes: string;
  enabled: boolean;
  /** ISO calendar date of last completion, or "". */
  lastCompletedDate: string;
  createdAt: string;
  updatedAt: string;
}

/** One interaction-history entry on a contact (M15). */
export interface ContactInteraction {
  id: string;
  /** ISO timestamp of the interaction. */
  at: string;
  kind: InteractionKind;
  summary: string;
  notes: string;
  /** Optional related task/activity (IDs into this workspace). */
  taskId: string | null;
  activityId: string | null;
}

/**
 * A contact (M15, docs/CONTACT_MODEL.md): a person or organization
 * the startup has a relationship with. Local data only — contacts
 * are not user accounts and cannot sign in. Role vs Contact are
 * separate: `roleIds` says which central Roles this contact holds;
 * reassigning a holder edits contacts only, never the Role.
 * `organizationContactId` links a person to their company contact;
 * `relatedCompanyIds` links further companies. Related tasks and
 * executions are derived from `task.contactId` /
 * `execution.executorContactId` (single source of truth).
 */
export interface Contact {
  id: string;
  name: string;
  kind: ContactKind;
  type: ContactType;
  /** Free-text label when type is "custom". */
  customType: string;
  /** Organization name as written (for people without a company contact). */
  organization: string;
  organizationContactId: string | null;
  relatedCompanyIds: string[];
  position: string;
  email: string;
  phone: string;
  website: string;
  address: string;
  notes: string;
  /** Central Roles this contact holds (can be several). */
  roleIds: string[];
  activityIds: string[];
  productIds: string[];
  interactions: ContactInteraction[];
  /** Next meeting/follow-up date (M19 calendar), or "". */
  nextFollowUpDate: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * A point-in-time copy of an activity's metrics (M16), captured when
 * an Improvement Action is created ("before") and when it completes
 * or the user re-captures ("after"), so improvement is measured
 * against what the activity actually looked like — never against
 * silently rewritten current values.
 */
export interface MetricSnapshot {
  time: number;
  expectedTime: number | null;
  cost: number;
  efficiency: number;
  frequency: number | null;
  measurementPeriod: MeasurementPeriod;
  /** ISO timestamp of the capture. */
  capturedAt: string;
}

/**
 * One continuous-improvement action (M16, docs/FIVE_S.md). Created
 * from an activity, an execution, a bottleneck finding, a Lean
 * waste, a performance issue, or manually. The source links are IDs
 * into this startup's workspace with name snapshots beside them:
 * deleting the source activity/execution clears the link but keeps
 * the snapshot, so the improvement history is never destroyed.
 * `fiveSSection` optionally places the action under one 5S section
 * for tracking in the 5S tab; the action itself is independent of
 * the 5S board document (no auto-sync in either direction).
 * Owner identity is recorded data (role and/or name), not an account.
 */
export interface ImprovementAction {
  id: string;
  title: string;
  sourceKind: ImprovementSourceKind;
  sourceActivityId: string | null;
  /** Activity name at capture time; survives activity deletion. */
  sourceActivityNameSnapshot: string;
  sourceExecutionId: string | null;
  /** Human label of the source execution; survives its deletion. */
  sourceExecutionLabelSnapshot: string;
  /** Lean waste this action addresses, when sourceKind is lean-waste. */
  wasteKey: WasteKey | null;
  /** 5S section the action is tracked under, or null. */
  fiveSSection: FiveSSectionKey | null;
  problem: string;
  /**
   * Recorded root cause of the problem (M20, schema v14), or "" when
   * not yet identified. Free text entered by the user — analytics
   * group by it verbatim (case/space-normalized) and never invent a
   * cause for actions that have none.
   */
  rootCause: string;
  objective: string;
  proposedAction: string;
  ownerRoleId: string | null;
  ownerName: string;
  priority: ImprovementPriority;
  status: ImprovementStatus;
  /** ISO calendar date (YYYY-MM-DD), or "" when unset. */
  targetDate: string;
  /** ISO timestamp of actual completion, or null while not done. */
  completedAt: string | null;
  expectedImpact: string;
  actualImpact: string;
  metricsBefore: MetricSnapshot | null;
  metricsAfter: MetricSnapshot | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * One audit-trail entry (M17, docs/HISTORY_MODEL.md). Timestamps are
 * unified ISO strings displayed in local time. `entityId` /
 * `activityId` are historical references: they are deliberately NOT
 * cleared when the entity is deleted, and the name snapshots keep
 * the entry readable. `actorName` is recorded data, not an
 * authenticated identity. `incomplete` marks imported/legacy entries
 * missing a usable timestamp or summary — they are kept and shown
 * as incomplete instead of being silently dropped or invented.
 * `dedupeKey` makes re-recording the same change a no-op.
 */
export interface AuditEvent {
  id: string;
  /** ISO timestamp, or "" when incomplete. */
  at: string;
  kind: AuditEventKind;
  source: AuditSource;
  entityKind: AuditEntityKind;
  entityId: string | null;
  entityNameSnapshot: string;
  /** Related activity for per-activity history, when applicable. */
  activityId: string | null;
  activityNameSnapshot: string;
  summary: string;
  changedFields: string[];
  actorName: string;
  /** Snapshot captured with this change, when one was taken. */
  snapshotId: string | null;
  dedupeKey: string;
  incomplete: boolean;
}

/**
 * One immutable historical snapshot (M17): a deep copy of an
 * entity's documentation/flow/roles, an SOP, a role, or the
 * operating model, taken on an important change. `version` counts
 * up per (kind, entity). Current edits never mutate a snapshot;
 * restoring copies values out of it into the live entity (and that
 * restore is itself audited with a fresh snapshot of the pre-restore
 * state). `data` is plain JSON whose shape depends on `kind`
 * (documented in docs/HISTORY_MODEL.md).
 */
export interface HistoricalSnapshot {
  id: string;
  /** ISO timestamp of the capture. */
  at: string;
  kind: SnapshotKind;
  entityId: string | null;
  entityNameSnapshot: string;
  version: number;
  /** Why it was taken: created / changed / deleted / restored. */
  reason: string;
  data: unknown;
}

/**
 * One roadmap initiative (M18, docs/ROADMAP_MODEL.md): the planning
 * layer between strategy and execution. It links — never copies —
 * strategic objectives (profile), product pillars, products,
 * activities and improvement actions; tasks link back through
 * `task.roadmapItemId`. Progress/status are derived from the linked
 * sources by `measurementRule`; `manualProgress` is read only when
 * the user explicitly chooses the manual rule. Planned dates are the
 * plan; actual dates are recorded when known and otherwise derived
 * from linked executions/completions (see roadmap.ts).
 */
export interface RoadmapInitiative {
  id: string;
  title: string;
  description: string;
  objectiveIds: string[];
  productPillarIds: string[];
  productIds: string[];
  activityIds: string[];
  improvementIds: string[];
  measurementRule: RoadmapMeasurementRule;
  manualProgress: number;
  /** ISO calendar dates (YYYY-MM-DD), or "" when unset. */
  plannedStart: string;
  plannedEnd: string;
  actualStart: string;
  actualEnd: string;
  cancelled: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * One roadmap milestone (M18): a dated checkpoint, optionally under
 * an initiative. Tasks point at it via `task.roadmapItemId`;
 * activities/improvements link directly; dependencies point at other
 * milestones that must complete first (cycle-safe). Same derived
 * progress/status rules as initiatives.
 */
export interface RoadmapMilestone {
  id: string;
  initiativeId: string | null;
  title: string;
  description: string;
  activityIds: string[];
  improvementIds: string[];
  dependencyMilestoneIds: string[];
  measurementRule: RoadmapMeasurementRule;
  manualProgress: number;
  plannedStart: string;
  plannedEnd: string;
  actualStart: string;
  actualEnd: string;
  cancelled: boolean;
  createdAt: string;
  updatedAt: string;
}

/**
 * An expected outcome (M18): what success looks like, measured.
 * `actualValue` is the recorded actual (updated as results land, e.g.
 * from executions); progress is actual/target, capped. Distinct from
 * CustomerOutcome (the customer-facing value statement, M11).
 */
export interface ExpectedOutcome {
  id: string;
  initiativeId: string | null;
  milestoneId: string | null;
  title: string;
  description: string;
  metricName: string;
  unit: string;
  targetValue: number;
  actualValue: number;
  activityIds: string[];
  createdAt: string;
  updatedAt: string;
}

/**
 * A standalone calendar event (M19, docs/CALENDAR_MODEL.md): a dated
 * thing with no other source record — meetings, handoffs, launches,
 * performance reviews, startup events, deadlines. Everything else on
 * the calendar is derived from its source module and never stored
 * here. Links are IDs (multi-activity/role/contact/product), so one
 * event can involve several activities and contacts. Times are ISO
 * timestamps with an IANA `timeZone` label for display; all-day
 * events use local calendar dates in startAt/endAt (YYYY-MM-DD).
 */
export interface CalendarEvent {
  id: string;
  title: string;
  description: string;
  kind: CalendarEventKind;
  /** ISO timestamp, or YYYY-MM-DD when allDay. */
  startAt: string;
  endAt: string;
  allDay: boolean;
  /** IANA zone the event was planned in; "" = workspace/device zone. */
  timeZone: string;
  location: string;
  activityIds: string[];
  roleIds: string[];
  contactIds: string[];
  productIds: string[];
  roadmapMilestoneId: string | null;
  recurrence: TaskRecurrence;
  recurrenceInterval: number;
  recurrenceEndDate: string;
  /** Local reminder lead time; null = no reminder. */
  reminderMinutesBefore: number | null;
  createdAt: string;
  updatedAt: string;
}
