import {
  CONTACT_KINDS,
  CONTACT_TYPES,
  CURRENCIES,
  DEFAULT_CONTACT_KIND,
  DEFAULT_CONTACT_TYPE,
  DEFAULT_INTERACTION_KIND,
  AUDIT_ENTITY_KINDS,
  AUDIT_EVENT_KINDS,
  AUDIT_SOURCES,
  DEFAULT_AUDIT_SOURCE,
  IMPROVEMENT_PRIORITIES,
  SNAPSHOT_KINDS,
  IMPROVEMENT_SOURCE_KINDS,
  IMPROVEMENT_STATUSES,
  DEFAULT_IMPROVEMENT_PRIORITY,
  DEFAULT_IMPROVEMENT_SOURCE_KIND,
  DEFAULT_IMPROVEMENT_STATUS,
  INTERACTION_KINDS,
  CALENDAR_EVENT_KINDS,
  CALENDAR_LIMITS,
  DEFAULT_CALENDAR_EVENT_KIND,
  ROADMAP_LIMITS,
  ROADMAP_MEASUREMENT_RULES,
  DEFAULT_TASK_PRIORITY,
  DEFAULT_TASK_STATUS,
  EXECUTION_LIMITS,
  EXECUTION_OUTCOMES,
  FLOW_STEP_KINDS,
  ROUTINE_CADENCES,
  ROUTINE_KINDS,
  TASK_PLANNING,
  TASK_PRIORITIES,
  TASK_RECURRENCES,
  TASK_RECURRENCE_LIMITS,
  TASK_STATUSES,
  WEEKDAY_INDEX,
  DEFAULT_CURRENCY,
  DEFAULT_LANE_COLOR,
  INDUSTRIES,
  LEGACY_WORKSPACE_KEYS,
  LOGO_LIMITS,
  PRODUCT_KINDS,
  STARTUP_STAGES,
  STORAGE_KEYS,
  type ContactKind,
  type ContactType,
  type CurrencyCode,
  type ExecutionOutcome,
  type AuditEntityKind,
  type AuditEventKind,
  type AuditSource,
  type ImprovementPriority,
  type SnapshotKind,
  type ImprovementSourceKind,
  type ImprovementStatus,
  type InteractionKind,
  type CalendarEventKind,
  type RoadmapMeasurementRule,
  type FlowStepKind,
  type IndustryId,
  type ProductKind,
  type RoutineCadence,
  type RoutineKind,
  type StartupStage,
  type TaskPriority,
  type TaskRecurrence,
  type TaskStatus,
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
import { FIVE_S_SECTION_KEYS, type FiveSSectionKey } from "./five-s-types";
import type {
  Activity,
  ActivityFlowStep,
  AppState,
  CustomerOutcome,
  CustomerSegment,
  ChecklistItem,
  Contact,
  ExecutionRecord,
  AuditEvent,
  HistoricalSnapshot,
  ImprovementAction,
  Kpi,
  MetricSnapshot,
  OperationalTask,
  Product,
  ProductPillar,
  CalendarEvent,
  ExpectedOutcome,
  RoadmapInitiative,
  RoadmapMilestone,
  Role,
  Routine,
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
  // Schema v8 (M14): the role "My Tasks" filters by; older data -> null.
  return {
    currency,
    bottleneck: sanitizeBottleneckSettings(raw.bottleneck),
    myRoleId: typeof raw.myRoleId === "string" && raw.myRoleId ? raw.myRoleId : null,
    calendarTimeZone: sanitizeTimeZone(raw.calendarTimeZone),
  };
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
    reviewDate: sanitizeIsoDate(sop.reviewDate),
    ownerRoleId: sanitizeNullableId(sop.ownerRoleId),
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

/** ISO timestamp or "" (task/execution timestamps, M14). */
function sanitizeTimestamp(value: unknown): string {
  if (typeof value !== "string" || !value) return "";
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? "" : new Date(parsed).toISOString();
}

function sanitizeChecklist(value: unknown): ChecklistItem[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((item) => ({
    id: typeof item.id === "string" && item.id ? item.id : uid(),
    title: sanitizeText(item.title),
    done: item.done === true,
  }));
}

/** http(s) attachment URL or "" — other protocols never survive import. */
function sanitizeAttachmentUrl(value: unknown): string {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value.trim());
    return (TASK_PLANNING.attachmentProtocols as readonly string[]).includes(url.protocol)
      ? url.toString()
      : "";
  } catch {
    return "";
  }
}

