import type { Activity, AppState } from "./types";

/**
 * Flow-map analysis (M4, stabilization Phase 3). React-free and
 * storage-free: given the planner state it classifies every "Connects
 * To" link, finds starting/end/independent activities, branching,
 * complex handoffs, circular dependencies, and the critical
 * operational path. The map component only renders this.
 *
 * An activity with no links is reported as *independent*, never as a
 * problem: some activities are independent by nature (plan Phase 3.3).
 */

/** How a link relates to lane order. */
export type FlowLinkKind = "downstream" | "back-link" | "same-lane";

export type ComplexHandoffReason = "cross-lane" | "role-change" | "skips-lane" | "back-link";

export interface FlowLink {
  fromId: string;
  toId: string;
  kind: FlowLinkKind;
  /** Lane distance: target lane index minus source lane index. */
  laneDelta: number;
  /** True when the accountable owner differs across the handoff. */
  roleChange: boolean;
  complexReasons: ComplexHandoffReason[];
  /** Complex = cross-lane with an owner change, a lane skip, or a back-link across lanes. */
  complex: boolean;
}

export interface FlowAnalysis {
  links: FlowLink[];
  /** activityId -> ids feeding into it / it hands off to (valid links only). */
  incoming: Record<string, string[]>;
  outgoing: Record<string, string[]>;
  /** No links either way. Informational only — not a problem flag. */
  independentIds: string[];
  /** No incoming links: flow starting points. */
  noIncomingIds: string[];
  /** No outgoing links: end points. */
  noOutgoingIds: string[];
  /**
   * Activities declaring no "Connects To" dependencies. In this model
   * dependencies are the outgoing links, so this is the same set as
   * `noOutgoingIds`, named for the plan's wording.
   */
  withoutDependenciesIds: string[];
  /** Out-degree >= 2 (branches) or in-degree >= 2 (converges). */
  branchingIds: string[];
  complexHandoffs: FlowLink[];
  /** Each entry is one circular dependency (strongly connected set, size > 1, or a self-loop). */
  cycles: string[][];
  /** Longest chain by total execution time per run; null with no links. */
  criticalPath: { activityIds: string[]; totalTimeHours: number } | null;
}

function accountableRoleId(activity: Activity): string | null {
  return (
    activity.roles.find((assignment) => assignment.responsibility === "accountable")?.roleId ?? null
  );
}

/** Classify one link by lane order (unknown lanes sort as same-lane). */
export function flowLinkKind(fromLaneIndex: number, toLaneIndex: number): FlowLinkKind {
  if (fromLaneIndex < 0 || toLaneIndex < 0 || fromLaneIndex === toLaneIndex) return "same-lane";
  return toLaneIndex > fromLaneIndex ? "downstream" : "back-link";
}

export function analyzeFlow(state: AppState): FlowAnalysis {
  const byId = new Map(state.activities.map((activity) => [activity.id, activity]));
  const laneIndex = new Map(state.types.map((type, index) => [type.id, index]));
  const incoming: Record<string, string[]> = {};
  const outgoing: Record<string, string[]> = {};
  for (const activity of state.activities) {
    incoming[activity.id] = [];
    outgoing[activity.id] = [];
  }

  const links: FlowLink[] = [];
  for (const activity of state.activities) {
    const seen = new Set<string>();
    for (const targetId of activity.flow) {
      const target = byId.get(targetId);
      // Dangling/duplicate links are integrity-repaired on load; analysis
      // simply ignores anything that cannot be drawn.
      if (!target || seen.has(targetId)) continue;
      seen.add(targetId);
      const fromLane = laneIndex.get(activity.typeId) ?? -1;
      const toLane = laneIndex.get(target.typeId) ?? -1;
      const kind = flowLinkKind(fromLane, toLane);
      const laneDelta = fromLane < 0 || toLane < 0 ? 0 : toLane - fromLane;
      const roleChange = accountableRoleId(activity) !== accountableRoleId(target);
      const reasons: ComplexHandoffReason[] = [];
      if (kind !== "same-lane") reasons.push("cross-lane");
      if (roleChange && kind !== "same-lane") reasons.push("role-change");
      if (Math.abs(laneDelta) > 1) reasons.push("skips-lane");
      if (kind === "back-link") reasons.push("back-link");
      links.push({
        fromId: activity.id,
        toId: targetId,
        kind,
        laneDelta,
        roleChange,
        complexReasons: reasons,
        complex:
          (kind !== "same-lane" && roleChange) || Math.abs(laneDelta) > 1 || kind === "back-link",
      });
      outgoing[activity.id].push(targetId);
      incoming[targetId].push(activity.id);
    }
  }

  const ids = state.activities.map((activity) => activity.id);
  const noIncomingIds = ids.filter((id) => incoming[id].length === 0);
  const noOutgoingIds = ids.filter((id) => outgoing[id].length === 0);
  const independentIds = ids.filter((id) => incoming[id].length === 0 && outgoing[id].length === 0);
  const branchingIds = ids.filter((id) => outgoing[id].length >= 2 || incoming[id].length >= 2);
  const cycles = findCycles(ids, outgoing);
  return {
    links,
    incoming,
    outgoing,
    independentIds,
    noIncomingIds,
    noOutgoingIds,
    withoutDependenciesIds: [...noOutgoingIds],
    branchingIds,
    complexHandoffs: links.filter((link) => link.complex),
    cycles,
    criticalPath: links.length === 0 ? null : criticalPath(state.activities, outgoing, cycles),
  };
}

