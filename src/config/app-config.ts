/**
 * Central application configuration.
 *
 * Every environment-dependent value, storage key, threshold, and layout
 * constant that more than one module needs lives here (Technical
 * Requirements §6: no magic numbers, no hardcoded environment values,
 * data separate from code). Components import from this module instead
 * of repeating literals.
 */

export const APP_CONFIG = {
  /** Name shown in the product UI and page metadata. */
  name: "Startup Planner",
  /** Repository / desktop product name. */
  productName: "Startup Operations",
  version: "2.0.0",
  author: "Abdallah Aboudeif",
  description:
    "Startup Planner helps solo founders design operations, assign roles, manage responsibilities, and transfer how the business runs.",
  /** Longer meta description for the landing route. */
  metaDescription:
    "Plan startup operations, assign roles with RACI responsibility, map dependencies, and document sub-tasks so a solo founder can build, operate, and hand off the business clearly.",
  /** Landing route title suffix. */
  metaTitleSuffix: "Design, Run, and Hand Off Your Business",
  tagline: "Design · Operate · Hand Off",
  liveUrl: "https://startup.opensaashub.com/",
  repositoryUrl: "https://github.com/aboudeif/startup-operations",
  linkedinUrl: "https://www.linkedin.com/in/aaboudeif/",
  feedbackUrl:
    "https://docs.google.com/forms/d/e/1FAIpQLSfwv8lLRdZd4yOsvpnk_3tsJN2kKfXJQTWRS45GWiLftCAu7g/viewform?usp=publish-editor",
} as const;

/** localStorage keys. Changing a value orphans previously saved data. */
export const STORAGE_KEYS = {
  planner: "startup-planner-v2",
  legacyPlanner: ["value-chain-studio-v1"],
  fiveS: "startup-planner-5s-v1",
  theme: "startup-planner-theme",
  /**
   * Backup slots holding the original raw payload before a migration,
   * integrity repair, import replacement, or recovery action overwrites
   * the main key (docs/STORAGE_SCHEMA.md). Never written by autosave.
   */
  plannerBackup: "startup-planner-v2-backup",
  fiveSBackup: "startup-planner-5s-v1-backup",
  /**
   * Workspace-restore transaction keys (B-28, docs/BACKUP_RESTORE.md).
   * A restore stages the incoming documents, snapshots the exact prior
   * raw payloads for rollback, and records a manifest before it touches
   * a main key, so a failure or crash mid-restore can roll back (or be
   * recovered on next load) instead of leaving a half-restored
   * workspace. All of these are removed when the restore commits or
   * rolls back; their presence at load means a restore was interrupted.
   */
  restoreManifest: "startup-planner-restore-manifest",
  restoreStagingPlanner: "startup-planner-restore-staging-planner",
  restoreStagingFiveS: "startup-planner-restore-staging-5s",
  restoreRollbackPlanner: "startup-planner-restore-rollback-planner",
  restoreRollbackFiveS: "startup-planner-restore-rollback-5s",
  restoreRollbackPlannerBackup: "startup-planner-restore-rollback-planner-backup",
  restoreRollbackFiveSBackup: "startup-planner-restore-rollback-5s-backup",
  /**
   * Multi-startup registry (M12): the index of startups on this device
   * and which one is active. Each startup's documents live under
   * namespaced keys (startupWorkspaceKeys below); the legacy keys
   * above remain as the pre-M12 backup after migration.
   */
  startupRegistry: "startup-operations-registry-v1",
  startupRegistryBackup: "startup-operations-registry-v1-backup",
} as const;

/**
 * The full key set for one startup workspace (M12). The legacy set is
 * the pre-M12 single workspace; each startup gets a namespaced set so
 * startups can never read or overwrite each other's documents,
 * backups, or restore transactions. Theme stays global (a device
 * preference, not startup data).
 */
export interface WorkspaceKeys {
  planner: string;
  legacyPlanner: readonly string[];
  fiveS: string;
  plannerBackup: string;
  fiveSBackup: string;
  restoreManifest: string;
  restoreStagingPlanner: string;
  restoreStagingFiveS: string;
  restoreRollbackPlanner: string;
  restoreRollbackFiveS: string;
  restoreRollbackPlannerBackup: string;
  restoreRollbackFiveSBackup: string;
}

export const LEGACY_WORKSPACE_KEYS: WorkspaceKeys = {
  planner: STORAGE_KEYS.planner,
  legacyPlanner: STORAGE_KEYS.legacyPlanner,
  fiveS: STORAGE_KEYS.fiveS,
  plannerBackup: STORAGE_KEYS.plannerBackup,
  fiveSBackup: STORAGE_KEYS.fiveSBackup,
  restoreManifest: STORAGE_KEYS.restoreManifest,
  restoreStagingPlanner: STORAGE_KEYS.restoreStagingPlanner,
  restoreStagingFiveS: STORAGE_KEYS.restoreStagingFiveS,
  restoreRollbackPlanner: STORAGE_KEYS.restoreRollbackPlanner,
  restoreRollbackFiveS: STORAGE_KEYS.restoreRollbackFiveS,
  restoreRollbackPlannerBackup: STORAGE_KEYS.restoreRollbackPlannerBackup,
  restoreRollbackFiveSBackup: STORAGE_KEYS.restoreRollbackFiveSBackup,
};

