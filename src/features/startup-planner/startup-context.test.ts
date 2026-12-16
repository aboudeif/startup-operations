import { describe, expect, it } from "vitest";
import { INDUSTRIES } from "../../config/app-config";
import { DEFAULT_STATE } from "./constants";
import { createActivity } from "./domain";
import { createRole } from "./documentation";
import {
  INDUSTRY_TEMPLATES,
  applyIndustryTemplate,
  fullTemplateSelection,
  templateForIndustry,
} from "./industry-templates";
import { repairWorkspace, validateWorkspace } from "./integrity";
import { sanitizeLogoDataUrl, sanitizeState } from "./storage";
import type { AppState } from "./types";
import {
  activitiesForOutcome,
  activitiesForPillar,
  activitiesForProduct,
  deleteCustomerOutcome,
  deleteCustomerSegment,
  deleteProduct,
  valueModelCoverage,
} from "./value-model";

const base = (): AppState => structuredClone(DEFAULT_STATE);

function withValueModel(): AppState {
  const state = base();
  state.customerSegments = [{ id: "seg1", name: "Solo founders", description: "" }];
  state.products = [
    {
      id: "p1",
      name: "Planner Pro",
      kind: "product",
      description: "",
      valueProposition: "Operations clarity without a COO",
      segmentIds: ["seg1"],
    },
  ];
  state.customerOutcomes = [
    {
      id: "o1",
      productId: "p1",
      title: "Handoff-ready operations",
      description: "",
      segmentId: "seg1",
    },
    { id: "o2", productId: "p1", title: "Fewer bottlenecks", description: "", segmentId: null },
  ];
  state.productPillars = [{ id: "pp1", outcomeId: "o1", name: "Documentation", description: "" }];
  state.kpis = [
    { id: "k1", name: "Activation", definition: "", target: "", unit: "%", productId: "p1" },
  ];
  state.activities = [
    createActivity({
      id: "a1",
      name: "Document process",
      typeId: state.types[0].id,
      customerOutcomeIds: ["o1"],
      productPillarIds: ["pp1"],
    }),
    createActivity({ id: "a2", name: "Internal cleanup", typeId: state.types[0].id }),
  ];
  return state;
}

describe("startup profile + value model sanitize/migration (M11, schema v6)", () => {
  it("pre-v6 workspace migrates with empty context and untouched work", () => {
    const legacy = {
      types: [{ id: "t1", name: "Ops", color: "#000000" }],
      roles: [],
      pillars: ["Reliability"],
      activities: [{ id: "a1", name: "Run ops", typeId: "t1" }],
    };
    const state = sanitizeState(legacy);
    expect(state.profile.name).toBe("");
    expect(state.profile.objectives).toEqual([]);
    expect(state.products).toEqual([]);
    expect(state.activities[0].customerOutcomeIds).toEqual([]);
    expect(state.activities[0].productPillarIds).toEqual([]);
    expect(state.pillars).toEqual(["Reliability"]);
  });

  it("sanitizes profile enums, dates, and objectives", () => {
    const state = sanitizeState({
      ...base(),
      profile: {
        name: "  Acme  ",
        industry: "saas",
        stage: "not-a-stage",
        foundingDate: "2026-02-30",
        objectives: [{ title: " Grow " }, "junk"],
      },
    });
    expect(state.profile.name).toBe("Acme");
    expect(state.profile.industry).toBe("saas");
    expect(state.profile.stage).toBe("");
    expect(state.profile.foundingDate).toBe("");
    expect(state.profile.objectives).toHaveLength(1);
    expect(state.profile.objectives[0].title).toBe("Grow");
  });

  it("accepts only capped image data URLs as logos", () => {
    const png = `data:image/png;base64,${"A".repeat(100)}`;
    expect(sanitizeLogoDataUrl(png)).toBe(png);
    expect(sanitizeLogoDataUrl("https://example.com/logo.png")).toBeNull();
    expect(sanitizeLogoDataUrl("data:text/html;base64,PHNjcmlwdD4=")).toBeNull();
    expect(sanitizeLogoDataUrl(`data:image/png;base64,${"A".repeat(600_000)}`)).toBeNull();
    expect(sanitizeLogoDataUrl(null)).toBeNull();
  });
});