/** Tarjan SCC; a cycle is an SCC of size > 1 or a self-loop. */
function findCycles(ids: string[], outgoing: Record<string, string[]>): string[][] {
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const cycles: string[][] = [];
  let counter = 0;

  const visit = (id: string) => {
    index.set(id, counter);
    low.set(id, counter);
    counter += 1;
    stack.push(id);
    onStack.add(id);
    for (const next of outgoing[id] ?? []) {
      if (!index.has(next)) {
        visit(next);
        low.set(id, Math.min(low.get(id)!, low.get(next)!));
      } else if (onStack.has(next)) {
        low.set(id, Math.min(low.get(id)!, index.get(next)!));
      }
    }
    if (low.get(id) === index.get(id)) {
      const component: string[] = [];
      let member = "";
      do {
        member = stack.pop()!;
        onStack.delete(member);
        component.push(member);
      } while (member !== id);
      if (component.length > 1 || (outgoing[id] ?? []).includes(id)) {
        cycles.push(component.reverse());
      }
    }
  };
  for (const id of ids) if (!index.has(id)) visit(id);
  return cycles;
}

/**
 * Critical path = directed chain with the greatest total execution time
 * per run. Computed by DP over the SCC condensation (a DAG), so cycles
 * cannot make it loop forever: a cycle contributes the sum of its
 * members' times once, in cycle order. Ties break toward more steps,
 * then activity order, so the result is deterministic.
 */
function criticalPath(
  activities: Activity[],
  outgoing: Record<string, string[]>,
  cycles: string[][],
): { activityIds: string[]; totalTimeHours: number } {
  const timeOf = new Map(activities.map((a) => [a.id, Math.max(0, a.metrics.time)]));
  const componentOf = new Map<string, number>();
  const components: string[][] = [];
  for (const cycle of cycles) {
    const idx = components.length;
    components.push(cycle);
    for (const id of cycle) componentOf.set(id, idx);
  }
  for (const activity of activities) {
    if (!componentOf.has(activity.id)) {
      componentOf.set(activity.id, components.length);
      components.push([activity.id]);
    }
  }
  const compTime = components.map((members) =>
    members.reduce((sum, id) => sum + (timeOf.get(id) ?? 0), 0),
  );
  const compEdges: Set<number>[] = components.map(() => new Set<number>());
  for (const activity of activities) {
    const from = componentOf.get(activity.id)!;
    for (const targetId of outgoing[activity.id] ?? []) {
      const to = componentOf.get(targetId)!;
      if (to !== from) compEdges[from].add(to);
    }
  }

  // Longest path in a DAG via memoized DFS (condensation is acyclic).
  const best = new Map<number, { time: number; path: number[] }>();
  const solve = (comp: number): { time: number; path: number[] } => {
    const cached = best.get(comp);
    if (cached) return cached;
    let winner: { time: number; path: number[] } = { time: compTime[comp], path: [comp] };
    for (const next of [...compEdges[comp]].sort((a, b) => a - b)) {
      const rest = solve(next);
      const candidate = { time: compTime[comp] + rest.time, path: [comp, ...rest.path] };
      if (
        candidate.time > winner.time ||
        (candidate.time === winner.time && candidate.path.length > winner.path.length)
      ) {
        winner = candidate;
      }
    }
    best.set(comp, winner);
    return winner;
  };

  let winner: { time: number; path: number[] } | null = null;
  for (let comp = 0; comp < components.length; comp += 1) {
    const candidate = solve(comp);
    if (
      !winner ||
      candidate.time > winner.time ||
      (candidate.time === winner.time && candidate.path.length > winner.path.length)
    ) {
      winner = candidate;
    }
  }
  const activityIds = (winner?.path ?? []).flatMap((comp) => components[comp]);
  return {
    activityIds,
    totalTimeHours: Math.round((winner?.time ?? 0) * 100) / 100,
  };
}
