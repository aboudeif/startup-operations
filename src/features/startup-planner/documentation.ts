import type {
  Activity,
  ActivityFlowStep,
  AppState,
  FlowStepKind,
  ResponsibilityLevel,
  Role,
  Sop,
} from "./types";

/**
 * Activity & Role Documentation domain logic (M13, docs/ACTIVITY_MODEL.md
 * and docs/ROLE_MODEL.md). React-free and string-free: generated role
 * descriptions are returned as structured entries with their source, and
 * the UI formats them through i18n-en.ts, so no user-facing text is
 * hardcoded here (Technical Requirements §6).
 */

/** A blank central role definition (schema v7 fields default empty). */
export function createRole(id: string, name: string, summary = ""): Role {
  return {
    id,
    name,
    summary,
    purpose: "",
    responsibilities: "",
    skills: "",
    authority: "",
    reportsToRoleId: null,
    kpiIds: [],
    sopIds: [],
    manualDescription: "",
  };
}

/** A blank SOP record. */
export function createSop(id: string, title = ""): Sop {
  return { id, title, purpose: "", steps: "", reviewDate: "", ownerRoleId: null };
}

/** A blank flow-map step of the given kind. */
export function createFlowStep(id: string, kind: FlowStepKind): ActivityFlowStep {
  return {
    id,
    kind,
    title: "",
    description: "",
    roleId: null,
    inputs: "",
    outputs: "",
    dependencyActivityIds: [],
  };
}