/** Operational tasks (M14); pre-v8 data migrates to none. */
function sanitizeTasks(value: unknown): OperationalTask[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((task) => {
    const id = typeof task.id === "string" && task.id ? task.id : uid();
    const interval =
      typeof task.recurrenceInterval === "number" && Number.isFinite(task.recurrenceInterval)
        ? Math.min(
            TASK_RECURRENCE_LIMITS.interval.max,
            Math.max(TASK_RECURRENCE_LIMITS.interval.min, Math.round(task.recurrenceInterval)),
          )
        : TASK_RECURRENCE_LIMITS.interval.default;
    return {
      id,
      title: sanitizeName(task.title, "Untitled Task"),
      description: sanitizeText(task.description),
      status: TASK_STATUSES.includes(task.status as TaskStatus)
        ? (task.status as TaskStatus)
        : DEFAULT_TASK_STATUS,
      priority: TASK_PRIORITIES.includes(task.priority as TaskPriority)
        ? (task.priority as TaskPriority)
        : DEFAULT_TASK_PRIORITY,
      startDate: sanitizeIsoDate(task.startDate),
      dueDate: sanitizeIsoDate(task.dueDate),
      completedAt: sanitizeTimestamp(task.completedAt) || null,
      assignedRoleId: sanitizeNullableId(task.assignedRoleId),
      assignedPersonName: sanitizeText(task.assignedPersonName),
      // Contact link (M15, validated in integrity) and roadmap-item
      // link (M18, opaque until that module validates it).
      contactId: sanitizeNullableId(task.contactId),
      activityId: sanitizeNullableId(task.activityId),
      productId: sanitizeNullableId(task.productId),
      roadmapItemId: sanitizeNullableId(task.roadmapItemId),
      dependencyTaskIds: sanitizeIdList(task.dependencyTaskIds).filter((dep) => dep !== id),
      recurrence: TASK_RECURRENCES.includes(task.recurrence as TaskRecurrence)
        ? (task.recurrence as TaskRecurrence)
        : "none",
      recurrenceInterval: interval,
      recurrenceEndDate: sanitizeIsoDate(task.recurrenceEndDate),
      attachments: Array.isArray(task.attachments)
        ? task.attachments
            .filter(isRecord)
            .map((attachment) => ({
              id: typeof attachment.id === "string" && attachment.id ? attachment.id : uid(),
              label: sanitizeText(attachment.label),
              url: sanitizeAttachmentUrl(attachment.url),
            }))
            .filter((attachment) => attachment.url !== "")
        : [],
      checklist: sanitizeChecklist(task.checklist),
      comments: Array.isArray(task.comments)
        ? task.comments.filter(isRecord).map((comment) => ({
            id: typeof comment.id === "string" && comment.id ? comment.id : uid(),
            authorName: sanitizeText(comment.authorName),
            body: sanitizeText(comment.body),
            createdAt: sanitizeTimestamp(comment.createdAt),
          }))
        : [],
      createdAt: sanitizeTimestamp(task.createdAt),
      updatedAt: sanitizeTimestamp(task.updatedAt),
    };
  });
}

