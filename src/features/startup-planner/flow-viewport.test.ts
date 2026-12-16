import { describe, expect, it } from "vitest";
import { FLOW_MAP } from "../../config/app-config";
import {
  clampFlowScale,
  clampFlowViewport,
  fitFlowViewport,
  panFlowViewport,
  resetFlowViewport,
  shouldClearFlowSelection,
  shouldZoomOnWheel,
  wheelZoomFactor,
  zoomFlowViewport,
} from "./flow-viewport";

// A five-lane graph at natural size, roughly the default workspace.
const graph = { width: 1268, height: 264 };
const desktop = { width: 1200, height: FLOW_MAP.viewportHeightPx };
// Map container width on a phone after page/card padding.
const phone = { width: 320, height: 480 };

describe("wheel policy (M10-A)", () => {
  it("plain wheel scrolls the page; only Ctrl/Cmd + wheel zooms", () => {
    expect(shouldZoomOnWheel({ ctrlKey: false, metaKey: false })).toBe(false);
    expect(shouldZoomOnWheel({ ctrlKey: true, metaKey: false })).toBe(true);
    expect(shouldZoomOnWheel({ ctrlKey: false, metaKey: true })).toBe(true);
  });

  it("wheel factor zooms in on scroll up, out on scroll down, clamped per event", () => {
    expect(wheelZoomFactor(0)).toBe(1);
    expect(wheelZoomFactor(-100)).toBeGreaterThan(1);
    expect(wheelZoomFactor(100)).toBeLessThan(1);
    expect(wheelZoomFactor(-100000)).toBe(FLOW_MAP.zoomStepFactor);
    expect(wheelZoomFactor(100000)).toBe(1 / FLOW_MAP.zoomStepFactor);
  });
});

describe("fitFlowViewport (M10-A)", () => {
  it("shows the whole graph inside the container, centered", () => {
    for (const container of [desktop, phone]) {
      const view = fitFlowViewport(container, graph);
      expect(view.x).toBeGreaterThanOrEqual(0);
      expect(view.y).toBeGreaterThanOrEqual(0);
      expect(view.x + graph.width * view.scale).toBeLessThanOrEqual(container.width);
      expect(view.y + graph.height * view.scale).toBeLessThanOrEqual(container.height);
      // Centered: equal margins on both sides.
      expect(view.x).toBeCloseTo(container.width - (view.x + graph.width * view.scale));
      expect(view.y).toBeCloseTo(container.height - (view.y + graph.height * view.scale));
    }
  });

  it("fits below the manual zoom floor on a narrow screen instead of cropping", () => {
    const view = fitFlowViewport(phone, graph);
    expect(view.scale).toBeLessThan(FLOW_MAP.minScale);
    expect(view.x + graph.width * view.scale).toBeLessThanOrEqual(phone.width);
  });

  it("never zooms past maxScale for a tiny graph", () => {
    const view = fitFlowViewport(desktop, { width: 100, height: 80 });
    expect(view.scale).toBe(FLOW_MAP.maxScale);
  });
});

describe("resetFlowViewport (M10-A)", () => {
  it("is the default view: 100%, anchored at the graph start", () => {
    const view = resetFlowViewport(desktop, graph);
    expect(view.scale).toBe(FLOW_MAP.defaultScale);
    // Graph is wider than the container: start-anchored with padding.
    expect(view.x).toBe(FLOW_MAP.fitPaddingPx);
    // Graph fits vertically: centered on that axis.
    expect(view.y).toBe((desktop.height - graph.height) / 2);
  });

  it("centers a graph that already fits at natural size", () => {
    const small = { width: 400, height: 200 };
    const view = resetFlowViewport(desktop, small);
    expect(view).toEqual({
      scale: FLOW_MAP.defaultScale,
      x: (desktop.width - small.width) / 2,
      y: (desktop.height - small.height) / 2,
    });
  });

  it("differs from fit for a graph larger than the container", () => {
    expect(resetFlowViewport(desktop, graph)).not.toEqual(fitFlowViewport(desktop, graph));
    expect(resetFlowViewport(phone, graph).scale).toBeGreaterThan(
      fitFlowViewport(phone, graph).scale,
    );
  });
});