/** Key namespace prefix for one startup's documents. */
export const STARTUP_KEY_PREFIX = "startup-operations:startup:";

export function startupWorkspaceKeys(startupId: string): WorkspaceKeys {
  const prefix = `${STARTUP_KEY_PREFIX}${startupId}:`;
  return {
    planner: `${prefix}planner`,
    legacyPlanner: [],
    fiveS: `${prefix}five-s`,
    plannerBackup: `${prefix}planner-backup`,
    fiveSBackup: `${prefix}five-s-backup`,
    restoreManifest: `${prefix}restore-manifest`,
    restoreStagingPlanner: `${prefix}restore-staging-planner`,
    restoreStagingFiveS: `${prefix}restore-staging-five-s`,
    restoreRollbackPlanner: `${prefix}restore-rollback-planner`,
    restoreRollbackFiveS: `${prefix}restore-rollback-five-s`,
    restoreRollbackPlannerBackup: `${prefix}restore-rollback-planner-backup`,
    restoreRollbackFiveSBackup: `${prefix}restore-rollback-five-s-backup`,
  };
}

/** Startup registry format (M12, docs/STORAGE_SCHEMA.md). */
export const STARTUP_REGISTRY = {
  version: 1,
} as const;

/** Document categories in the secure vault (M12; labels in i18n-en). */
export const DOCUMENT_CATEGORIES = [
  "business",
  "financial",
  "legal",
  "contract",
  "product",
  "sop",
  "report",
  "other",
] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

/**
 * Secure document vault (M12, docs/SECURITY_MODEL.md). Files are
 * AES-GCM encrypted in IndexedDB under a random data key; the data
 * key is stored only wrapped by keys derived (PBKDF2-HMAC-SHA-256)
 * from the master password and from a one-time recovery code.
 * Iterations follow current OWASP guidance for PBKDF2-HMAC-SHA-256.
 */
export const VAULT = {
  dbName: "startup-operations-vault",
  dbVersion: 1,
  metaStore: "vault-meta",
  fileStore: "vault-files",
  /** Vault metadata / backup format version. */
  formatVersion: 1,
  kdfIterations: 600_000,
  saltBytes: 32,
  ivBytes: 12,
  dataKeyBytes: 32,
  recoveryCodeBytes: 32,
  minPasswordLength: 10,
  /** Per-file cap; IndexedDB quotas vary by browser/device. */
  maxFileBytes: 25 * 1024 * 1024,
  /** Lock the vault after this long without vault activity. */
  autoLockMs: 15 * 60 * 1000,
  backupKind: "startup-operations-vault-backup",
  protectedWorkspaceKind: "startup-operations-protected-workspace",
} as const;

/** File names for M12 exports (startup name slug is inserted). */
export const STARTUP_EXPORT_FILENAMES = {
  backupSuffix: "-backup.json",
  vaultBackupSuffix: "-vault-backup.json",
  protectedWorkspaceSuffix: "-protected-workspace.json",
} as const;

/**
 * The documents that must both be persisted before the UI may claim
 * "Saved" (B-29). Theme is a best-effort preference, not a document.
 */
export const REQUIRED_DOCUMENTS = ["planner", "fiveS"] as const;
export type RequiredDocument = (typeof REQUIRED_DOCUMENTS)[number];

/** Restore-transaction manifest format (B-28). */
export const WORKSPACE_RESTORE = {
  kind: "startup-operations-restore-transaction",
  manifestVersion: 1,
} as const;

/**
 * Storage envelope schema versions. Version 1 is the implicit legacy
 * format (raw state JSON, no envelope) written by v1.0.0 and earlier;
 * version 2 wraps data in { schemaVersion, appVersion, exportedAt, data };
 * version 6 (M11) adds the startup profile, products/services,
 * customer segments/outcomes, product pillars, KPIs, and activity ->
 * customer-outcome / product-pillar links. Version 3 (M2) adds
 * activity documentation fields, subtask expected
 * output, extended metrics, and workspace settings (currency). Older
 * payloads migrate losslessly through the sanitizers, which fill the new
 * fields with defaults. Version 4 (M3) adds user-defined bottleneck
 * thresholds to workspace settings. Version 5 (M5) adds
 * `completedAt` to 5S tasks (completion history for trend reporting);
 * legacy completed tasks migrate with their `updatedAt` as the
 * completion estimate. Version 7 (M13) adds activity objective,
 * related-product and SOP links, per-activity flow steps, central
 * role documentation, and SOP records. Bump `current` only together
 * with a migration
 * in the storage layer (docs/STORAGE_SCHEMA.md). Version 8 (M14) adds
 * operational tasks, activity execution records, and daily/weekly
 * routines, plus `settings.myRoleId` (the role "My Tasks" filters by);
 * pre-v8 data migrates to empty collections. Version 9 (M15) adds
 * contacts with interaction history and role/activity/product/company
 * links; task/execution contact IDs become validated references.
 * Version 10 (M16) adds Improvement Actions: continuous-improvement
 * records linked to their source activity/execution/bottleneck/Lean
 * waste/performance issue, independent of the 5S board document.
 * Version 11 (M17) adds the operational history: audit events and
 * immutable historical snapshots in the planner document.
 * Version 12 (M18) adds the Live Roadmap: initiatives, milestones,
 * and expected outcomes linked to objectives/pillars/products/
 * activities/tasks/improvements (progress derived, never copied).
 * Version 13 (M19) adds the Unified Calendar: standalone calendar
 * events (meetings/handoffs/launches/performance reviews/startup
 * events) plus dated source fields (activity execution/review, SOP
 * review, contact follow-up, calendar time zone). All other calendar
 * entries are derived views over source records — never copies.
 * Version 14 (M20) adds `rootCause` to Improvement Actions so a
 * problem can be linked to its recorded cause for root-cause
 * reporting; pre-v14 actions migrate with an empty (unrecorded)
 * cause — never an invented one. Operational intelligence itself
 * stores nothing: every M20 metric is derived from source records.
 */