/** Activity execution records (M14); pre-v8 data migrates to none. */
function sanitizeExecutions(value: unknown): ExecutionRecord[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((record) => ({
    id: typeof record.id === "string" && record.id ? record.id : uid(),
    activityId: sanitizeNullableId(record.activityId),
    activityNameSnapshot: sanitizeText(record.activityNameSnapshot),
    taskId: sanitizeNullableId(record.taskId),
    startedAt: sanitizeTimestamp(record.startedAt),
    endedAt: sanitizeTimestamp(record.endedAt),
    executorRoleId: sanitizeNullableId(record.executorRoleId),
    executorName: sanitizeText(record.executorName),
    executorContactId: sanitizeNullableId(record.executorContactId),
    actualDurationMinutes:
      typeof record.actualDurationMinutes === "number" &&
      Number.isFinite(record.actualDurationMinutes)
        ? Math.max(EXECUTION_LIMITS.durationMinutes.min, record.actualDurationMinutes)
        : null,
    actualCost:
      typeof record.actualCost === "number" && Number.isFinite(record.actualCost)
        ? Math.max(EXECUTION_LIMITS.cost.min, record.actualCost)
        : EXECUTION_LIMITS.cost.default,
    outcome: EXECUTION_OUTCOMES.includes(record.outcome as ExecutionOutcome)
      ? (record.outcome as ExecutionOutcome)
      : "success",
    outcomeNotes: sanitizeText(record.outcomeNotes),
    blockers: sanitizeText(record.blockers),
    notes: sanitizeText(record.notes),
    handoffs: Array.isArray(record.handoffs)
      ? record.handoffs.filter(isRecord).map((handoff) => ({
          id: typeof handoff.id === "string" && handoff.id ? handoff.id : uid(),
          toRoleId: sanitizeNullableId(handoff.toRoleId),
          toPersonName: sanitizeText(handoff.toPersonName),
          note: sanitizeText(handoff.note),
          at: sanitizeTimestamp(handoff.at),
        }))
      : [],
    createdAt: sanitizeTimestamp(record.createdAt),
  }));
}

/** Daily/weekly routines (M14); pre-v8 data migrates to none. */
function sanitizeRoutines(value: unknown): Routine[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((routine) => ({
    id: typeof routine.id === "string" && routine.id ? routine.id : uid(),
    title: sanitizeName(routine.title, "Untitled Routine"),
    kind: ROUTINE_KINDS.includes(routine.kind as RoutineKind)
      ? (routine.kind as RoutineKind)
      : "daily-task",
    cadence: ROUTINE_CADENCES.includes(routine.cadence as RoutineCadence)
      ? (routine.cadence as RoutineCadence)
      : "daily",
    weekday:
      typeof routine.weekday === "number" && Number.isFinite(routine.weekday)
        ? Math.min(WEEKDAY_INDEX.max, Math.max(WEEKDAY_INDEX.min, Math.round(routine.weekday)))
        : WEEKDAY_INDEX.default,
    activityId: sanitizeNullableId(routine.activityId),
    roleId: sanitizeNullableId(routine.roleId),
    checklist: sanitizeChecklist(routine.checklist),
    reminderTime:
      typeof routine.reminderTime === "string" &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(routine.reminderTime)
        ? routine.reminderTime
        : "",
    notes: sanitizeText(routine.notes),
    enabled: routine.enabled !== false,
    lastCompletedDate: sanitizeIsoDate(routine.lastCompletedDate),
    createdAt: sanitizeTimestamp(routine.createdAt),
    updatedAt: sanitizeTimestamp(routine.updatedAt),
  }));
}