describe("zoomFlowViewport (M10-A)", () => {
  it("keeps the graph point under the cursor fixed", () => {
    const current = { scale: 1, x: 16, y: 40 };
    const point = { x: 300, y: 200 };
    const zoomed = zoomFlowViewport(current, FLOW_MAP.zoomStepFactor, point);
    expect((point.x - zoomed.x) / zoomed.scale).toBeCloseTo((point.x - current.x) / current.scale);
    expect((point.y - zoomed.y) / zoomed.scale).toBeCloseTo((point.y - current.y) / current.scale);
  });

  it("clamps to [minScale, maxScale] for manual zoom", () => {
    expect(clampFlowScale(100)).toBe(FLOW_MAP.maxScale);
    expect(clampFlowScale(0.001)).toBe(FLOW_MAP.minScale);
    const zoomedOut = zoomFlowViewport({ scale: FLOW_MAP.minScale, x: 0, y: 0 }, 0.5, {
      x: 0,
      y: 0,
    });
    expect(zoomedOut.scale).toBe(FLOW_MAP.minScale);
  });

  it("never snaps back up from a below-minimum fit", () => {
    const fit = fitFlowViewport(phone, graph);
    expect(fit.scale).toBeLessThan(FLOW_MAP.minScale);
    const zoomedIn = zoomFlowViewport(fit, FLOW_MAP.zoomStepFactor, { x: 180, y: 240 });
    expect(zoomedIn.scale).toBeCloseTo(fit.scale * FLOW_MAP.zoomStepFactor);
    const zoomedOut = zoomFlowViewport(fit, 1 / FLOW_MAP.zoomStepFactor, { x: 180, y: 240 });
    expect(zoomedOut.scale).toBe(fit.scale);
  });
});

describe("pan clamping (M10-A)", () => {
  it("keeps part of the graph visible however far the user pans", () => {
    const start = resetFlowViewport(desktop, graph);
    const farRight = panFlowViewport(start, { x: 100000, y: 0 }, desktop, graph);
    expect(farRight.x).toBe(desktop.width - FLOW_MAP.minVisiblePx);
    const farLeft = panFlowViewport(start, { x: -100000, y: -100000 }, desktop, graph);
    expect(farLeft.x).toBe(FLOW_MAP.minVisiblePx - graph.width * start.scale);
    expect(farLeft.y).toBe(FLOW_MAP.minVisiblePx - graph.height * start.scale);
    // The graph still overlaps the container on both axes.
    expect(farLeft.x + graph.width * farLeft.scale).toBe(FLOW_MAP.minVisiblePx);
  });

  it("leaves an in-bounds viewport untouched and ignores unknown containers", () => {
    const view = fitFlowViewport(desktop, graph);
    expect(clampFlowViewport(view, desktop, graph)).toEqual(view);
    expect(clampFlowViewport(view, { width: 0, height: 0 }, graph)).toEqual(view);
  });
});

describe("shouldClearFlowSelection (M10-A)", () => {
  it("clears only on a genuine empty-space click", () => {
    expect(
      shouldClearFlowSelection({ dragMoved: false, insideNode: false, insideDetails: false }),
    ).toBe(true);
    expect(
      shouldClearFlowSelection({ dragMoved: false, insideNode: true, insideDetails: false }),
    ).toBe(false);
    expect(
      shouldClearFlowSelection({ dragMoved: false, insideNode: false, insideDetails: true }),
    ).toBe(false);
    expect(
      shouldClearFlowSelection({ dragMoved: true, insideNode: false, insideDetails: false }),
    ).toBe(false);
  });
});