export const STORAGE_SCHEMA = {
  legacy: 1,
  current: 14,
} as const;

/** File names used by the JSON export actions. */
export const EXPORT_FILENAMES = {
  planner: "startup-planner.json",
  fiveS: "5s-management-report.json",
  corruptPlanner: "startup-planner-corrupt-backup.json",
  corruptFiveS: "5s-corrupt-backup.json",
  /** Full-workspace export (planner + 5S + theme in one envelope). */
  workspace: "startup-operations-workspace.json",
  /** Manual backup download; the ISO date is appended before `.json`. */
  backupPrefix: "startup-operations-backup-",
} as const;

/**
 * Full-workspace backup format (M7, docs/BACKUP_RESTORE.md). The file
 * is a normal storage envelope whose `data` carries this `kind`
 * discriminator plus both documents, so a planner-only or 5S-only
 * export can never be mistaken for a workspace backup (or the reverse).
 */
export const WORKSPACE_BACKUP = {
  kind: "startup-operations-workspace",
} as const;

/**
 * Valid ranges for activity metrics (enforced in the form and on import).
 * Definitions (also shown in the activity editor):
 * - time: actual execution time in hours for ONE run of the activity.
 * - expectedTime: planned/target execution time in hours for one run
 *   (null = no target set; used for actual-vs-expected comparisons).
 * - cost: execution cost for ONE run, in the workspace currency.
 * - efficiency: self-assessed efficiency, 0-100 percent.
 * - frequency: how many times the activity runs per measurement period
 *   (null = not tracked; period load is only computed when it is set).
 * - measurementPeriod: the period frequency refers to. Totals are only
 *   ever aggregated within one period, never across periods.
 */
export const METRIC_LIMITS = {
  time: { min: 0, default: 1 },
  expectedTime: { min: 0, default: null },
  cost: { min: 0, default: 0 },
  efficiency: { min: 0, max: 100, default: 80 },
  frequency: { min: 0, default: null },
} as const;

/** Periods a metric frequency can refer to (labels in i18n-en.ts). */
export const MEASUREMENT_PERIODS = ["per-run", "daily", "weekly", "monthly"] as const;
export type MeasurementPeriod = (typeof MEASUREMENT_PERIODS)[number];
export const DEFAULT_MEASUREMENT_PERIOD: MeasurementPeriod = "per-run";

/** Defaults applied to a newly created activity. */
export const DEFAULT_ACTIVITY_METRICS = {
  time: METRIC_LIMITS.time.default,
  expectedTime: METRIC_LIMITS.expectedTime.default,
  cost: METRIC_LIMITS.cost.default,
  efficiency: METRIC_LIMITS.efficiency.default,
  frequency: METRIC_LIMITS.frequency.default,
  measurementPeriod: DEFAULT_MEASUREMENT_PERIOD,
} as const;

/**
 * Selectable workspace currencies. Costs are stored as plain numbers and
 * labelled with the workspace currency; changing the currency relabels
 * amounts, it never converts them. EGP is the default (existing data).
 */
export const CURRENCIES = [
  { code: "EGP", label: "Egyptian pound (EGP)" },
  { code: "USD", label: "US dollar (USD)" },
  { code: "EUR", label: "Euro (EUR)" },
  { code: "GBP", label: "British pound (GBP)" },
  { code: "SAR", label: "Saudi riyal (SAR)" },
  { code: "AED", label: "UAE dirham (AED)" },
] as const;
export type CurrencyCode = (typeof CURRENCIES)[number]["code"];
export const DEFAULT_CURRENCY: CurrencyCode = "EGP";

/**
 * Bottleneck detection defaults (docs/BOTTLENECK_RULES.md). Users can
 * override lowEfficiencyPercent / highTimeFactor / absoluteTimeHours in
 * Setup; the values are persisted in workspace settings (schema v4).
 * High execution time is baseline-aware: an activity is compared with
 * its own expected duration first, then with the median of its lane
 * peers, never with a global average across unlike activities.
 */