/** Contacts & relationships (M15); pre-v9 data migrates to none. */
function sanitizeContacts(value: unknown): Contact[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((contact) => {
    const id = typeof contact.id === "string" && contact.id ? contact.id : uid();
    return {
      id,
      name: sanitizeName(contact.name, "Untitled Contact"),
      kind: CONTACT_KINDS.includes(contact.kind as ContactKind)
        ? (contact.kind as ContactKind)
        : DEFAULT_CONTACT_KIND,
      type: CONTACT_TYPES.includes(contact.type as ContactType)
        ? (contact.type as ContactType)
        : DEFAULT_CONTACT_TYPE,
      customType: sanitizeText(contact.customType),
      organization: sanitizeText(contact.organization),
      organizationContactId: sanitizeNullableId(contact.organizationContactId),
      relatedCompanyIds: sanitizeIdList(contact.relatedCompanyIds).filter(
        (companyId) => companyId !== id,
      ),
      position: sanitizeText(contact.position),
      email: sanitizeText(contact.email),
      phone: sanitizeText(contact.phone),
      website: sanitizeText(contact.website),
      address: sanitizeText(contact.address),
      notes: sanitizeText(contact.notes),
      roleIds: sanitizeIdList(contact.roleIds),
      activityIds: sanitizeIdList(contact.activityIds),
      productIds: sanitizeIdList(contact.productIds),
      interactions: Array.isArray(contact.interactions)
        ? contact.interactions.filter(isRecord).map((interaction) => ({
            id: typeof interaction.id === "string" && interaction.id ? interaction.id : uid(),
            at: sanitizeTimestamp(interaction.at),
            kind: INTERACTION_KINDS.includes(interaction.kind as InteractionKind)
              ? (interaction.kind as InteractionKind)
              : DEFAULT_INTERACTION_KIND,
            summary: sanitizeText(interaction.summary),
            notes: sanitizeText(interaction.notes),
            taskId: sanitizeNullableId(interaction.taskId),
            activityId: sanitizeNullableId(interaction.activityId),
          }))
        : [],
      nextFollowUpDate: sanitizeIsoDate(contact.nextFollowUpDate),
      createdAt: sanitizeTimestamp(contact.createdAt),
      updatedAt: sanitizeTimestamp(contact.updatedAt),
    };
  });
}

/** Metric snapshot (M16) from untrusted data; null when unusable. */
function sanitizeMetricSnapshot(value: unknown): MetricSnapshot | null {
  if (!isRecord(value)) return null;
  const metrics = sanitizeMetrics(value);
  return {
    time: metrics.time,
    expectedTime: metrics.expectedTime,
    cost: metrics.cost,
    efficiency: metrics.efficiency,
    frequency: metrics.frequency,
    measurementPeriod: metrics.measurementPeriod,
    capturedAt: sanitizeTimestamp(value.capturedAt),
  };
}

/** Improvement Actions (M16); pre-v10 data migrates to none. */
function sanitizeImprovements(value: unknown): ImprovementAction[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((action) => ({
    id: typeof action.id === "string" && action.id ? action.id : uid(),
    title: sanitizeName(action.title, "Untitled Improvement"),
    sourceKind: IMPROVEMENT_SOURCE_KINDS.includes(action.sourceKind as ImprovementSourceKind)
      ? (action.sourceKind as ImprovementSourceKind)
      : DEFAULT_IMPROVEMENT_SOURCE_KIND,
    sourceActivityId: sanitizeNullableId(action.sourceActivityId),
    sourceActivityNameSnapshot: sanitizeText(action.sourceActivityNameSnapshot),
    sourceExecutionId: sanitizeNullableId(action.sourceExecutionId),
    sourceExecutionLabelSnapshot: sanitizeText(action.sourceExecutionLabelSnapshot),
    wasteKey:
      typeof action.wasteKey === "string" && action.wasteKey in WASTE_LABELS
        ? (action.wasteKey as WasteKey)
        : null,
    fiveSSection: FIVE_S_SECTION_KEYS.includes(action.fiveSSection as FiveSSectionKey)
      ? (action.fiveSSection as FiveSSectionKey)
      : null,
    problem: sanitizeText(action.problem),
    rootCause: sanitizeText(action.rootCause),
    objective: sanitizeText(action.objective),
    proposedAction: sanitizeText(action.proposedAction),
    ownerRoleId: sanitizeNullableId(action.ownerRoleId),
    ownerName: sanitizeText(action.ownerName),
    priority: IMPROVEMENT_PRIORITIES.includes(action.priority as ImprovementPriority)
      ? (action.priority as ImprovementPriority)
      : DEFAULT_IMPROVEMENT_PRIORITY,
    status: IMPROVEMENT_STATUSES.includes(action.status as ImprovementStatus)
      ? (action.status as ImprovementStatus)
      : DEFAULT_IMPROVEMENT_STATUS,
    targetDate: sanitizeIsoDate(action.targetDate),
    completedAt: sanitizeTimestamp(action.completedAt) || null,
    expectedImpact: sanitizeText(action.expectedImpact),
    actualImpact: sanitizeText(action.actualImpact),
    metricsBefore: sanitizeMetricSnapshot(action.metricsBefore),
    metricsAfter: sanitizeMetricSnapshot(action.metricsAfter),
    createdAt: sanitizeTimestamp(action.createdAt),
    updatedAt: sanitizeTimestamp(action.updatedAt),
  }));
}

