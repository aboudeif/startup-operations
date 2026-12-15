import { DEFAULT_WORKSPACE_SETTINGS, STORAGE_KEYS } from "../../config/app-config";
import type { AppState, ResponsibilityLevel, SubtaskStatus, WarningLevel, WasteKey } from "./types";

export const WASTE_LABELS: Record<WasteKey, string> = {
  transport: "Transport",
  inventory: "Inventory",
  motion: "Motion",
  waiting: "Waiting",
  overproduction: "Overproduction",
  overprocessing: "Overprocessing",
  defects: "Defects",
};

export const RESPONSIBILITY_META: Record<
  ResponsibilityLevel,
  { label: string; short: string; description: string; tone: string }
> = {
  accountable: {
    label: "Accountable",
    short: "A",
    description: "Owns the outcome and final decision. Exactly one per activity.",
    tone: "bg-primary/10 text-primary",
  },
  responsible: {
    label: "Responsible",
    short: "R",
    description: "Executes the work directly. Can be several; does not own the final decision.",
    tone: "bg-[--success]/12 text-[--success]",
  },
  consulted: {
    label: "Consulted",
    short: "C",
    description: "Advises before important changes.",
    tone: "bg-[--warning]/14 text-amber-700 dark:text-amber-300",
  },
  informed: {
    label: "Informed",
    short: "I",
    description: "Needs visibility on progress and changes.",
    tone: "bg-muted text-muted-foreground",
  },
};

export const SUBTASK_STATUS_META: Record<SubtaskStatus, { label: string; tone: string }> = {
  planned: { label: "Planned", tone: "bg-muted text-muted-foreground" },
  active: { label: "Active", tone: "bg-primary/10 text-primary" },
  done: { label: "Done", tone: "bg-[--success]/12 text-[--success]" },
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
    { id: "r1", name: "Founder", summary: "Owns strategy, decisions, and handoff clarity." },
    { id: "r2", name: "Product Lead", summary: "Shapes the offer, roadmap, and customer value." },
    {
      id: "r3",
      name: "Growth Lead",
      summary: "Runs acquisition, conversion, and revenue learning.",
    },
    {
      id: "r4",
      name: "Operations Lead",
      summary: "Keeps delivery, systems, and reliability on track.",
    },
  ],
  pillars: [],
  activities: [],
  settings: {
    ...DEFAULT_WORKSPACE_SETTINGS,
    bottleneck: { ...DEFAULT_WORKSPACE_SETTINGS.bottleneck },
  },
};

/** Storage keys are centralized in src/config/app-config.ts. */
export const STORAGE_KEY = STORAGE_KEYS.planner;
export const LEGACY_STORAGE_KEYS = STORAGE_KEYS.legacyPlanner;
export const THEME_KEY = STORAGE_KEYS.theme;

export const warningStyles: Record<WarningLevel, { dot: string; label: string; ring: string }> = {
  green: { dot: "bg-[--success]", label: "Healthy", ring: "ring-[--success]/30" },
  yellow: { dot: "bg-[--warning]", label: "At Risk", ring: "ring-[--warning]/30" },
  red: { dot: "bg-destructive", label: "Critical", ring: "ring-destructive/30" },
};
