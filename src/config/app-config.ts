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
} as const;

/** File names used by the JSON export actions. */
export const EXPORT_FILENAMES = {
  planner: "startup-planner.json",
  fiveS: "5s-management-report.json",
} as const;

/** Valid ranges for activity metrics (enforced in the form and on import). */
export const METRIC_LIMITS = {
  time: { min: 0, default: 1 },
  cost: { min: 0, default: 0 },
  efficiency: { min: 0, max: 100, default: 80 },
} as const;

/** Defaults applied to a newly created activity. */
export const DEFAULT_ACTIVITY_METRICS = {
  time: METRIC_LIMITS.time.default,
  cost: METRIC_LIMITS.cost.default,
  efficiency: METRIC_LIMITS.efficiency.default,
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

/** Currency label used when formatting activity costs. */
export const CURRENCY_LABEL = "EGP";