/**
 * Audit events (M17); pre-v11 data migrates to none. Incomplete
 * entries (missing/invalid timestamp or summary) are kept and
 * flagged, never dropped or given invented values. Duplicates by id
 * or dedupeKey collapse to the first occurrence.
 */
function sanitizeAuditEvents(value: unknown): AuditEvent[] {
  if (!Array.isArray(value)) return [];
  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  const events: AuditEvent[] = [];
  for (const raw of value.filter(isRecord)) {
    const id = typeof raw.id === "string" && raw.id ? raw.id : uid();
    const dedupeKey = sanitizeText(raw.dedupeKey) || id;
    if (seenIds.has(id) || seenKeys.has(dedupeKey)) continue;
    seenIds.add(id);
    seenKeys.add(dedupeKey);
    const at = sanitizeTimestamp(raw.at);
    const summary = sanitizeText(raw.summary);
    events.push({
      id,
      at,
      kind: AUDIT_EVENT_KINDS.includes(raw.kind as AuditEventKind)
        ? (raw.kind as AuditEventKind)
        : "activity-documentation-changed",
      source: AUDIT_SOURCES.includes(raw.source as AuditSource)
        ? (raw.source as AuditSource)
        : DEFAULT_AUDIT_SOURCE,
      entityKind: AUDIT_ENTITY_KINDS.includes(raw.entityKind as AuditEntityKind)
        ? (raw.entityKind as AuditEntityKind)
        : "activity",
      entityId: sanitizeNullableId(raw.entityId),
      entityNameSnapshot: sanitizeText(raw.entityNameSnapshot),
      activityId: sanitizeNullableId(raw.activityId),
      activityNameSnapshot: sanitizeText(raw.activityNameSnapshot),
      summary,
      changedFields: sanitizeIdList(raw.changedFields),
      actorName: sanitizeText(raw.actorName),
      snapshotId: sanitizeNullableId(raw.snapshotId),
      dedupeKey,
      incomplete: raw.incomplete === true || !at,
    });
  }
  return events;
}

/**
 * Historical snapshots (M17). Data is preserved verbatim (immutable
 * history); only the envelope fields are coerced. Unknown kinds are
 * dropped because they cannot be interpreted or restored safely.
 */
function sanitizeSnapshots(value: unknown): HistoricalSnapshot[] {
  if (!Array.isArray(value)) return [];
  const seenIds = new Set<string>();
  const snapshots: HistoricalSnapshot[] = [];
  for (const raw of value.filter(isRecord)) {
    if (!SNAPSHOT_KINDS.includes(raw.kind as SnapshotKind)) continue;
    const id = typeof raw.id === "string" && raw.id ? raw.id : uid();
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    snapshots.push({
      id,
      at: sanitizeTimestamp(raw.at),
      kind: raw.kind as SnapshotKind,
      entityId: sanitizeNullableId(raw.entityId),
      entityNameSnapshot: sanitizeText(raw.entityNameSnapshot),
      version:
        typeof raw.version === "number" && Number.isFinite(raw.version) && raw.version >= 1
          ? Math.floor(raw.version)
          : 1,
      reason: sanitizeText(raw.reason),
      data: raw.data ?? null,
    });
  }
  return snapshots;
}