/** Split a one-per-line documentation field into trimmed non-empty lines. */
export function documentationLines(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

export interface RoleActivityLink {
  activity: Activity;
  /** RACI level, or null when linked only via subtask/flow step. */
  responsibility: ResponsibilityLevel | null;
  subtasksOwned: number;
  flowStepsOwned: number;
}

/**
 * Every activity a role takes part in — RACI assignment, owned
 * subtasks, or responsible flow steps — in workspace order. This is
 * the single derivation behind the role's related-activities list and
 * the activity <-> role navigation.
 */
export function roleActivityLinks(state: AppState, roleId: string): RoleActivityLink[] {
  const links: RoleActivityLink[] = [];
  for (const activity of state.activities) {
    const assignment = activity.roles.find((item) => item.roleId === roleId);
    const subtasksOwned = activity.subtasks.filter(
      (subtask) => subtask.ownerRoleId === roleId,
    ).length;
    const flowStepsOwned = activity.flowSteps.filter((step) => step.roleId === roleId).length;
    if (assignment || subtasksOwned > 0 || flowStepsOwned > 0) {
      links.push({
        activity,
        responsibility: assignment?.responsibility ?? null,
        subtasksOwned,
        flowStepsOwned,
      });
    }
  }
  return links;
}

export interface RoleHandoff {
  /** Activity the work leaves. */
  fromActivity: Activity;
  /** Activity the work goes to (flow link or step dependency). */
  toActivity: Activity;
  /** Flow step that performs the handoff, when it came from one. */
  step: ActivityFlowStep | null;
}

/**
 * Handoffs involving a role: activity flow links ("Connects To") out
 * of activities the role is assigned to, plus handoff/dependency flow
 * steps the role is responsible for. Derived, never stored.
 */
export function roleHandoffs(state: AppState, roleId: string): RoleHandoff[] {
  const byId = new Map(state.activities.map((activity) => [activity.id, activity]));
  const handoffs: RoleHandoff[] = [];
  const seen = new Set<string>();
  const push = (from: Activity, to: Activity, step: ActivityFlowStep | null) => {
    const key = `${from.id}->${to.id}:${step?.id ?? ""}`;
    if (seen.has(key)) return;
    seen.add(key);
    handoffs.push({ fromActivity: from, toActivity: to, step });
  };
  for (const activity of state.activities) {
    const assigned = activity.roles.some((assignment) => assignment.roleId === roleId);
    if (assigned) {
      for (const targetId of activity.flow) {
        const target = byId.get(targetId);
        if (target) push(activity, target, null);
      }
    }
    for (const step of activity.flowSteps) {
      if (step.roleId !== roleId) continue;
      for (const targetId of step.dependencyActivityIds) {
        const target = byId.get(targetId);
        if (target) push(activity, target, step);
      }
    }
  }
  return handoffs;
}

export interface RoleInputsOutputs {
  inputs: { line: string; activity: Activity }[];
  outputs: { line: string; activity: Activity }[];
}

/**
 * Inputs the role consumes and outputs it produces, gathered from the
 * activities it takes part in (activity-level fields plus its own
 * flow steps), each line keeping its source activity.
 */
export function roleInputsOutputs(state: AppState, roleId: string): RoleInputsOutputs {
  const inputs: RoleInputsOutputs["inputs"] = [];
  const outputs: RoleInputsOutputs["outputs"] = [];
  for (const { activity } of roleActivityLinks(state, roleId)) {
    for (const line of documentationLines(activity.inputs)) inputs.push({ line, activity });
    for (const line of documentationLines(activity.outputs)) outputs.push({ line, activity });
    for (const step of activity.flowSteps) {
      if (step.roleId !== roleId) continue;
      for (const line of documentationLines(step.inputs)) inputs.push({ line, activity });
      for (const line of documentationLines(step.outputs)) outputs.push({ line, activity });
    }
  }
  return { inputs, outputs };
}

/**
 * One line of the generated role description, with the source it was
 * generated from. The UI renders text + source label per entry, so the
 * user can always see *why* the description says what it says.
 */
export type GeneratedResponsibility =
  | { kind: "manual"; text: string }
  | {
      kind: "raci";
      activityId: string;
      activityName: string;
      responsibility: ResponsibilityLevel;
      expectedOutcome: string;
    }
  | {
      kind: "subtask";
      activityId: string;
      activityName: string;
      subtaskTitle: string;
      expectedOutput: string;
    }
  | {
      kind: "flow-step";
      activityId: string;
      activityName: string;
      stepTitle: string;
      stepKind: FlowStepKind;
    }
  | {
      kind: "handoff";
      fromActivityId: string;
      fromActivityName: string;
      toActivityId: string;
      toActivityName: string;
    }
  | { kind: "output"; activityId: string; activityName: string; line: string };

/**
 * Generate a role description from what the workspace already knows:
 * manual responsibilities, RACI assignments, owned subtasks, owned
 * flow steps, handoffs, and produced outputs. Pure and deterministic;
 * the result is shown with sources and only becomes the stored
 * description when the user explicitly copies it into the manual
 * description — regeneration never overwrites manual edits.
 */
export function generateRoleDescription(
  state: AppState,
  roleId: string,
): GeneratedResponsibility[] {
  const role = state.roles.find((item) => item.id === roleId);
  if (!role) return [];
  const entries: GeneratedResponsibility[] = [];

  for (const text of documentationLines(role.responsibilities)) {
    entries.push({ kind: "manual", text });
  }
  for (const link of roleActivityLinks(state, roleId)) {
    const { activity } = link;
    if (link.responsibility) {
      entries.push({
        kind: "raci",
        activityId: activity.id,
        activityName: activity.name,
        responsibility: link.responsibility,
        expectedOutcome: activity.expectedOutcome.trim(),
      });
    }
    for (const subtask of activity.subtasks) {
      if (subtask.ownerRoleId !== roleId) continue;
      entries.push({
        kind: "subtask",
        activityId: activity.id,
        activityName: activity.name,
        subtaskTitle: subtask.title,
        expectedOutput: subtask.expectedOutput.trim(),
      });
    }
    for (const step of activity.flowSteps) {
      if (step.roleId !== roleId) continue;
      entries.push({
        kind: "flow-step",
        activityId: activity.id,
        activityName: activity.name,
        stepTitle: step.title,
        stepKind: step.kind,
      });
    }
  }
  for (const handoff of roleHandoffs(state, roleId)) {
    entries.push({
      kind: "handoff",
      fromActivityId: handoff.fromActivity.id,
      fromActivityName: handoff.fromActivity.name,
      toActivityId: handoff.toActivity.id,
      toActivityName: handoff.toActivity.name,
    });
  }
  for (const { line, activity } of roleInputsOutputs(state, roleId).outputs) {
    entries.push({ kind: "output", activityId: activity.id, activityName: activity.name, line });
  }
  return entries;
}

/** Roles that report (directly) to this role. */
export function directReports(state: AppState, roleId: string): Role[] {
  return state.roles.filter((role) => role.reportsToRoleId === roleId);
}

/**
 * Would setting `roleId` to report to `reportsToRoleId` create a
 * reporting cycle (or a self-report)? Used by the editor to disable
 * invalid choices and by integrity repair to clear stored cycles.
 */
export function reportingCreatesCycle(
  state: AppState,
  roleId: string,
  reportsToRoleId: string | null,
): boolean {
  if (!reportsToRoleId) return false;
  if (reportsToRoleId === roleId) return true;
  const byId = new Map(state.roles.map((role) => [role.id, role]));
  const seen = new Set<string>([roleId]);
  let current: string | null = reportsToRoleId;
  while (current) {
    if (seen.has(current)) return true;
    seen.add(current);
    current = byId.get(current)?.reportsToRoleId ?? null;
  }
  return false;
}

/** SOPs linked from an activity, resolved in link order. */
export function sopsForActivity(state: AppState, activity: Activity): Sop[] {
  const byId = new Map(state.sops.map((sop) => [sop.id, sop]));
  return activity.sopIds.flatMap((id) => {
    const sop = byId.get(id);
    return sop ? [sop] : [];
  });
}

/** Activities documenting themselves with this SOP. */
export function activitiesForSop(state: AppState, sopId: string): Activity[] {
  return state.activities.filter((activity) => activity.sopIds.includes(sopId));
}

/** Roles linked to this SOP. */
export function rolesForSop(state: AppState, sopId: string): Role[] {
  return state.roles.filter((role) => role.sopIds.includes(sopId));
}