describe("industry templates (M11)", () => {
  it("covers every industry with processes, roles, activities, and KPIs", () => {
    expect(INDUSTRY_TEMPLATES.map((template) => template.id).sort()).toEqual(
      [...INDUSTRIES].sort(),
    );
    for (const template of INDUSTRY_TEMPLATES) {
      expect(template.processes.length).toBeGreaterThan(0);
      expect(template.roles.length).toBeGreaterThan(0);
      expect(template.activities.length).toBeGreaterThan(0);
      expect(template.kpis.length).toBeGreaterThan(0);
      for (const activity of template.activities) {
        expect(template.processes).toContain(activity.process);
      }
    }
  });

  it("applying adds selected suggestions and sets the profile industry", () => {
    const template = templateForIndustry("saas");
    const result = applyIndustryTemplate(base(), template, fullTemplateSelection(template));
    expect(result.added.roles).toBe(template.roles.length);
    expect(result.added.activities).toBe(template.activities.length);
    expect(result.added.kpis).toBe(template.kpis.length);
    expect(result.state.profile.industry).toBe("saas");
    expect(result.state.profile.businessModel).toBe(template.businessModel);
    // Every added activity lives in a real lane.
    const laneIds = new Set(result.state.types.map((type) => type.id));
    for (const activity of result.state.activities) expect(laneIds.has(activity.typeId)).toBe(true);
  });

  it("is additive and idempotent: re-applying changes nothing", () => {
    const template = templateForIndustry("ecommerce");
    const first = applyIndustryTemplate(base(), template, fullTemplateSelection(template));
    const second = applyIndustryTemplate(first.state, template, fullTemplateSelection(template));
    expect(second.added).toEqual({ processes: 0, roles: 0, activities: 0, kpis: 0 });
    expect(second.skipped).toBeGreaterThan(0);
    expect(second.state.activities).toHaveLength(first.state.activities.length);
    expect(second.state.roles).toHaveLength(first.state.roles.length);
  });

  it("respects the selection and never overwrites existing work", () => {
    const state = base();
    state.profile.businessModel = "My own model";
    state.roles = [createRole("rX", "product manager", "Mine")];
    const template = templateForIndustry("saas");
    const result = applyIndustryTemplate(state, template, {
      processes: [],
      roles: ["Product Manager"],
      activities: ["Onboard new customer"],
      kpis: [],
      setProfile: true,
    });
    // Existing role kept as-is; unselected items not created.
    expect(result.state.roles).toEqual(state.roles);
    expect(result.added.activities).toBe(1);
    expect(result.added.kpis).toBe(0);
    // The activity's lane was created even though processes were unselected.
    expect(result.state.types.some((type) => type.name === "Onboarding & Success")).toBe(true);
    // User-written business model wins over the suggestion.
    expect(result.state.profile.businessModel).toBe("My own model");
  });
});

describe("product & value model (M11)", () => {
  it("derives the chain Product -> Outcome -> Pillar -> Activities", () => {
    const state = withValueModel();
    expect(activitiesForOutcome(state, "o1").map((a) => a.id)).toEqual(["a1"]);
    expect(activitiesForPillar(state, "pp1").map((a) => a.id)).toEqual(["a1"]);
    expect(activitiesForProduct(state, "p1").map((a) => a.id)).toEqual(["a1"]);
    const coverage = valueModelCoverage(state);
    expect(coverage.linkedActivities).toBe(1);
    expect(coverage.totalActivities).toBe(2);
    expect(coverage.outcomesWithoutActivities.map((o) => o.id)).toEqual(["o2"]);
  });

  it("deleting a product cascades outcomes/pillars and unlinks activities", () => {
    const next = deleteProduct(withValueModel(), "p1");
    expect(next.products).toEqual([]);
    expect(next.customerOutcomes).toEqual([]);
    expect(next.productPillars).toEqual([]);
    expect(next.activities).toHaveLength(2);
    expect(next.activities[0].customerOutcomeIds).toEqual([]);
    expect(next.activities[0].productPillarIds).toEqual([]);
    // KPI survives as startup-wide.
    expect(next.kpis[0].productId).toBeNull();
  });

  it("deleting an outcome or segment unlinks without deleting activities", () => {
    const withoutOutcome = deleteCustomerOutcome(withValueModel(), "o1");
    expect(withoutOutcome.productPillars).toEqual([]);
    expect(withoutOutcome.activities[0].customerOutcomeIds).toEqual([]);
    const withoutSegment = deleteCustomerSegment(withValueModel(), "seg1");
    expect(withoutSegment.products[0].segmentIds).toEqual([]);
    expect(withoutSegment.customerOutcomes[0].segmentId).toBeNull();
  });

  it("integrity repair drops orphan outcomes/pillars and dangling links", () => {
    const state = withValueModel();
    state.customerOutcomes.push({
      id: "orphan",
      productId: "ghost",
      title: "Orphan",
      description: "",
      segmentId: "ghost-segment",
    });
    state.productPillars.push({ id: "ppX", outcomeId: "ghost", name: "X", description: "" });
    state.activities[0].customerOutcomeIds.push("ghost-outcome");
    state.kpis.push({
      id: "k2",
      name: "Ghost KPI",
      definition: "",
      target: "",
      unit: "",
      productId: "ghost",
    });

    const issues = validateWorkspace(state);
    expect(issues.map((issue) => issue.code)).toContain("outcome-missing-product");
    expect(issues.map((issue) => issue.code)).toContain("pillar-missing-outcome");
    expect(issues.map((issue) => issue.code)).toContain("activity-missing-outcome");

    const repaired = repairWorkspace(state).planner;
    expect(repaired.customerOutcomes.map((o) => o.id)).toEqual(["o1", "o2"]);
    expect(repaired.productPillars.map((p) => p.id)).toEqual(["pp1"]);
    expect(repaired.activities[0].customerOutcomeIds).toEqual(["o1"]);
    expect(repaired.kpis.find((k) => k.id === "k2")?.productId).toBeNull();
    expect(validateWorkspace(repaired)).toEqual([]);
  });
});