function sanitizeMeasurementRule(value: unknown): RoadmapMeasurementRule {
  return ROADMAP_MEASUREMENT_RULES.includes(value as RoadmapMeasurementRule)
    ? (value as RoadmapMeasurementRule)
    : "weighted";
}

function sanitizeManualProgress(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(
        ROADMAP_LIMITS.manualProgress.max,
        Math.max(ROADMAP_LIMITS.manualProgress.min, value),
      )
    : ROADMAP_LIMITS.manualProgress.default;
}

/** Roadmap initiatives (M18); pre-v12 data migrates to none. */
function sanitizeInitiatives(value: unknown): RoadmapInitiative[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((item) => ({
    id: typeof item.id === "string" && item.id ? item.id : uid(),
    title: sanitizeName(item.title, "Untitled Initiative"),
    description: sanitizeText(item.description),
    objectiveIds: sanitizeIdList(item.objectiveIds),
    productPillarIds: sanitizeIdList(item.productPillarIds),
    productIds: sanitizeIdList(item.productIds),
    activityIds: sanitizeIdList(item.activityIds),
    improvementIds: sanitizeIdList(item.improvementIds),
    measurementRule: sanitizeMeasurementRule(item.measurementRule),
    manualProgress: sanitizeManualProgress(item.manualProgress),
    plannedStart: sanitizeIsoDate(item.plannedStart),
    plannedEnd: sanitizeIsoDate(item.plannedEnd),
    actualStart: sanitizeIsoDate(item.actualStart),
    actualEnd: sanitizeIsoDate(item.actualEnd),
    cancelled: item.cancelled === true,
    createdAt: sanitizeTimestamp(item.createdAt),
    updatedAt: sanitizeTimestamp(item.updatedAt),
  }));
}

/** Roadmap milestones (M18); pre-v12 data migrates to none. */
function sanitizeMilestones(value: unknown): RoadmapMilestone[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((item) => {
    const id = typeof item.id === "string" && item.id ? item.id : uid();
    return {
      id,
      initiativeId: sanitizeNullableId(item.initiativeId),
      title: sanitizeName(item.title, "Untitled Milestone"),
      description: sanitizeText(item.description),
      activityIds: sanitizeIdList(item.activityIds),
      improvementIds: sanitizeIdList(item.improvementIds),
      dependencyMilestoneIds: sanitizeIdList(item.dependencyMilestoneIds).filter(
        (dep) => dep !== id,
      ),
      measurementRule: sanitizeMeasurementRule(item.measurementRule),
      manualProgress: sanitizeManualProgress(item.manualProgress),
      plannedStart: sanitizeIsoDate(item.plannedStart),
      plannedEnd: sanitizeIsoDate(item.plannedEnd),
      actualStart: sanitizeIsoDate(item.actualStart),
      actualEnd: sanitizeIsoDate(item.actualEnd),
      cancelled: item.cancelled === true,
      createdAt: sanitizeTimestamp(item.createdAt),
      updatedAt: sanitizeTimestamp(item.updatedAt),
    };
  });
}

function sanitizeFiniteNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

/** Expected outcomes (M18); pre-v12 data migrates to none. */
function sanitizeExpectedOutcomes(value: unknown): ExpectedOutcome[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((item) => ({
    id: typeof item.id === "string" && item.id ? item.id : uid(),
    initiativeId: sanitizeNullableId(item.initiativeId),
    milestoneId: sanitizeNullableId(item.milestoneId),
    title: sanitizeName(item.title, "Untitled Expected Outcome"),
    description: sanitizeText(item.description),
    metricName: sanitizeText(item.metricName),
    unit: sanitizeText(item.unit),
    targetValue: sanitizeFiniteNumber(item.targetValue),
    actualValue: sanitizeFiniteNumber(item.actualValue),
    activityIds: sanitizeIdList(item.activityIds),
    createdAt: sanitizeTimestamp(item.createdAt),
    updatedAt: sanitizeTimestamp(item.updatedAt),
  }));
}