export const BOTTLENECK_THRESHOLDS = {
  /** Efficiency (%) below which an activity counts as a bottleneck. */
  lowEfficiencyPercent: 50,
  /** Time above this multiple of its baseline counts as a bottleneck. */
  highTimeFactor: 1.5,
  /** Optional absolute ceiling (hours/run); null = disabled. */
  absoluteTimeHours: null,
  /** Minimum same-lane peers before a lane-median baseline is trusted. */
  minLanePeers: 2,
  /** Efficiency below this fraction of the threshold is high severity. */
  highSeverityEfficiencyFactor: 0.5,
  /** Time above this multiple of the threshold is high severity. */
  highSeverityTimeFactor: 2,
} as const;

/** Valid ranges for user-defined bottleneck thresholds (Setup + import). */
export const BOTTLENECK_SETTING_LIMITS = {
  lowEfficiencyPercent: { min: 0, max: 100 },
  highTimeFactor: { min: 1 },
  absoluteTimeHours: { min: 0 },
} as const;

/** Defaults persisted into workspace settings for a new/migrated workspace. */
export const DEFAULT_BOTTLENECK_SETTINGS = {
  lowEfficiencyPercent: BOTTLENECK_THRESHOLDS.lowEfficiencyPercent,
  highTimeFactor: BOTTLENECK_THRESHOLDS.highTimeFactor,
  absoluteTimeHours: BOTTLENECK_THRESHOLDS.absoluteTimeHours,
} as const;

/**
 * Handoff readiness weights (docs/HANDOFF_READINESS.md). Must sum to 100;
 * the formula and these weights are shown to the user in Reports.
 */
export const HANDOFF_WEIGHTS = {
  accountable: 20,
  responsible: 15,
  description: 15,
  instructions: 20,
  expectedOutputs: 15,
  subtaskDocumentation: 10,
  statusClarity: 5,
} as const;

/** Defaults for workspace settings (persisted inside the planner document). */
export const DEFAULT_WORKSPACE_SETTINGS = {
  currency: DEFAULT_CURRENCY,
  bottleneck: DEFAULT_BOTTLENECK_SETTINGS,
} as const;

/**
 * Undo affordance (M6): how long the undo toast stays available after a
 * reversible deletion. The snapshot itself is kept for Ctrl/Cmd+Z until
 * the next undoable change replaces it.
 */
export const UNDO_TOAST_DURATION_MS = 8000;

/** Header pillar badges: how many show before collapsing into "+N". */
export const HEADER_PILLAR_LIMITS = {
  desktop: 4,
  mobile: 2,
} as const;

/** Planner board column sizing (px), shared by the grid min-width math. */
export const BOARD_LAYOUT = {
  columnMinWidth: 250,
  columnGap: 16,
} as const;

/** Color for lanes created without an explicit color (sanitize/repair). */
export const DEFAULT_LANE_COLOR = "#6366f1";

/**
 * Flow-map viewport behaviour (M4, M10-A). Scale 1 = natural size.
 * Reset View returns to `defaultScale` anchored at the start of the
 * graph; Fit to Screen instead scales (never past `maxScale`, and
 * below `minScale` when a narrow screen needs it) so the whole graph
 * is visible, centered. Button/wheel/pinch zoom is clamped to
 * [minScale, maxScale] and never snaps back up from a smaller fit.
 * Plain wheel scrolls the page; only Ctrl/Cmd + wheel (which is also
 * how browsers report trackpad pinch) zooms the map.
 * `fitPaddingPx` is breathing room around the map when fitting/reset;
 * `edgeLaneSpacingPx` separates parallel/reciprocal edges so
 * connections do not draw on top of each other.
 */
export const FLOW_MAP = {
  minScale: 0.25,
  maxScale: 2.5,
  /** Scale Reset View returns to (100% = natural size). */
  defaultScale: 1,
  zoomStepFactor: 1.25,
  /**
   * Ctrl/Cmd + wheel sensitivity: zoom factor is
   * exp(-deltaY * sensitivity), clamped to one zoom step per event,
   * so a mouse notch and a trackpad pinch both feel gradual.
   */
  wheelZoomSensitivity: 0.0015,
  fitPaddingPx: 16,
  edgeLaneSpacingPx: 14,
  /** Viewport height (px) of the map canvas before fit is applied. */
  viewportHeightPx: 520,
  /** The map never takes more than this share of the viewport height. */
  viewportMaxHeightVh: 70,
  /** Pointer travel (px) before a press counts as a pan, not a click. */
  dragThresholdPx: 4,
  /** Arrow-key pan distance (px) when the map itself has focus. */
  keyboardPanStepPx: 48,
  /** Panning keeps at least this much of the graph inside the map. */
  minVisiblePx: 80,
  /** Selected-node details panel inside the map. */
  detailPanelMaxWidthPx: 320,
  detailPanelInsetPx: 12,
  /** Opacity of nodes/edges unrelated to the active node. */
  dimmedNodeOpacity: 0.35,
  dimmedEdgeOpacity: 0.12,
} as const;

