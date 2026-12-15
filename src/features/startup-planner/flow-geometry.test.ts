import { describe, expect, it } from "vitest";
import { FLOW_LAYOUT, flowEdgePath, flowNodeCenter } from "./flow-geometry";

const half = FLOW_LAYOUT.nodeWidth / 2;

describe("flowEdgePath", () => {
  it("routes rightward links from the right edge to the target's left edge", () => {
    const from = flowNodeCenter(0, 0);
    const to = flowNodeCenter(1, 1);
    const edge = flowEdgePath(from, to);
    expect(edge.direction).toBe("right");
    expect(edge.start).toEqual({ x: from.x + half, y: from.y });
    expect(edge.end).toEqual({ x: to.x - half, y: to.y });
    expect(edge.d.startsWith(`M ${edge.start.x} ${edge.start.y}`)).toBe(true);
    expect(edge.d.endsWith(`${edge.end.x} ${edge.end.y}`)).toBe(true);
  });

  it("routes leftward links from the left edge to the target's right edge", () => {
    const from = flowNodeCenter(3, 0);
    const to = flowNodeCenter(0, 2);
    const edge = flowEdgePath(from, to);
    expect(edge.direction).toBe("left");
    // Leaves on the side facing the target and the arrow lands on the
    // target's facing edge — not backwards through either node.
    expect(edge.start).toEqual({ x: from.x - half, y: from.y });
    expect(edge.end).toEqual({ x: to.x + half, y: to.y });
    expect(edge.end.x).toBeLessThan(edge.start.x);
  });

  it("bows same-lane links out to the side instead of crossing the nodes", () => {
    const from = flowNodeCenter(1, 0);
    const to = flowNodeCenter(1, 2);
    const edge = flowEdgePath(from, to);
    expect(edge.direction).toBe("same-lane");
    expect(edge.start).toEqual({ x: from.x + half, y: from.y });
    expect(edge.end).toEqual({ x: to.x + half, y: to.y });
    const bowX = from.x + half + FLOW_LAYOUT.sameLaneLoopOffset;
    expect(edge.d).toContain(`C ${bowX} ${from.y}, ${bowX} ${to.y}`);
  });

  it("keeps node centers aligned with the lane grid", () => {
    expect(flowNodeCenter(0, 0)).toEqual({
      x: FLOW_LAYOUT.paddingX + FLOW_LAYOUT.nodeCenterOffsetX,
      y: FLOW_LAYOUT.headerHeight,
    });
    expect(flowNodeCenter(2, 1).x - flowNodeCenter(1, 1).x).toBe(FLOW_LAYOUT.columnWidth);
    expect(flowNodeCenter(0, 2).y - flowNodeCenter(0, 1).y).toBe(FLOW_LAYOUT.rowHeight);
  });
});