/** IANA time zone name or "" (device local); invalid zones clear. */
export function sanitizeTimeZone(value: unknown): string {
  if (typeof value !== "string" || !value) return "";
  try {
    Intl.DateTimeFormat(undefined, { timeZone: value });
    return value;
  } catch {
    return "";
  }
}

/** Standalone calendar events (M19); pre-v13 data migrates to none. */
function sanitizeCalendarEvents(value: unknown): CalendarEvent[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((item) => {
    const allDay = item.allDay === true;
    const startAt = allDay ? sanitizeIsoDate(item.startAt) : sanitizeTimestamp(item.startAt);
    const endAt = allDay ? sanitizeIsoDate(item.endAt) : sanitizeTimestamp(item.endAt);
    const interval =
      typeof item.recurrenceInterval === "number" && Number.isFinite(item.recurrenceInterval)
        ? Math.min(
            CALENDAR_LIMITS.recurrenceInterval.max,
            Math.max(CALENDAR_LIMITS.recurrenceInterval.min, Math.round(item.recurrenceInterval)),
          )
        : CALENDAR_LIMITS.recurrenceInterval.default;
    return {
      id: typeof item.id === "string" && item.id ? item.id : uid(),
      title: sanitizeName(item.title, "Untitled Event"),
      description: sanitizeText(item.description),
      kind: CALENDAR_EVENT_KINDS.includes(item.kind as CalendarEventKind)
        ? (item.kind as CalendarEventKind)
        : DEFAULT_CALENDAR_EVENT_KIND,
      startAt,
      endAt: endAt || startAt,
      allDay,
      timeZone: sanitizeTimeZone(item.timeZone),
      location: sanitizeText(item.location),
      activityIds: sanitizeIdList(item.activityIds),
      roleIds: sanitizeIdList(item.roleIds),
      contactIds: sanitizeIdList(item.contactIds),
      productIds: sanitizeIdList(item.productIds),
      roadmapMilestoneId: sanitizeNullableId(item.roadmapMilestoneId),
      recurrence: TASK_RECURRENCES.includes(item.recurrence as TaskRecurrence)
        ? (item.recurrence as TaskRecurrence)
        : "none",
      recurrenceInterval: interval,
      recurrenceEndDate: sanitizeIsoDate(item.recurrenceEndDate),
      reminderMinutesBefore:
        typeof item.reminderMinutesBefore === "number" &&
        Number.isFinite(item.reminderMinutesBefore)
          ? Math.min(
              CALENDAR_LIMITS.reminderMinutesBefore.max,
              Math.max(
                CALENDAR_LIMITS.reminderMinutesBefore.min,
                Math.round(item.reminderMinutesBefore),
              ),
            )
          : null,
      createdAt: sanitizeTimestamp(item.createdAt),
      updatedAt: sanitizeTimestamp(item.updatedAt),
    };
  });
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
          nextExecutionDate: sanitizeIsoDate(activity.nextExecutionDate),
          reviewDate: sanitizeIsoDate(activity.reviewDate),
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
    tasks: sanitizeTasks(raw.tasks),
    executions: sanitizeExecutions(raw.executions),
    routines: sanitizeRoutines(raw.routines),
    contacts: sanitizeContacts(raw.contacts),
    improvements: sanitizeImprovements(raw.improvements),
    auditEvents: sanitizeAuditEvents(raw.auditEvents),
    snapshots: sanitizeSnapshots(raw.snapshots),
    roadmapInitiatives: sanitizeInitiatives(raw.roadmapInitiatives),
    roadmapMilestones: sanitizeMilestones(raw.roadmapMilestones),
    expectedOutcomes: sanitizeExpectedOutcomes(raw.expectedOutcomes),
    calendarEvents: sanitizeCalendarEvents(raw.calendarEvents),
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