/**
 * 5S reporting (M5, docs/FIVE_S.md). The completion trend buckets
 * `completedAt` timestamps into the last `trendWeeks` calendar weeks
 * (Monday-start, local dates); overdue is judged against the local
 * calendar day, never UTC, so a task due today is not overdue tonight.
 */
export const FIVE_S_REPORT = {
  trendWeeks: 8,
  /** Overdue tasks listed by name in summaries before "+N more". */
  overdueListLimit: 5,
} as const;

/**
 * 5S board layout (M10-B). A section's task list scrolls internally
 * past this height instead of stretching its column (and, through the
 * board grid, every other column) to the longest list. The cap keeps
 * roughly a screenful of compact task cards visible per section.
 */
export const FIVE_S_LAYOUT = {
  taskListMaxHeightPx: 512,
} as const;

/**
 * External links (LinkedIn, feedback form, any future outbound anchor).
 * On the web they are ordinary `target="_blank"` anchors; inside the
 * Tauri desktop shell the click is intercepted and handed to
 * tauri-plugin-opener so the URL opens in the default browser
 * (src/lib/external-links.ts). Only these protocols may leave the app —
 * this mirrors the `opener:allow-default-urls` capability scope in
 * src-tauri/capabilities/default.json; keep the two in sync.
 */
export const EXTERNAL_LINKS = {
  protocols: ["https:", "http:", "mailto:", "tel:"],
  /** tauri-plugin-opener command invoked through the Tauri IPC bridge. */
  openerCommand: "plugin:opener|open_url",
} as const;

/**
 * Startup context (M11, docs/DOMAIN_MODEL.md). Industries double as the
 * industry-template IDs (src/features/startup-planner/industry-templates.ts);
 * labels live in i18n-en.ts. "other" is the custom/none-of-these choice —
 * templates suggest, they never force.
 */
export const INDUSTRIES = [
  "saas",
  "ecommerce",
  "marketplace",
  "software-agency",
  "manufacturing",
  "professional-services",
  "education",
  "media-content",
  "other",
] as const;
export type IndustryId = (typeof INDUSTRIES)[number];

/** Startup stages offered in the profile (labels in i18n-en.ts). */
export const STARTUP_STAGES = [
  "idea",
  "validation",
  "mvp",
  "early-revenue",
  "growth",
  "scale",
  "mature",
] as const;
export type StartupStage = (typeof STARTUP_STAGES)[number];

/** A product or a service — the head of the Product & Value Model. */
export const PRODUCT_KINDS = ["product", "service"] as const;
export type ProductKind = (typeof PRODUCT_KINDS)[number];

/**
 * Startup logo limits. The logo is stored inline (data URL) inside the
 * planner document so it travels with backups; the cap keeps the
 * localStorage document small. Only raster/vector image types the
 * browser can render in an <img> are accepted.
 */
export const LOGO_LIMITS = {
  maxBytes: 256 * 1024,
  mimeTypes: ["image/png", "image/jpeg", "image/webp", "image/svg+xml", "image/gif"],
} as const;

/**
 * Activity & Role Documentation (M13, docs/ACTIVITY_MODEL.md and
 * docs/ROLE_MODEL.md). Flow-step kinds are the nodes of one activity's
 * own flow map; labels live in i18n-en.ts. Editor section IDs drive
 * the activity editor's section navigation (anchor targets).
 */
export const FLOW_STEP_KINDS = ["start", "action", "decision", "handoff", "end"] as const;
export type FlowStepKind = (typeof FLOW_STEP_KINDS)[number];

export const ACTIVITY_EDITOR_SECTIONS = [
  "overview",
  "inputs-outputs",
  "execution",
  "metrics",
  "roles",
  "products",
  "sops",
  "flow-map",
  "links",
  "improvements",
  "history",
] as const;
export type ActivityEditorSection = (typeof ACTIVITY_EDITOR_SECTIONS)[number];

/** Textarea row counts for documentation fields (M13 editor + Roles). */
export const DOCUMENTATION_LAYOUT = {
  shortRows: 2,
  longRows: 4,
} as const;

/**
 * Operational Tasks & Execution (M14, docs/TASK_MODEL.md). A general
 * task module independent of 5S improvement tasks: statuses are the
 * board columns, priorities sort work, recurrence spawns the next
 * occurrence on completion. Labels live in i18n-en.ts.
 */
