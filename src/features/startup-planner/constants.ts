import { DEFAULT_WORKSPACE_SETTINGS, STORAGE_KEYS } from "../../config/app-config";
import { STRINGS } from "../../config/i18n-en";
import { createRole } from "./documentation";
import type { AppState, ResponsibilityLevel, SubtaskStatus, WarningLevel, WasteKey } from "./types";

export const WASTE_LABELS: Record<WasteKey, string> = STRINGS.labels.wastes;

export const RESPONSIBILITY_META: Record<
  ResponsibilityLevel,
  { label: string; short: string; description: string; tone: string }
> = {
  accountable: { ...STRINGS.labels.responsibility.accountable, tone: "bg-primary/10 text-primary" },
  responsible: {
    ...STRINGS.labels.responsibility.responsible,
    tone: "bg-[--success]/12 text-[--success]",
  },
  consulted: {
    ...STRINGS.labels.responsibility.consulted,
    tone: "bg-[--warning]/14 text-amber-700 dark:text-amber-300",
  },
  informed: { ...STRINGS.labels.responsibility.informed, tone: "bg-muted text-muted-foreground" },
};

export const SUBTASK_STATUS_META: Record<SubtaskStatus, { label: string; tone: string }> = {
  planned: { label: STRINGS.labels.subtaskStatus.planned, tone: "bg-muted text-muted-foreground" },
  active: { label: STRINGS.labels.subtaskStatus.active, tone: "bg-primary/10 text-primary" },
  done: { label: STRINGS.labels.subtaskStatus.done, tone: "bg-[--success]/12 text-[--success]" },
};

export const ALL_PILLARS = [
  { label: "Functionality", description: "Does it do what it is supposed to do?" },
  { label: "Usability", description: "Is it easy and intuitive to use?" },
  { label: "Reliability", description: "Does it work consistently without failure?" },
  { label: "Performance", description: "How well does it perform under real conditions?" },
  { label: "Quality / Durability", description: "How long-lasting or well-made is it?" },
  { label: "Aesthetics / Design", description: "Does it look and feel good?" },
  { label: "Compatibility / Integration", description: "Does it work well with other systems?" },
  { label: "Safety & Security", description: "Is it safe and secure to use?" },
  { label: "Value for Money", description: "Is it worth the cost?" },
  { label: "Support & Trust", description: "Is there good support and a trusted brand?" },
  { label: "Availability / Accessibility", description: "Can users easily access and use it?" },
  {
    label: "Maintainability / Supportability",
    description: "Is it easy to maintain, fix, or update?",
  },
  { label: "Interoperability", description: "Can it integrate with multiple systems/tools?" },
  { label: "Convenience", description: "How effortless is it to use in daily life?" },
  { label: "Emotional Appeal", description: "Does it create positive feelings or satisfaction?" },
  { label: "Sustainability", description: "Is it environmentally friendly or ethical?" },

  // { label: "Customer Value", description: "Does this workflow create obvious customer value?" },
  // {
  //   label: "Repeatability",
  //   description: "Can the process run consistently without heroic effort?",
  // },
  // { label: "Profitability", description: "Does the activity support margin and cash discipline?" },
  // { label: "Speed", description: "Can the team move quickly enough to learn and ship?" },
  // { label: "Quality", description: "Does the outcome meet the standard your brand needs?" },
  // {
  //   label: "Visibility",
  //   description: "Can the founder see progress, risks, and blockers clearly?",
  // },
  // { label: "Delegatability", description: "Can a future teammate take this over with confidence?" },
  // { label: "Scalability", description: "Will the workflow hold up as demand and complexity grow?" },
  // {
  //   label: "Integration",
  //   description: "Does it connect cleanly with adjacent functions and tools?",
  // },
  // {
  //   label: "Risk Control",
  //   description: "Does it reduce legal, financial, or operational exposure?",
  // },
  // {
  //   label: "Learning Loop",
  //   description: "Does it create feedback that improves future decisions?",
  // },
  // {
  //   label: "Founder Leverage",
  //   description: "Does it free the founder to work on higher-value moves?",
  // },
];

export const PALETTE = [
  "#0f766e",
  "#2563eb",
  "#d97706",
  "#dc2626",
  "#7c3aed",
  "#059669",
  "#db2777",
  "#475569",
];

export const DEFAULT_STATE: AppState = {
  types: [
    { id: "t1", name: "Inbound Logistics", color: "#6366f1" },
    { id: "t2", name: "Operations", color: "#10b981" },
    { id: "t3", name: "Outbound Logistics", color: "#f59e0b" },
    { id: "t4", name: "Marketing & Sales", color: "#ef4444" },
    { id: "t5", name: "Service", color: "#8b5cf6" },
  ],
  roles: [
    createRole("r1", "Founder", "Owns strategy, decisions, and handoff clarity."),
    createRole("r2", "Product Lead", "Shapes the offer, roadmap, and customer value."),
    createRole("r3", "Growth Lead", "Runs acquisition, conversion, and revenue learning."),
    createRole("r4", "Operations Lead", "Keeps delivery, systems, and reliability on track."),
  ],
  pillars: [],
  activities: [],
  profile: {
    name: "",
    logoDataUrl: null,
    industry: "",
    businessModel: "",
    stage: "",
    foundingDate: "",
    description: "",
    vision: "",
    mission: "",
    valueProposition: "",
    objectives: [],
  },
  products: [],
  customerSegments: [],
  customerOutcomes: [],
  productPillars: [],
  kpis: [],
  sops: [],
  tasks: [],
  executions: [],
  routines: [],
  contacts: [],
  improvements: [],
  auditEvents: [],
  snapshots: [],
  roadmapInitiatives: [],
  roadmapMilestones: [],
  expectedOutcomes: [],
  calendarEvents: [],
  settings: {
    ...DEFAULT_WORKSPACE_SETTINGS,
    bottleneck: { ...DEFAULT_WORKSPACE_SETTINGS.bottleneck },
    myRoleId: null,
    calendarTimeZone: "",
  },
};

/** Storage keys are centralized in src/config/app-config.ts. */
export const STORAGE_KEY = STORAGE_KEYS.planner;
export const LEGACY_STORAGE_KEYS = STORAGE_KEYS.legacyPlanner;
export const THEME_KEY = STORAGE_KEYS.theme;

export const warningStyles: Record<WarningLevel, { dot: string; label: string; ring: string }> = {
  green: {
    dot: "bg-[--success]",
    label: STRINGS.labels.warning.green,
    ring: "ring-[--success]/30",
  },
  yellow: {
    dot: "bg-[--warning]",
    label: STRINGS.labels.warning.yellow,
    ring: "ring-[--warning]/30",
  },
  red: { dot: "bg-destructive", label: STRINGS.labels.warning.red, ring: "ring-destructive/30" },
};
