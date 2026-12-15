import { describe, expect, it } from "vitest";
import { DEFAULT_STATE } from "./constants";
import { createActivity } from "./domain";
import { analyzeFlow, flowLinkKind } from "./flow-analysis";
import type { Activity, AppState } from "./types";

const stateWith = (activities: Activity[]): AppState => ({
  ...structuredClone(DEFAULT_STATE),
  activities,
});

const act = (
  id: string,
  typeId: string,
  flow: string[] = [],
  extra: Partial<Activity> = {},
): Activity => createActivity({ id, name: id.toUpperCase(), typeId, flow, ...extra });

const ownedBy = (roleId: string): Partial<Activity> => ({
  roles: [{ roleId, responsibility: "accountable" }],
});

describe("analyzeFlow", () => {
  it("classifies downstream, back-link, and same-lane relationships", () => {
    expect(flowLinkKind(0, 2)).toBe("downstream");
    expect(flowLinkKind(3, 1)).toBe("back-link");
    expect(flowLinkKind(1, 1)).toBe("same-lane");
    const analysis = analyzeFlow(
      stateWith([act("a", "t1", ["b"]), act("b", "t3", ["a", "c"]), act("c", "t3")]),
    );
    expect(analysis.links.map((link) => link.kind)).toEqual([
      "downstream",
      "back-link",
      "same-lane",
    ]);
    expect(analysis.incoming["b"]).toEqual(["a"]);
    expect(analysis.outgoing["b"]).toEqual(["a", "c"]);
  });

  it("lists independent, no-incoming, and no-outgoing without flagging independence as a problem", () => {
    const analysis = analyzeFlow(
      stateWith([act("a", "t1", ["b"]), act("b", "t2"), act("solo", "t3")]),
    );
    expect(analysis.independentIds).toEqual(["solo"]);
    expect(analysis.noIncomingIds).toEqual(["a", "solo"]);
    expect(analysis.noOutgoingIds).toEqual(["b", "solo"]);
    expect(analysis.withoutDependenciesIds).toEqual(analysis.noOutgoingIds);
    // Independence is informational: it creates no complex handoff/cycle.
    expect(analysis.complexHandoffs).toEqual([]);
    expect(analysis.cycles).toEqual([]);
  });

  it("detects branching and converging activities", () => {
    const analysis = analyzeFlow(
      stateWith([
        act("a", "t1", ["c", "d"]),
        act("b", "t1", ["c"]),
        act("c", "t2"),
        act("d", "t2"),
      ]),
    );
    expect(analysis.branchingIds.sort()).toEqual(["a", "c"]);
  });

  it("flags complex handoffs: cross-lane owner change, lane skip, back-link", () => {
    const analysis = analyzeFlow(
      stateWith([
        act("a", "t1", ["b"], ownedBy("r1")),
        act("b", "t2", ["c"], ownedBy("r2")),
        act("c", "t5", ["a"], ownedBy("r2")),
        act("d", "t2", ["e"], ownedBy("r2")),
        act("e", "t3", [], ownedBy("r2")),
      ]),
    );
    const byPair = new Map(analysis.links.map((l) => [`${l.fromId}->${l.toId}`, l]));
    expect(byPair.get("a->b")?.complex).toBe(true);
    expect(byPair.get("a->b")?.complexReasons).toContain("role-change");
    expect(byPair.get("b->c")?.complexReasons).toContain("skips-lane");
    expect(byPair.get("c->a")?.complexReasons).toContain("back-link");
    // Adjacent lane, same owner: an ordinary handoff.
    expect(byPair.get("d->e")?.complex).toBe(false);
  });

  it("finds circular dependencies as strongly connected sets", () => {
    const analysis = analyzeFlow(
      stateWith([
        act("a", "t1", ["b"]),
        act("b", "t2", ["c"]),
        act("c", "t3", ["a", "d"]),
        act("d", "t4"),
      ]),
    );
    expect(analysis.cycles).toHaveLength(1);
    expect([...analysis.cycles[0]].sort()).toEqual(["a", "b", "c"]);
  });

  it("computes the critical path by total execution time, not step count", () => {
    const timed = (id: string, typeId: string, flow: string[], time: number) =>
      act(id, typeId, flow, {
        metrics: {
          time,
          expectedTime: null,
          cost: 0,
          efficiency: 80,
          frequency: null,
          measurementPeriod: "per-run",
        },
      });
    const analysis = analyzeFlow(
      stateWith([
        timed("a", "t1", ["b", "c"], 1),
        timed("b", "t2", ["d"], 1),
        timed("c", "t2", [], 10),
        timed("d", "t3", [], 1),
      ]),
    );
    expect(analysis.criticalPath).toEqual({ activityIds: ["a", "c"], totalTimeHours: 11 });
  });

  it("critical path survives cycles and is null without links", () => {
    const cyclic = analyzeFlow(stateWith([act("a", "t1", ["b"]), act("b", "t2", ["a"])]));
    expect(cyclic.criticalPath?.activityIds.sort()).toEqual(["a", "b"]);
    expect(analyzeFlow(stateWith([act("a", "t1")])).criticalPath).toBeNull();
    expect(analyzeFlow(stateWith([])).links).toEqual([]);
  });

  it("ignores dangling and duplicate links instead of crashing", () => {
    const analysis = analyzeFlow(stateWith([act("a", "t1", ["ghost", "b", "b"]), act("b", "t2")]));
    expect(analysis.links).toHaveLength(1);
    expect(analysis.outgoing["a"]).toEqual(["b"]);
  });
});
