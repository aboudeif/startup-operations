import {
  CURRENCIES,
  FLOW_STEP_KINDS,
  DEFAULT_CURRENCY,
  DEFAULT_LANE_COLOR,
  INDUSTRIES,
  LEGACY_WORKSPACE_KEYS,
  LOGO_LIMITS,
  PRODUCT_KINDS,
  STARTUP_STAGES,
  STORAGE_KEYS,
  type CurrencyCode,
  type FlowStepKind,
  type IndustryId,
  type ProductKind,
  type StartupStage,
  type WorkspaceKeys,
} from "../../config/app-config";
import { DEFAULT_STATE, LEGACY_STORAGE_KEYS, STORAGE_KEY, WASTE_LABELS } from "./constants";
import {
  defaultStorage,
  loadBackupDocument,
  loadStoredDocument,
  parsePayload,
  writeEnvelope,
  type PayloadParseResult,
  type SaveResult,
  type StorageLike,
  type StoredDocumentResult,
} from "./envelope";
import { sanitizeBottleneckSettings } from "./bottleneck";
import { uid } from "./helpers";
import { repairWorkspace } from "./integrity";
import { sanitizeMetrics, sanitizeName } from "./validation";
import type {
  Activity,
  ActivityFlowStep,
  AppState,
  CustomerOutcome,
  CustomerSegment,
  Kpi,
  Product,
  ProductPillar,
  Role,
  Sop,
  StartupProfile,
  WorkspaceSettings,
  ResponsibilityLevel,
  SubtaskStatus,
  WarningLevel,
  WasteKey,
} from "./types";

const WARNING_LEVELS: WarningLevel[] = ["green", "yellow", "red"];
const RESPONSIBILITY_LEVELS: ResponsibilityLevel[] = [
  "accountable",
  "responsible",
  "consulted",
  "informed",
];
const SUBTASK_STATUSES: SubtaskStatus[] = ["planned", "active", "done"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object";
}

/** Workspace settings from untrusted data; unknown currency -> EGP default. */
export function sanitizeSettings(settings: unknown): WorkspaceSettings {
  const raw = (isRecord(settings) ? settings : {}) as Partial<WorkspaceSettings>;
  const currency = CURRENCIES.some((entry) => entry.code === raw.currency)
    ? (raw.currency as CurrencyCode)
    : DEFAULT_CURRENCY;
  // Schema v4: user bottleneck thresholds; older data gets the defaults.
  return { currency, bottleneck: sanitizeBottleneckSettings(raw.bottleneck) };
}