export const TASK_STATUSES = ["todo", "in-progress", "blocked", "done", "cancelled"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const DEFAULT_TASK_STATUS: TaskStatus = "todo";
/** Statuses that count as finished (never overdue/upcoming). */
export const TASK_CLOSED_STATUSES: readonly TaskStatus[] = ["done", "cancelled"];

export const TASK_PRIORITIES = ["low", "medium", "high", "critical"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export const DEFAULT_TASK_PRIORITY: TaskPriority = "medium";
/** Sort weight per priority (higher = more urgent). */
export const TASK_PRIORITY_WEIGHT: Record<TaskPriority, number> = {
  low: 0,
  medium: 1,
  high: 2,
  critical: 3,
};

export const TASK_RECURRENCES = ["none", "daily", "weekly", "monthly"] as const;
export type TaskRecurrence = (typeof TASK_RECURRENCES)[number];
export const TASK_RECURRENCE_LIMITS = {
  /** "Every N days/weeks/months" bounds. */
  interval: { min: 1, max: 52, default: 1 },
} as const;

/** Task list/board/calendar views offered in the Tasks tab (M14). */
export const TASK_VIEWS = [
  "list",
  "board",
  "calendar",
  "my-tasks",
  "overdue",
  "upcoming",
  "by-activity",
  "by-role",
  "by-startup",
] as const;
export type TaskView = (typeof TASK_VIEWS)[number];
export const DEFAULT_TASK_VIEW: TaskView = "list";

export const TASK_PLANNING = {
  /** "Upcoming" = due within this many days from today (inclusive). */
  upcomingWindowDays: 7,
  /** Local reminder horizon for due tasks/routines shown in-app. */
  reminderWindowDays: 2,
  /** Attachment links may only use these protocols (opened externally). */
  attachmentProtocols: ["https:", "http:"],
} as const;

/** Outcome of one recorded activity execution (M14). */
export const EXECUTION_OUTCOMES = ["success", "partial", "failed", "cancelled"] as const;
export type ExecutionOutcome = (typeof EXECUTION_OUTCOMES)[number];
export const DEFAULT_EXECUTION_OUTCOME: ExecutionOutcome = "success";
export const EXECUTION_LIMITS = {
  /** Actual cost of one run, workspace currency. */
  cost: { min: 0, default: 0 },
  /** Actual duration of one run, minutes. */
  durationMinutes: { min: 0 },
} as const;
export const MINUTES_PER_HOUR = 60;

/** Daily/weekly routines (M14): standing operational rhythms. */
export const ROUTINE_KINDS = [
  "daily-task",
  "weekly-review",
  "recurring-activity",
  "checklist",
] as const;
export type RoutineKind = (typeof ROUTINE_KINDS)[number];
export const ROUTINE_CADENCES = ["daily", "weekly"] as const;
export type RoutineCadence = (typeof ROUTINE_CADENCES)[number];
/** Weekday index (0 = Sunday, JS Date convention) for weekly routines. */
export const WEEKDAY_INDEX = { min: 0, max: 6, default: 1 } as const;

/**
 * Contacts & Relationships (M15, docs/CONTACT_MODEL.md). Contacts are
 * local relationship data inside one startup workspace — never login
 * accounts. A contact can hold several Roles; the Role definition is
 * separate, so changing a holder never changes the role. Labels in
 * i18n-en.ts.
 */
export const CONTACT_TYPES = [
  "customer",
  "potential-customer",
  "supplier",
  "partner",
  "investor",
  "stakeholder",
  "mentor",
  "advisor",
  "employee",
  "contractor",
  "professional",
  "custom",
] as const;
export type ContactType = (typeof CONTACT_TYPES)[number];
export const DEFAULT_CONTACT_TYPE: ContactType = "professional";

/** A contact is a person or an organization/company. */
export const CONTACT_KINDS = ["person", "organization"] as const;
export type ContactKind = (typeof CONTACT_KINDS)[number];
export const DEFAULT_CONTACT_KIND: ContactKind = "person";

/** Interaction-history entry kinds (M15). */
export const INTERACTION_KINDS = ["meeting", "call", "email", "message", "note", "other"] as const;
export type InteractionKind = (typeof INTERACTION_KINDS)[number];
export const DEFAULT_INTERACTION_KIND: InteractionKind = "note";

/** Network Map layout (M15): deterministic radial SVG, no physics. */
export const NETWORK_MAP = {
  width: 900,
  height: 560,
  /** Radius of the ring contact/organization nodes sit on. */
  ringRadius: 210,
  nodeRadius: 26,
  roleNodeRadius: 20,
  activityNodeRadius: 20,
  /** Cap rendered nodes so the map stays readable; list shows all. */
  maxNodes: 60,
} as const;

/**
 * 5S & Continuous Improvement (M16, docs/FIVE_S.md). Improvement
 * Actions are their own planner entity — NOT 5S board tasks — so the
 * 5S document stays independent and there is no opaque auto-sync
 * between the two. An action records where it came from (source kind
 * plus source activity/execution links with name snapshots, so the
 * history survives source deletion), the problem/objective/proposed
 * action, owner, priority, status, target/actual completion, and
 * expected vs actual impact, with before/after activity-metric
 * snapshots for honest comparison. Labels live in i18n-en.ts.
 */
export const IMPROVEMENT_SOURCE_KINDS = [
  "activity",
  "execution",
  "bottleneck",
  "lean-waste",
  "performance",
  "manual",
] as const;
export type ImprovementSourceKind = (typeof IMPROVEMENT_SOURCE_KINDS)[number];
export const DEFAULT_IMPROVEMENT_SOURCE_KIND: ImprovementSourceKind = "manual";

export const IMPROVEMENT_STATUSES = [
  "proposed",
  "planned",
  "in-progress",
  "done",
  "cancelled",
] as const;
export type ImprovementStatus = (typeof IMPROVEMENT_STATUSES)[number];
export const DEFAULT_IMPROVEMENT_STATUS: ImprovementStatus = "proposed";
/** Statuses that count as finished (never overdue). */
export const IMPROVEMENT_CLOSED_STATUSES: readonly ImprovementStatus[] = ["done", "cancelled"];

/** Improvement priorities share the task priority scale and weights. */
export const IMPROVEMENT_PRIORITIES = TASK_PRIORITIES;
export type ImprovementPriority = TaskPriority;
export const DEFAULT_IMPROVEMENT_PRIORITY: ImprovementPriority = DEFAULT_TASK_PRIORITY;

/**
 * Operational History & Audit Trail (M17, docs/HISTORY_MODEL.md).
 * Audit events record important changes (who/what/when/source);
 * execution records stay separate actuals and are merged only in
 * derived history views. Historical snapshots are immutable copies
 * taken on important changes (activity documentation/flow/roles,
 * SOPs, roles, operating model) so old versions can be viewed and
 * restored. Executor/actor identity is recorded data, never an
 * authentication claim. Labels live in i18n-en.ts.
 */
export const AUDIT_EVENT_KINDS = [
  "activity-created",
  "activity-documentation-changed",
  "activity-flow-changed",
  "activity-roles-changed",
  "activity-performance-changed",
  "activity-deleted",
  "role-created",
  "role-changed",
  "role-deleted",
  "sop-created",
  "sop-changed",
  "sop-deleted",
  "operating-model-changed",
  "task-created",
  "task-changed",
  "task-completed",
  "task-deleted",
  "improvement-created",
  "improvement-changed",
  "improvement-completed",
  "improvement-deleted",
  "execution-deleted",
  "product-created",
  "product-changed",
  "product-deleted",
  "startup-profile-changed",
  "roadmap-milestone",
  "roadmap-initiative-created",
  "roadmap-initiative-changed",
  "roadmap-initiative-deleted",
  "roadmap-milestone-created",
  "roadmap-milestone-changed",
  "roadmap-milestone-deleted",
  "roadmap-milestone-completed",
  "expected-outcome-created",
  "expected-outcome-changed",
  "expected-outcome-deleted",
  "calendar-event-created",
  "calendar-event-changed",
  "calendar-event-deleted",
  "history-restored",
] as const;
export type AuditEventKind = (typeof AUDIT_EVENT_KINDS)[number];

/** Where an audit event came from. */
export const AUDIT_SOURCES = ["ui", "import", "migration", "system", "restore"] as const;
export type AuditSource = (typeof AUDIT_SOURCES)[number];
export const DEFAULT_AUDIT_SOURCE: AuditSource = "ui";

/** Entity families an audit event can point at (historical IDs). */
export const AUDIT_ENTITY_KINDS = [
  "activity",
  "role",
  "sop",
  "task",
  "improvement",
  "execution",
  "product",
  "startup",
  "operating-model",
  "roadmap",
  "roadmap-initiative",
  "roadmap-milestone",
  "expected-outcome",
  "calendar-event",
] as const;
export type AuditEntityKind = (typeof AUDIT_ENTITY_KINDS)[number];

/** Immutable snapshot families (M17). */
export const SNAPSHOT_KINDS = [
  "activity-documentation",
  "activity-flow",
  "activity-roles",
  "sop",
  "role",
  "operating-model",
] as const;
export type SnapshotKind = (typeof SNAPSHOT_KINDS)[number];

/** Startup timeline categories (roadmap is placeholder-ready for M18). */
export const TIMELINE_CATEGORIES = [
  "process",
  "role",
  "execution",
  "improvement",
  "achievement",
  "task",
  "product",
  "roadmap",
] as const;
export type TimelineCategory = (typeof TIMELINE_CATEGORIES)[number];

export const HISTORY_UI = {
  /** Timeline entries rendered at once; the full history stays stored. */
  timelineRenderLimit: 200,
  /** Weeks in the historical-performance trend (Monday-start). */
  performanceTrendWeeks: 8,
} as const;

/**
 * Live Roadmap (M18, docs/ROADMAP_MODEL.md). Initiatives/milestones
 * link to existing objectives, product pillars, products, activities,
 * tasks (via task.roadmapItemId) and improvement actions; progress
 * and status are DERIVED from those sources by the user-chosen
 * measurement rule — the roadmap stores no copies of their state.
 * "manual" exists only as an explicit user choice, never the default.
 */
export const ROADMAP_MEASUREMENT_RULES = [
  "weighted",
  "tasks",
  "activities",
  "improvements",
  "outcomes",
  "manual",
] as const;
export type RoadmapMeasurementRule = (typeof ROADMAP_MEASUREMENT_RULES)[number];
export const DEFAULT_ROADMAP_MEASUREMENT_RULE: RoadmapMeasurementRule = "weighted";

/** Weighted-rule component weights; renormalized over non-empty parts. */
export const ROADMAP_PROGRESS_WEIGHTS = {
  tasks: 40,
  activities: 25,
  improvements: 15,
  outcomes: 20,
} as const;

export const ROADMAP_LIMITS = {
  manualProgress: { min: 0, max: 100, default: 0 },
} as const;

/** Derived roadmap statuses (labels in i18n-en.ts). */
export const ROADMAP_STATUSES = [
  "planned",
  "in-progress",
  "blocked",
  "delayed",
  "completed",
  "cancelled",
] as const;
export type RoadmapStatus = (typeof ROADMAP_STATUSES)[number];

export const ROADMAP_UI = {
  /** Months spanned by the timeline view around the earliest item. */
  timelineMonths: 12,
  /** History entries shown per roadmap item. */
  historyRenderLimit: 20,
} as const;

/**
 * Unified Operational Calendar (M19, docs/CALENDAR_MODEL.md). The
 * calendar is a derived view over dated source records (tasks,
 * executions, improvements, 5S, routines, contacts, roadmap, SOPs,
 * activities, startup) plus standalone CalendarEvents for things
 * with no other home (meetings, handoffs, launches, performance
 * reviews, startup events). Editing/dragging an entry edits its
 * SOURCE record. External Google/Outlook sync is readiness design
 * only (ICS export mapping), no dependency.
 */
export const CALENDAR_EVENT_KINDS = [
  "meeting",
  "handoff",
  "launch",
  "performance-review",
  "startup-event",
  "deadline",
  "other",
] as const;
export type CalendarEventKind = (typeof CALENDAR_EVENT_KINDS)[number];
export const DEFAULT_CALENDAR_EVENT_KIND: CalendarEventKind = "meeting";

export const CALENDAR_VIEWS = ["monthly", "weekly", "daily", "agenda", "timeline"] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];
export const DEFAULT_CALENDAR_VIEW: CalendarView = "monthly";

/** Source modules an entry can come from (filter + open-original). */
export const CALENDAR_MODULES = [
  "tasks",
  "activities",
  "improvements",
  "five-s",
  "roles",
  "contacts",
  "roadmap",
  "sops",
  "startup",
  "events",
] as const;
export type CalendarModule = (typeof CALENDAR_MODULES)[number];

export const CALENDAR_LIMITS = {
  reminderMinutesBefore: { min: 0, max: 10080, default: 60 },
  recurrenceInterval: { min: 1, max: 52, default: 1 },
} as const;

export const CALENDAR_UI = {
  /** Days shown in Agenda view from the anchor date. */
  agendaDays: 30,
  /** Window for the Upcoming panel. */
  upcomingDays: 14,
  /** Safety cap on expanded recurrence occurrences per source. */
  maxOccurrencesPerSource: 366,
  /** Entries rendered per day cell before "+N more". */
  entriesPerDayCell: 4,
} as const;

/** ICS export identity (external-calendar readiness, no dependency). */
export const CALENDAR_ICS = {
  prodId: "-//Startup Operations//Unified Calendar//EN",
  uidDomain: "startup-operations.local",
} as const;

/** Fallback time zones when Intl.supportedValuesOf is unavailable. */
export const CALENDAR_FALLBACK_TIME_ZONES = [
  "Africa/Cairo",
  "UTC",
  "Europe/London",
  "Europe/Berlin",
  "America/New_York",
  "Asia/Dubai",
  "Asia/Riyadh",
] as const;

/**
 * Operational Intelligence & Reporting (M20, docs/REPORTING.md).
 * Local rule-based analytics only — no AI, no invented indicators:
 * a component with no source data reports null and the health score
 * renormalizes over the components that do have data. Weights are
 * the published formula; the UI and docs show them verbatim.
 */
export const ANALYTICS = {
  /** Report period presets, in days back from today (inclusive). */
  periodPresetsDays: [30, 90, 365],
  /** Monthly trend buckets shown in Reports. */
  trendMonths: 6,
  /** Dashboard list caps (full lists live in their own tabs). */
  dashboardListLimit: 5,
  /** A root cause / source counts as recurring at this many actions. */
  recurringMinCount: 2,
  /**
   * Operational health score component weights (sum 100). Each
   * component is a 0-100 rate derived from source records; missing
   * components are excluded and the rest renormalized.
   */
  healthWeights: {
    activityHealth: 25,
    taskCompletion: 20,
    executionSuccess: 20,
    improvementProgress: 10,
    fiveSCompletion: 10,
    roadmapProgress: 10,
    handoffReadiness: 5,
  },
  /**
   * Per-activity health weights (sum 100): manual risk status,
   * self-assessed efficiency, handoff readiness, subtask completion
   * (excluded + renormalized when an activity has no subtasks).
   */
  activityHealthWeights: {
    riskStatus: 30,
    efficiency: 25,
    handoffReadiness: 25,
    subtaskCompletion: 20,
  },
  /** Manual risk status as a 0-100 health component. */
  riskStatusScore: { green: 100, yellow: 50, red: 0 },
} as const;

export type HealthComponentKey = keyof typeof ANALYTICS.healthWeights;
