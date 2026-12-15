import { describe, expect, it } from "vitest";
import {
  FLOW_LAYOUT,
  flowEdgeLaneOffsets,
  flowEdgePath,
  flowNodeCenter,
  layoutFlowNodes,
  wrapFlowLabel,
} from "./flow-geometry";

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

describe("flowEdgePath lane offsets (M4)", () => {
  it("separates reciprocal edges so they do not draw on top of each other", () => {
    const a = flowNodeCenter(0, 0);
    const b = flowNodeCenter(1, 0);
    const offsets = flowEdgeLaneOffsets(
      [
        { fromId: "a", toId: "b" },
        { fromId: "b", toId: "a" },
      ],
      14,
    );
    const ab = flowEdgePath(a, b, offsets.get("a->b"));
    const ba = flowEdgePath(b, a, offsets.get("b->a"));
    expect(offsets.get("a->b")).not.toBe(offsets.get("b->a"));
    expect(ab.d).not.toBe(ba.d);
    expect(ab.labelPoint.y).not.toBe(ba.labelPoint.y);
    // Arrowheads still land on the facing node edges.
    expect(ab.end.x).toBe(b.x - half);
    expect(ba.end.x).toBe(a.x + half);
  });

  it("gives a single edge no offset and a label point on the curve", () => {
    const edge = flowEdgePath(flowNodeCenter(0, 0), flowNodeCenter(2, 1));
    expect(edge.labelPoint.x).toBeGreaterThan(edge.start.x);
    expect(edge.labelPoint.x).toBeLessThan(edge.end.x);
    expect(flowEdgeLaneOffsets([{ fromId: "a", toId: "b" }], 14).get("a->b")).toBe(0);
  });
});

describe("wrapFlowLabel (M4)", () => {
  it("wraps long activity names over two lines instead of truncating early", () => {
    const lines = wrapFlowLabel("Review and approve supplier invoices weekly");
    expect(lines.length).toBeLessThanOrEqual(FLOW_LAYOUT.activityLabelLines);
    expect(lines[0]).toContain("Review");
    expect(lines.join(" ").length).toBeGreaterThan(FLOW_LAYOUT.activityLabelMax);
  });

  it("ellipsizes only when the name cannot fit, and keeps short names intact", () => {
    expect(wrapFlowLabel("Ship orders")).toEqual(["Ship orders"]);
    const lines = wrapFlowLabel(
      "An extremely long activity name that goes on and on and on and on forever",
    );
    expect(lines).toHaveLength(2);
    expect(lines[1].endsWith("…")).toBe(true);
    expect(wrapFlowLabel("   ")).toEqual([""]);
  });
});

describe("layoutFlowNodes (M4)", () => {
  it("centers short columns and orders nodes toward their neighbours", () => {
    const layout = layoutFlowNodes(
      2,
      [
        { id: "a1", laneIndex: 0 },
        { id: "a2", laneIndex: 0 },
        { id: "a3", laneIndex: 0 },
        { id: "b1", laneIndex: 1 },
        { id: "b2", laneIndex: 1 },
      ],
      [
        { fromId: "a3", toId: "b1" },
        { fromId: "a1", toId: "b2" },
      ],
    );
    // b1 (fed by bottom a3) should order below b2 (fed by top a1).
    expect(layout.columns[1]).toEqual(["b2", "b1"]);
    // Shorter column is vertically centered against the taller one.
    const bTop = layout.nodes.get("b2")!.center.y;
    const aTop = layout.nodes.get("a1")!.center.y;
    expect(bTop).toBeGreaterThan(aTop);
    expect(layout.width).toBeGreaterThan(0);
    expect(layout.height).toBeGreaterThan(0);
  });

  it("keeps unconnected nodes in their lane and original relative order", () => {
    const layout = layoutFlowNodes(
      1,
      [
        { id: "x", laneIndex: 0 },
        { id: "y", laneIndex: 0 },
      ],
      [],
    );
    expect(layout.columns[0]).toEqual(["x", "y"]);
  });
});
