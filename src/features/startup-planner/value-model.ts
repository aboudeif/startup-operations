import type {
  Activity,
  AppState,
  CustomerOutcome,
  CustomerSegment,
  Product,
  ProductPillar,
} from "./types";

/**
 * Product & Value Model (M11, docs/DOMAIN_MODEL.md). React-free domain
 * logic for the chain:
 *
 *   Product/Service -> Value Proposition -> Customer Outcome
 *     -> Product Pillar -> Activities
 *
 * Relations are stored once, on the child (outcome.productId,
 * pillar.outcomeId, activity.customerOutcomeIds / productPillarIds);
 * every reverse view below is derived, never duplicated (single source
 * of truth, MASTER_ROADMAP §2.3).
 */

export function outcomesForProduct(state: AppState, productId: string): CustomerOutcome[] {
  return state.customerOutcomes.filter((outcome) => outcome.productId === productId);
}

export function pillarsForOutcome(state: AppState, outcomeId: string): ProductPillar[] {
  return state.productPillars.filter((pillar) => pillar.outcomeId === outcomeId);
}

export function productForOutcome(state: AppState, outcome: CustomerOutcome): Product | undefined {
  return state.products.find((product) => product.id === outcome.productId);
}

export function outcomeForPillar(
  state: AppState,
  pillar: ProductPillar,
): CustomerOutcome | undefined {
  return state.customerOutcomes.find((outcome) => outcome.id === pillar.outcomeId);
}

/** Activities linked directly to a customer outcome. */
export function activitiesForOutcome(state: AppState, outcomeId: string): Activity[] {
  return state.activities.filter((activity) => activity.customerOutcomeIds.includes(outcomeId));
}

/** Activities linked to a product pillar. */
export function activitiesForPillar(state: AppState, pillarId: string): Activity[] {
  return state.activities.filter((activity) => activity.productPillarIds.includes(pillarId));
}

/**
 * Every activity serving a product, through either its outcomes or
 * their pillars (deduplicated, planner order preserved).
 */
export function activitiesForProduct(state: AppState, productId: string): Activity[] {
  const outcomeIds = new Set(outcomesForProduct(state, productId).map((outcome) => outcome.id));
  const pillarIds = new Set(
    state.productPillars
      .filter((pillar) => outcomeIds.has(pillar.outcomeId))
      .map((pillar) => pillar.id),
  );
  return state.activities.filter(
    (activity) =>
      activity.customerOutcomeIds.some((id) => outcomeIds.has(id)) ||
      activity.productPillarIds.some((id) => pillarIds.has(id)),
  );
}

export function segmentsForProduct(state: AppState, product: Product): CustomerSegment[] {
  const byId = new Map(state.customerSegments.map((segment) => [segment.id, segment]));
  return product.segmentIds.flatMap((id) => {
    const segment = byId.get(id);
    return segment ? [segment] : [];
  });
}

export interface ValueModelCoverage {
  products: number;
  outcomes: number;
  pillars: number;
  /** Activities linked to at least one outcome or pillar. */
  linkedActivities: number;
  totalActivities: number;
  /** Outcomes no activity serves yet — a planning gap, not an error. */
  outcomesWithoutActivities: CustomerOutcome[];
  /** Products with no outcome defined yet. */
  productsWithoutOutcomes: Product[];
}

/** Coverage summary for the Products tab; counts only, no invented scores. */
export function valueModelCoverage(state: AppState): ValueModelCoverage {
  const servedOutcomeIds = new Set<string>();
  for (const activity of state.activities) {
    for (const id of activity.customerOutcomeIds) servedOutcomeIds.add(id);
    for (const pillarId of activity.productPillarIds) {
      const pillar = state.productPillars.find((item) => item.id === pillarId);
      if (pillar) servedOutcomeIds.add(pillar.outcomeId);
    }
  }
  return {
    products: state.products.length,
    outcomes: state.customerOutcomes.length,
    pillars: state.productPillars.length,
    linkedActivities: state.activities.filter(
      (activity) => activity.customerOutcomeIds.length > 0 || activity.productPillarIds.length > 0,
    ).length,
    totalActivities: state.activities.length,
    outcomesWithoutActivities: state.customerOutcomes.filter(
      (outcome) => !servedOutcomeIds.has(outcome.id),
    ),
    productsWithoutOutcomes: state.products.filter(
      (product) => outcomesForProduct(state, product.id).length === 0,
    ),
  };
}

