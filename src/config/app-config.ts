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
  version: "1.0.0",
  author: "Abdallah Aboudeif",
  description:
    "Startup Planner helps solo founders design operations, assign roles, manage responsibilities, and transfer how the business runs.",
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
} as const;

/**
 * Storage envelope schema versions. Version 1 is the implicit legacy
 * format (raw state JSON, no envelope) written by v1.0.0 and earlier;
 * version 2 wraps data in { schemaVersion, appVersion, exportedAt, data };
 * version 3 (M2) adds activity documentation fields, subtask expected
 * output, extended metrics, and workspace settings (currency). Older
 * payloads migrate losslessly through the sanitizers, which fill the new
 * fields with defaults. Bump `current` only together with a migration in
 * the storage layer (docs/STORAGE_SCHEMA.md).
 */
export const STORAGE_SCHEMA = {
  legacy: 1,
  current: 3,
} as const;

/** File names used by the JSON export actions. */
export const EXPORT_FILENAMES = {
  planner: "startup-planner.json",
  fiveS: "5s-management-report.json",
  corruptPlanner: "startup-planner-corrupt-backup.json",
  corruptFiveS: "5s-corrupt-backup.json",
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

/** Defaults for workspace settings (persisted inside the planner document). */
export const DEFAULT_WORKSPACE_SETTINGS = {
  currency: DEFAULT_CURRENCY,
} as const;

/** Bottleneck detection thresholds used by the Reports tab. */
export const BOTTLENECK_THRESHOLDS = {
  /** Efficiency (%) below which an activity counts as a bottleneck. */
  lowEfficiencyPercent: 50,
  /** Time above this multiple of the average counts as a bottleneck. */
  highTimeFactor: 1.5,
} as const;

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