function sanitizeText(value: unknown): string {
  return typeof value === "string" ? value : "";
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Real ISO calendar date or "" (profile founding date, M11). */
function sanitizeIsoDate(value: unknown): string {
  if (typeof value !== "string" || !ISO_DATE_PATTERN.test(value)) return "";
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value ? "" : value;
}

/**
 * Logo data URL or null (M11): only image data URLs within the size
 * cap survive sanitize, so a hand-edited import cannot smuggle an
 * arbitrary payload into an <img> or bloat the document.
 */
export function sanitizeLogoDataUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = /^data:([a-z]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/i.exec(value.trim());
  if (!match) return null;
  const mime = match[1].toLowerCase();
  if (!(LOGO_LIMITS.mimeTypes as readonly string[]).includes(mime)) return null;
  // Base64 expands bytes by 4/3; reject anything over the byte cap.
  if (match[2].length > Math.ceil(LOGO_LIMITS.maxBytes / 3) * 4) return null;
  return value.trim();
}

/** Startup profile from untrusted data; pre-v6 data gets the empty profile. */
export function sanitizeProfile(profile: unknown): StartupProfile {
  const raw = (isRecord(profile) ? profile : {}) as Partial<StartupProfile>;
  return {
    name: sanitizeText(raw.name).trim(),
    logoDataUrl: sanitizeLogoDataUrl(raw.logoDataUrl),
    industry: INDUSTRIES.includes(raw.industry as IndustryId) ? (raw.industry as IndustryId) : "",
    businessModel: sanitizeText(raw.businessModel),
    stage: STARTUP_STAGES.includes(raw.stage as StartupStage) ? (raw.stage as StartupStage) : "",
    foundingDate: sanitizeIsoDate(raw.foundingDate),
    description: sanitizeText(raw.description),
    vision: sanitizeText(raw.vision),
    mission: sanitizeText(raw.mission),
    valueProposition: sanitizeText(raw.valueProposition),
    objectives: Array.isArray(raw.objectives)
      ? raw.objectives.filter(isRecord).map((objective) => ({
          id: typeof objective.id === "string" && objective.id ? objective.id : uid(),
          title: sanitizeName(objective.title, "Untitled Objective"),
          description: sanitizeText(objective.description),
        }))
      : [],
  };
}

function sanitizeIdList(value: unknown): string[] {
  return Array.isArray(value)
    ? [...new Set(value.filter((id): id is string => typeof id === "string" && Boolean(id)))]
    : [];
}

function sanitizeNullableId(value: unknown): string | null {
  return typeof value === "string" && value ? value : null;
}

/** Central role documentation (M13); pre-v7 roles keep name/summary. */
function sanitizeRoles(value: unknown, fallback: Role[]): Role[] {
  if (!Array.isArray(value)) return fallback;
  return value.filter(isRecord).map((role) => ({
    id: typeof role.id === "string" && role.id ? role.id : uid(),
    name: sanitizeName(role.name, "New Role"),
    summary: typeof role.summary === "string" ? role.summary.trim() : "",
    purpose: sanitizeText(role.purpose),
    responsibilities: sanitizeText(role.responsibilities),
    skills: sanitizeText(role.skills),
    authority: sanitizeText(role.authority),
    reportsToRoleId: sanitizeNullableId(role.reportsToRoleId),
    kpiIds: sanitizeIdList(role.kpiIds),
    sopIds: sanitizeIdList(role.sopIds),
    manualDescription: sanitizeText(role.manualDescription),
  }));
}

/** SOP records (M13); pre-v7 data migrates to none. */
function sanitizeSops(value: unknown): Sop[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((sop) => ({
    id: typeof sop.id === "string" && sop.id ? sop.id : uid(),
    title: sanitizeName(sop.title, "Untitled SOP"),
    purpose: sanitizeText(sop.purpose),
    steps: sanitizeText(sop.steps),
  }));
}

/** One activity's flow-map steps (M13); unknown kinds become actions. */
function sanitizeFlowSteps(value: unknown, activityId: string): ActivityFlowStep[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((step) => ({
    id: typeof step.id === "string" && step.id ? step.id : uid(),
    kind: FLOW_STEP_KINDS.includes(step.kind as FlowStepKind)
      ? (step.kind as FlowStepKind)
      : "action",
    title: sanitizeText(step.title),
    description: sanitizeText(step.description),
    roleId: sanitizeNullableId(step.roleId),
    inputs: sanitizeText(step.inputs),
    outputs: sanitizeText(step.outputs),
    dependencyActivityIds: sanitizeIdList(step.dependencyActivityIds).filter(
      (id) => id !== activityId,
    ),
  }));
}

function sanitizeProducts(value: unknown): Product[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((product) => ({
    id: typeof product.id === "string" && product.id ? product.id : uid(),
    name: sanitizeName(product.name, "Untitled Product"),
    kind: PRODUCT_KINDS.includes(product.kind as ProductKind)
      ? (product.kind as ProductKind)
      : "product",
    description: sanitizeText(product.description),
    valueProposition: sanitizeText(product.valueProposition),
    segmentIds: sanitizeIdList(product.segmentIds),
  }));
}

function sanitizeSegments(value: unknown): CustomerSegment[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((segment) => ({
    id: typeof segment.id === "string" && segment.id ? segment.id : uid(),
    name: sanitizeName(segment.name, "Untitled Segment"),
    description: sanitizeText(segment.description),
  }));
}

function sanitizeOutcomes(value: unknown): CustomerOutcome[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((outcome) => ({
    id: typeof outcome.id === "string" && outcome.id ? outcome.id : uid(),
    productId: typeof outcome.productId === "string" ? outcome.productId : "",
    title: sanitizeName(outcome.title, "Untitled Outcome"),
    description: sanitizeText(outcome.description),
    segmentId:
      typeof outcome.segmentId === "string" && outcome.segmentId ? outcome.segmentId : null,
  }));
}

function sanitizeProductPillars(value: unknown): ProductPillar[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((pillar) => ({
    id: typeof pillar.id === "string" && pillar.id ? pillar.id : uid(),
    outcomeId: typeof pillar.outcomeId === "string" ? pillar.outcomeId : "",
    name: sanitizeName(pillar.name, "Untitled Pillar"),
    description: sanitizeText(pillar.description),
  }));
}

function sanitizeKpis(value: unknown): Kpi[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((kpi) => ({
    id: typeof kpi.id === "string" && kpi.id ? kpi.id : uid(),
    name: sanitizeName(kpi.name, "Untitled KPI"),
    definition: sanitizeText(kpi.definition),
    target: sanitizeText(kpi.target),
    unit: sanitizeText(kpi.unit),
    productId: typeof kpi.productId === "string" && kpi.productId ? kpi.productId : null,
  }));
}

/**
 * Coerce untrusted data (imported JSON, older storage) into a valid
 * AppState: names are trimmed, invalid metrics are clamped or replaced
 * with defaults, and unknown enum values fall back safely.
 */
export function sanitizeState(data: unknown): AppState {
  const raw = (isRecord(data) ? data : {}) as Partial<AppState>;

  const types = Array.isArray(raw.types)
    ? raw.types.filter(isRecord).map((type) => ({
        id: typeof type.id === "string" && type.id ? type.id : uid(),
        name: sanitizeName(type.name, "New Lane"),
        color: typeof type.color === "string" && type.color ? type.color : DEFAULT_LANE_COLOR,
      }))
    : DEFAULT_STATE.types;

  const roles = sanitizeRoles(raw.roles, DEFAULT_STATE.roles);

  const pillars = Array.isArray(raw.pillars)
    ? raw.pillars.filter(
        (pillar): pillar is string => typeof pillar === "string" && Boolean(pillar.trim()),
      )
    : DEFAULT_STATE.pillars;

  const activities = Array.isArray(raw.activities)
    ? raw.activities.filter(isRecord).map((activity) => {
        const id = typeof activity.id === "string" && activity.id ? activity.id : uid();
        return {
          id,
          name: sanitizeName(activity.name, "Untitled Activity"),
          // Dangling lane references fall back to the first lane; with no
          // lanes at all the empty ID is left for integrity repair, which
          // creates a recovered lane instead of pointing at a phantom one.
          typeId:
            typeof activity.typeId === "string" && types.some((type) => type.id === activity.typeId)
              ? activity.typeId
              : (types[0]?.id ?? ""),
          description: sanitizeText(activity.description),
          objective: sanitizeText(activity.objective),
          // Schema v3 documentation fields; pre-v3 data migrates to "".
          trigger: sanitizeText(activity.trigger),
          inputs: sanitizeText(activity.inputs),
          outputs: sanitizeText(activity.outputs),
          expectedOutcome: sanitizeText(activity.expectedOutcome),
          executionSteps: sanitizeText(activity.executionSteps),
          warning: WARNING_LEVELS.includes(activity.warning as WarningLevel)
            ? (activity.warning as WarningLevel)
            : "green",
          wastes: Array.isArray(activity.wastes)
            ? activity.wastes.filter(
                (w): w is WasteKey => typeof w === "string" && w in WASTE_LABELS,
              )
            : [],
          metrics: sanitizeMetrics(activity.metrics),
          flow: Array.isArray(activity.flow)
            ? [
                ...new Set(
                  activity.flow.filter(
                    (flowId): flowId is string => typeof flowId === "string" && flowId !== id,
                  ),
                ),
              ]
            : [],
          roles: Array.isArray(activity.roles)
            ? activity.roles
                .filter(isRecord)
                .filter(
                  (assignment) =>
                    typeof assignment.roleId === "string" &&
                    RESPONSIBILITY_LEVELS.includes(
                      assignment.responsibility as ResponsibilityLevel,
                    ),
                )
                .map((assignment) => ({
                  roleId: assignment.roleId as string,
                  responsibility: assignment.responsibility as ResponsibilityLevel,
                }))
            : [],
          subtasks: Array.isArray(activity.subtasks)
            ? activity.subtasks.filter(isRecord).map((subtask) => ({
                id: typeof subtask.id === "string" && subtask.id ? subtask.id : uid(),
                title: sanitizeName(subtask.title, "Untitled Subtask"),
                ownerRoleId:
                  typeof subtask.ownerRoleId === "string" && subtask.ownerRoleId
                    ? subtask.ownerRoleId
                    : null,
                status: SUBTASK_STATUSES.includes(subtask.status as SubtaskStatus)
                  ? (subtask.status as SubtaskStatus)
                  : "planned",
                expectedOutput: sanitizeText(subtask.expectedOutput),
                notes: sanitizeText(subtask.notes),
              }))
            : [],
          // Schema v6 value-model links; pre-v6 data migrates to [].
          customerOutcomeIds: sanitizeIdList(activity.customerOutcomeIds),
          productPillarIds: sanitizeIdList(activity.productPillarIds),
          // Schema v7 documentation links + flow map; pre-v7 -> empty.
          productIds: sanitizeIdList(activity.productIds),
          sopIds: sanitizeIdList(activity.sopIds),
          flowSteps: sanitizeFlowSteps(activity.flowSteps, id),
        } satisfies Activity;
      })
    : [];

  return {
    types,
    roles,
    pillars,
    activities,
    settings: sanitizeSettings(raw.settings),
    profile: sanitizeProfile(raw.profile),
    products: sanitizeProducts(raw.products),
    customerSegments: sanitizeSegments(raw.customerSegments),
    customerOutcomes: sanitizeOutcomes(raw.customerOutcomes),
    productPillars: sanitizeProductPillars(raw.productPillars),
    kpis: sanitizeKpis(raw.kpis),
    sops: sanitizeSops(raw.sops),
  };
}

/**
 * A payload "looks like" planner data when it is an object carrying at
 * least one of the document's arrays. Anything else (a bare number, an
 * unrelated JSON file, `{}`) is corrupt/wrong-shape, never empty data.
 */
export function isPlannerShape(value: unknown): boolean {
  if (!isRecord(value) || Array.isArray(value)) return false;
  return ["types", "roles", "pillars", "activities"].some((key) =>
    Array.isArray((value as Record<string, unknown>)[key]),
  );
}

/** Classify a raw planner payload (stored or imported file contents). */
export function parsePlannerPayload(raw: string): PayloadParseResult {
  return parsePayload(raw, isPlannerShape);
}

/** Sanitize + integrity-repair untrusted planner data. */
export function toPlannerState(data: unknown): { state: AppState; issueCount: number } {
  const repaired = repairWorkspace(sanitizeState(data));
  return { state: repaired.planner, issueCount: repaired.issues.length };
}

export type PlannerLoadResult = StoredDocumentResult<AppState>;

/**
 * Load the planner document, distinguishing none / valid / corrupt /
 * unsupported. Corrupt or unsupported data is preserved in the backup
 * slot and reported — it is never replaced with defaults here, and
 * callers must not autosave over it (recovery flow, M1).
 * Legacy v1.0.0 raw data migrates losslessly (`migrated: true`).
 */
export function loadPlanner(
  storage: StorageLike | null = defaultStorage(),
  keys: WorkspaceKeys = LEGACY_WORKSPACE_KEYS,
): PlannerLoadResult {
  return loadStoredDocument({
    storage,
    key: keys.planner,
    legacyKeys: keys.legacyPlanner,
    backupKey: keys.plannerBackup,
    parse: parsePlannerPayload,
    toState: toPlannerState,
  });
}

/** Persist the planner in the current envelope. Failures are reported. */
export function savePlanner(
  state: AppState,
  storage: StorageLike | null = defaultStorage(),
  keys: WorkspaceKeys = LEGACY_WORKSPACE_KEYS,
): SaveResult {
  return writeEnvelope(storage, keys.planner, state);
}

/** Classify the planner backup slot (null when no backup exists). */
export function loadPlannerBackup(
  storage: StorageLike | null = defaultStorage(),
  keys: WorkspaceKeys = LEGACY_WORKSPACE_KEYS,
): PlannerLoadResult | null {
  return loadBackupDocument({
    storage,
    backupKey: keys.plannerBackup,
    parse: parsePlannerPayload,
    toState: toPlannerState,
  });
}

/**
 * Remove planner keys. `includeBackup` is for the explicit full reset;
 * recovery "start fresh" keeps the backup so the original stays
 * recoverable.
 */
export function clearPlannerStorage(
  storage: StorageLike | null = defaultStorage(),
  options: { includeBackup?: boolean; keys?: WorkspaceKeys } = {},
): boolean {
  if (!storage) return false;
  const workspaceKeys = options.keys ?? LEGACY_WORKSPACE_KEYS;
  let cleared = true;
  const keys = [
    workspaceKeys.planner,
    ...workspaceKeys.legacyPlanner,
    ...(options.includeBackup ? [workspaceKeys.plannerBackup] : []),
  ];
  for (const key of keys) {
    try {
      storage.removeItem(key);
      if (storage.getItem(key) !== null) cleared = false;
    } catch {
      // Report, never claim a reset removed data it could not remove.
      cleared = false;
    }
  }
  return cleared;
}

/**
 * Remove only the legacy planner keys, after a replacement document
 * has been saved to the main key (recovery "start fresh", B-27: the
 * original is overwritten by the verified save, never cleared first
 * into a gap where a failed save would lose it).
 */
export function clearLegacyPlannerStorage(
  storage: StorageLike | null = defaultStorage(),
  keys: WorkspaceKeys = LEGACY_WORKSPACE_KEYS,
): boolean {
  if (!storage) return false;
  let cleared = true;
  for (const key of keys.legacyPlanner) {
    try {
      storage.removeItem(key);
      if (storage.getItem(key) !== null) cleared = false;
    } catch {
      cleared = false;
    }
  }
  return cleared;
}