// --- Deletions (cascade rules; callers confirm with the user first) ---

/**
 * Delete a product: its outcomes and their pillars go with it,
 * activities keep existing but lose the links, KPIs become
 * startup-wide instead of being deleted.
 */
export function deleteProduct(state: AppState, productId: string): AppState {
  const outcomeIds = new Set(outcomesForProduct(state, productId).map((outcome) => outcome.id));
  const pillarIds = new Set(
    state.productPillars
      .filter((pillar) => outcomeIds.has(pillar.outcomeId))
      .map((pillar) => pillar.id),
  );
  return {
    ...state,
    products: state.products.filter((product) => product.id !== productId),
    customerOutcomes: state.customerOutcomes.filter((outcome) => !outcomeIds.has(outcome.id)),
    productPillars: state.productPillars.filter((pillar) => !pillarIds.has(pillar.id)),
    kpis: state.kpis.map((kpi) =>
      kpi.productId === productId ? { ...kpi, productId: null } : kpi,
    ),
    activities: state.activities.map((activity) => ({
      ...activity,
      customerOutcomeIds: activity.customerOutcomeIds.filter((id) => !outcomeIds.has(id)),
      productPillarIds: activity.productPillarIds.filter((id) => !pillarIds.has(id)),
      productIds: activity.productIds.filter((id) => id !== productId),
    })),
    // M14: tasks keep existing, only the product link clears.
    tasks: state.tasks.map((task) =>
      task.productId === productId ? { ...task, productId: null } : task,
    ),
    // M15: contacts keep existing, only the product link clears.
    contacts: state.contacts.map((contact) => ({
      ...contact,
      productIds: contact.productIds.filter((id) => id !== productId),
    })),
    // M18: roadmap initiatives keep existing, product/pillar links clear.
    roadmapInitiatives: state.roadmapInitiatives.map((initiative) => ({
      ...initiative,
      productIds: initiative.productIds.filter((id) => id !== productId),
      productPillarIds: initiative.productPillarIds.filter((id) => !pillarIds.has(id)),
    })),
    calendarEvents: state.calendarEvents.map((event) => ({
      ...event,
      productIds: event.productIds.filter((id) => id !== productId),
    })),
  };
}

/** Delete a customer outcome: its pillars go with it, activities unlink. */
export function deleteCustomerOutcome(state: AppState, outcomeId: string): AppState {
  const pillarIds = new Set(pillarsForOutcome(state, outcomeId).map((pillar) => pillar.id));
  return {
    ...state,
    customerOutcomes: state.customerOutcomes.filter((outcome) => outcome.id !== outcomeId),
    productPillars: state.productPillars.filter((pillar) => !pillarIds.has(pillar.id)),
    activities: state.activities.map((activity) => ({
      ...activity,
      customerOutcomeIds: activity.customerOutcomeIds.filter((id) => id !== outcomeId),
      productPillarIds: activity.productPillarIds.filter((id) => !pillarIds.has(id)),
    })),
    roadmapInitiatives: state.roadmapInitiatives.map((initiative) => ({
      ...initiative,
      productPillarIds: initiative.productPillarIds.filter((id) => !pillarIds.has(id)),
    })),
  };
}

/** Delete a product pillar; activities unlink from it. */
export function deleteProductPillar(state: AppState, pillarId: string): AppState {
  return {
    ...state,
    productPillars: state.productPillars.filter((pillar) => pillar.id !== pillarId),
    activities: state.activities.map((activity) => ({
      ...activity,
      productPillarIds: activity.productPillarIds.filter((id) => id !== pillarId),
    })),
    roadmapInitiatives: state.roadmapInitiatives.map((initiative) => ({
      ...initiative,
      productPillarIds: initiative.productPillarIds.filter((id) => id !== pillarId),
    })),
  };
}

/** Delete a customer segment; product/outcome references to it clear. */
export function deleteCustomerSegment(state: AppState, segmentId: string): AppState {
  return {
    ...state,
    customerSegments: state.customerSegments.filter((segment) => segment.id !== segmentId),
    products: state.products.map((product) => ({
      ...product,
      segmentIds: product.segmentIds.filter((id) => id !== segmentId),
    })),
    customerOutcomes: state.customerOutcomes.map((outcome) =>
      outcome.segmentId === segmentId ? { ...outcome, segmentId: null } : outcome,
    ),
  };
}
