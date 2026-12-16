import { DEFAULT_LANE_COLOR, type IndustryId } from "../../config/app-config";
import { PALETTE } from "./constants";
import { createActivity } from "./domain";
import { createRole } from "./documentation";
import { uid } from "./helpers";
import type { AppState } from "./types";

/**
 * Industry Templates (M11). Data, separate from code (Technical
 * Requirements §6): each template SUGGESTS processes (operating
 * lanes), roles, activities, and KPIs for one industry. Applying a
 * template only ever ADDS the items the user selected that are not
 * already present (matched by name, case-insensitive) — it never
 * renames, overwrites, or deletes existing work, and every added item
 * stays fully editable afterwards. Templates are a starting point,
 * never a forced structure.
 */

export interface TemplateActivity {
  name: string;
  /** Name of the template process (lane) this activity belongs to. */
  process: string;
  description: string;
  expectedOutcome: string;
}

export interface IndustryTemplate {
  id: IndustryId;
  /** Suggested business model text for the profile (user-editable). */
  businessModel: string;
  /** Suggested processes, created as operating lanes. */
  processes: string[];
  roles: { name: string; summary: string }[];
  activities: TemplateActivity[];
  kpis: { name: string; definition: string; target: string; unit: string }[];
}

export const INDUSTRY_TEMPLATES: IndustryTemplate[] = [
  {
    id: "saas",
    businessModel: "Subscription (recurring)",
    processes: [
      "Product Development",
      "Customer Acquisition",
      "Onboarding & Success",
      "Support & Reliability",
    ],
    roles: [
      { name: "Product Manager", summary: "Owns roadmap, discovery, and release priorities." },
      { name: "Engineering Lead", summary: "Owns architecture, delivery, and technical quality." },
      { name: "Customer Success Lead", summary: "Owns onboarding, adoption, and renewals." },
      { name: "Growth Marketer", summary: "Owns acquisition channels and conversion learning." },
    ],
    activities: [
      {
        name: "Ship product release",
        process: "Product Development",
        description: "Plan, build, test, and release a product increment.",
        expectedOutcome: "Release live for customers with notes published.",
      },
      {
        name: "Run acquisition campaign",
        process: "Customer Acquisition",
        description: "Design and run a channel experiment to win signups.",
        expectedOutcome: "Qualified signups at an acceptable acquisition cost.",
      },
      {
        name: "Onboard new customer",
        process: "Onboarding & Success",
        description: "Guide a new account to its first value moment.",
        expectedOutcome: "Customer activated and using the core workflow.",
      },
      {
        name: "Resolve support ticket",
        process: "Support & Reliability",
        description: "Triage, answer, and close customer support requests.",
        expectedOutcome: "Customer unblocked within the response target.",
      },
      {
        name: "Review churn risks",
        process: "Onboarding & Success",
        description: "Inspect usage signals and contact at-risk accounts.",
        expectedOutcome: "At-risk accounts have a save plan.",
      },
      {
        name: "Monitor uptime & incidents",
        process: "Support & Reliability",
        description: "Watch service health and run incident response.",
        expectedOutcome: "Incidents detected and resolved within target.",
      },
    ],
    kpis: [
      {
        name: "Monthly recurring revenue",
        definition: "Sum of active subscription fees normalized to one month.",
        target: "",
        unit: "currency/month",
      },
      {
        name: "Churn rate",
        definition: "Customers cancelled in the period divided by customers at period start.",
        target: "",
        unit: "%/month",
      },
      {
        name: "Activation rate",
        definition: "New accounts reaching the first value moment within 7 days.",
        target: "",
        unit: "%",
      },
      {
        name: "Net revenue retention",
        definition: "Revenue from a customer cohort after expansion and churn vs. start.",
        target: "",
        unit: "%",
      },
    ],
  },
  {
    id: "ecommerce",
    businessModel: "Product sales (margin on goods)",
    processes: [
      "Sourcing & Inventory",
      "Storefront & Marketing",
      "Order Fulfilment",
      "Customer Service",
    ],
    roles: [
      { name: "Store Manager", summary: "Owns catalogue, pricing, and store performance." },
      { name: "Supply Lead", summary: "Owns suppliers, purchasing, and stock levels." },
      { name: "Fulfilment Lead", summary: "Owns picking, packing, and shipping." },
      { name: "Customer Service Rep", summary: "Owns customer questions, returns, and refunds." },
    ],
    activities: [
      {
        name: "Replenish inventory",
        process: "Sourcing & Inventory",
        description: "Check stock against reorder points and purchase.",
        expectedOutcome: "Best sellers in stock without overstocking.",
      },
      {
        name: "Publish product listing",
        process: "Storefront & Marketing",
        description: "Create listing with photos, copy, and pricing.",
        expectedOutcome: "Listing live and converting visitors.",
      },
      {
        name: "Fulfil customer order",
        process: "Order Fulfilment",
        description: "Pick, pack, label, and hand the order to the carrier.",
        expectedOutcome: "Order shipped correctly and on time.",
      },
      {
        name: "Process return / refund",
        process: "Customer Service",
        description: "Inspect returned item and refund or replace.",
        expectedOutcome: "Customer made whole; stock record corrected.",
      },
      {
        name: "Run promotion",
        process: "Storefront & Marketing",
        description: "Plan and launch a discount or bundle campaign.",
        expectedOutcome: "Incremental orders at protected margin.",
      },
    ],
    kpis: [
      {
        name: "Conversion rate",
        definition: "Orders divided by store sessions.",
        target: "",
        unit: "%",
      },
      {
        name: "Average order value",
        definition: "Revenue divided by number of orders.",
        target: "",
        unit: "currency",
      },
      {
        name: "Return rate",
        definition: "Returned orders divided by delivered orders.",
        target: "",
        unit: "%",
      },
      {
        name: "Stock-out rate",
        definition: "Share of active listings with zero available stock.",
        target: "",
        unit: "%",
      },
    ],
  },
  {
    id: "marketplace",
    businessModel: "Commission on transactions",
    processes: [
      "Supply Acquisition",
      "Demand Acquisition",
      "Matching & Transactions",
      "Trust & Safety",
    ],
    roles: [
      { name: "Supply Lead", summary: "Owns seller/provider recruitment and quality." },
      { name: "Demand Lead", summary: "Owns buyer acquisition and retention." },
      { name: "Marketplace Ops Lead", summary: "Owns matching quality, pricing, and liquidity." },
      {
        name: "Trust & Safety Lead",
        summary: "Owns verification, disputes, and fraud prevention.",
      },
    ],
    activities: [
      {
        name: "Onboard seller / provider",
        process: "Supply Acquisition",
        description: "Verify identity, catalogue, and quality bar.",
        expectedOutcome: "Seller live with complete, quality listings.",
      },
      {
        name: "Acquire buyers",
        process: "Demand Acquisition",
        description: "Run channels that bring transacting buyers.",
        expectedOutcome: "Buyers completing a first transaction.",
      },
      {
        name: "Resolve dispute",
        process: "Trust & Safety",
        description: "Mediate buyer/seller disputes to a fair outcome.",
        expectedOutcome: "Dispute closed; both sides informed.",
      },
      {
        name: "Review liquidity by category",
        process: "Matching & Transactions",
        description: "Check supply/demand balance per category and city.",
        expectedOutcome: "No category starved of supply or demand.",
      },
      {
        name: "Process payout",
        process: "Matching & Transactions",
        description: "Release seller earnings after delivery confirmation.",
        expectedOutcome: "Sellers paid accurately and on schedule.",
      },
    ],
    kpis: [
      {
        name: "Gross merchandise value",
        definition: "Total value of completed transactions in the period.",
        target: "",
        unit: "currency",
      },
      {
        name: "Take rate",
        definition: "Marketplace revenue divided by gross merchandise value.",
        target: "",
        unit: "%",
      },
      {
        name: "Repeat transaction rate",
        definition: "Buyers with a second transaction within 90 days.",
        target: "",
        unit: "%",
      },
      {
        name: "Dispute rate",
        definition: "Disputes opened divided by completed transactions.",
        target: "",
        unit: "%",
      },
    ],
  },
  {
    id: "software-agency",
    businessModel: "Project fees / retainers",
    processes: ["Sales & Proposals", "Project Delivery", "Quality & Support", "Finance & Admin"],
    roles: [
      { name: "Account Manager", summary: "Owns client relationship, scope, and expectations." },
      { name: "Tech Lead", summary: "Owns technical direction and delivery quality." },
      { name: "Project Manager", summary: "Owns schedule, budget, and client reporting." },
      { name: "QA Engineer", summary: "Owns testing strategy and release readiness." },
    ],
    activities: [
      {
        name: "Prepare client proposal",
        process: "Sales & Proposals",
        description: "Scope, estimate, and price a client project.",
        expectedOutcome: "Signed proposal with clear scope and price.",
      },
      {
        name: "Deliver project milestone",
        process: "Project Delivery",
        description: "Build and demo a contracted milestone.",
        expectedOutcome: "Milestone accepted by the client.",
      },
      {
        name: "Run QA & release",
        process: "Quality & Support",
        description: "Test, fix, and deploy to the client environment.",
        expectedOutcome: "Release live without critical defects.",
      },
      {
        name: "Invoice client",
        process: "Finance & Admin",
        description: "Issue invoice for accepted work and follow up payment.",
        expectedOutcome: "Invoice paid within terms.",
      },
      {
        name: "Support retainer client",
        process: "Quality & Support",
        description: "Handle change requests under the support retainer.",
        expectedOutcome: "Requests resolved within the agreed SLA.",
      },
    ],
    kpis: [
      {
        name: "Billable utilization",
        definition: "Billable hours divided by available working hours.",
        target: "",
        unit: "%",
      },
      {
        name: "On-time delivery",
        definition: "Milestones delivered by the agreed date.",
        target: "",
        unit: "%",
      },
      {
        name: "Gross margin per project",
        definition: "Project revenue minus direct delivery cost, over revenue.",
        target: "",
        unit: "%",
      },
      {
        name: "Days sales outstanding",
        definition: "Average days from invoice issue to payment.",
        target: "",
        unit: "days",
      },
    ],
  },
  {
    id: "manufacturing",
    businessModel: "Product sales (manufactured goods)",
    processes: ["Procurement", "Production", "Quality Control", "Distribution"],
    roles: [
      { name: "Production Manager", summary: "Owns production schedule, capacity, and output." },
      { name: "Procurement Lead", summary: "Owns raw-material suppliers and purchasing." },
      { name: "Quality Lead", summary: "Owns inspection standards and defect reduction." },
      { name: "Warehouse Lead", summary: "Owns finished-goods storage and dispatch." },
    ],
    activities: [
      {
        name: "Purchase raw materials",
        process: "Procurement",
        description: "Order materials against the production plan.",
        expectedOutcome: "Materials received on time at target cost.",
      },
      {
        name: "Run production batch",
        process: "Production",
        description: "Manufacture a planned batch to specification.",
        expectedOutcome: "Batch completed at planned yield.",
      },
      {
        name: "Inspect finished goods",
        process: "Quality Control",
        description: "Sample-inspect output against quality standards.",
        expectedOutcome: "Only conforming goods released for sale.",
      },
      {
        name: "Dispatch customer shipment",
        process: "Distribution",
        description: "Pick, pack, and ship finished goods to customers.",
        expectedOutcome: "Shipment delivered complete and on time.",
      },
      {
        name: "Maintain equipment",
        process: "Production",
        description: "Preventive maintenance on production machinery.",
        expectedOutcome: "No unplanned stoppages from neglect.",
      },
    ],
    kpis: [
      {
        name: "Defect rate",
        definition: "Defective units divided by units produced.",
        target: "",
        unit: "%",
      },
      {
        name: "On-time delivery",
        definition: "Shipments delivered by the promised date.",
        target: "",
        unit: "%",
      },
      {
        name: "Capacity utilization",
        definition: "Actual output divided by maximum practical output.",
        target: "",
        unit: "%",
      },
      {
        name: "Unit production cost",
        definition: "Total production cost divided by good units produced.",
        target: "",
        unit: "currency/unit",
      },
    ],
  },
  {
    id: "professional-services",
    businessModel: "Service fees / retainers",
    processes: [
      "Business Development",
      "Client Delivery",
      "Knowledge & Quality",
      "Finance & Admin",
    ],
    roles: [
      { name: "Partner / Principal", summary: "Owns client relationships and final quality." },
      { name: "Consultant", summary: "Delivers analysis and client work." },
      { name: "Engagement Manager", summary: "Owns engagement plan, team, and deadlines." },
      { name: "Operations Manager", summary: "Owns scheduling, invoicing, and office operations." },
    ],
    activities: [
      {
        name: "Qualify new lead",
        process: "Business Development",
        description: "Assess fit, need, and budget of a prospective client.",
        expectedOutcome: "Qualified lead with a next step agreed.",
      },
      {
        name: "Deliver client engagement",
        process: "Client Delivery",
        description: "Execute the contracted scope to the quality bar.",
        expectedOutcome: "Deliverable accepted by the client.",
      },
      {
        name: "Review deliverable quality",
        process: "Knowledge & Quality",
        description: "Peer/partner review before anything reaches the client.",
        expectedOutcome: "No avoidable errors reach the client.",
      },
      {
        name: "Invoice & collect",
        process: "Finance & Admin",
        description: "Bill completed work and chase overdue payments.",
        expectedOutcome: "Fees collected within terms.",
      },
    ],
    kpis: [
      {
        name: "Utilization rate",
        definition: "Billable hours divided by available hours.",
        target: "",
        unit: "%",
      },
      {
        name: "Client retention",
        definition: "Clients returning for another engagement within a year.",
        target: "",
        unit: "%",
      },
      {
        name: "Realization rate",
        definition: "Fees collected divided by standard-rate value of work.",
        target: "",
        unit: "%",
      },
      {
        name: "Proposal win rate",
        definition: "Proposals won divided by proposals submitted.",
        target: "",
        unit: "%",
      },
    ],
  },
  {
    id: "education",
    businessModel: "Course fees / subscriptions",
    processes: [
      "Curriculum & Content",
      "Enrollment & Marketing",
      "Teaching & Delivery",
      "Student Support",
    ],
    roles: [
      { name: "Academic Lead", summary: "Owns curriculum quality and learning outcomes." },
      { name: "Instructor", summary: "Teaches classes and assesses students." },
      { name: "Admissions Lead", summary: "Owns enrollment funnel and student intake." },
      { name: "Student Success Lead", summary: "Owns retention, support, and completion." },
    ],
    activities: [
      {
        name: "Develop course module",
        process: "Curriculum & Content",
        description: "Design lessons, materials, and assessments.",
        expectedOutcome: "Module ready to teach with clear outcomes.",
      },
      {
        name: "Enroll new cohort",
        process: "Enrollment & Marketing",
        description: "Market, admit, and onboard a new group of students.",
        expectedOutcome: "Cohort filled with students who can succeed.",
      },
      {
        name: "Deliver class session",
        process: "Teaching & Delivery",
        description: "Teach a scheduled session and record attendance.",
        expectedOutcome: "Students progress toward the module outcome.",
      },
      {
        name: "Assess student work",
        process: "Teaching & Delivery",
        description: "Grade assignments and give actionable feedback.",
        expectedOutcome: "Every student knows their standing and next step.",
      },
      {
        name: "Support at-risk student",
        process: "Student Support",
        description: "Contact and help students falling behind.",
        expectedOutcome: "At-risk student back on track or honestly advised.",
      },
    ],
    kpis: [
      {
        name: "Completion rate",
        definition: "Students finishing the course divided by students enrolled.",
        target: "",
        unit: "%",
      },
      {
        name: "Student satisfaction",
        definition: "Average post-course rating.",
        target: "",
        unit: "score",
      },
      {
        name: "Enrollment conversion",
        definition: "Enrollments divided by qualified inquiries.",
        target: "",
        unit: "%",
      },
      {
        name: "Retention rate",
        definition: "Students continuing to the next level/term.",
        target: "",
        unit: "%",
      },
    ],
  },
  {
    id: "media-content",
    businessModel: "Advertising / sponsorship / subscriptions",
    processes: [
      "Content Production",
      "Publishing & Distribution",
      "Audience Growth",
      "Monetization",
    ],
    roles: [
      { name: "Editor-in-Chief", summary: "Owns editorial direction and quality bar." },
      { name: "Content Producer", summary: "Creates articles, video, or audio content." },
      { name: "Audience Lead", summary: "Owns distribution channels and audience growth." },
      { name: "Partnerships Lead", summary: "Owns sponsors, advertisers, and syndication." },
    ],
    activities: [
      {
        name: "Produce content piece",
        process: "Content Production",
        description: "Research, create, and edit one piece of content.",
        expectedOutcome: "Piece ready to publish at the quality bar.",
      },
      {
        name: "Publish & distribute",
        process: "Publishing & Distribution",
        description: "Publish and push to every owned channel.",
        expectedOutcome: "Content live everywhere the audience is.",
      },
      {
        name: "Run audience campaign",
        process: "Audience Growth",
        description: "Promote content to grow subscribers/followers.",
        expectedOutcome: "Net audience growth at acceptable cost.",
      },
      {
        name: "Deliver sponsor campaign",
        process: "Monetization",
        description: "Produce and report sponsored placements.",
        expectedOutcome: "Sponsor KPIs met; relationship renewed.",
      },
    ],
    kpis: [
      {
        name: "Audience growth",
        definition: "Net new subscribers/followers in the period.",
        target: "",
        unit: "people/month",
      },
      {
        name: "Engagement rate",
        definition: "Interactions divided by reach, per platform.",
        target: "",
        unit: "%",
      },
      {
        name: "Revenue per 1k views",
        definition: "Content revenue divided by thousands of views.",
        target: "",
        unit: "currency",
      },
      {
        name: "Publishing cadence",
        definition: "Pieces published per week against plan.",
        target: "",
        unit: "pieces/week",
      },
    ],
  },
  {
    id: "other",
    businessModel: "",
    processes: ["Operations", "Sales & Customers", "Finance & Admin"],
    roles: [
      { name: "Founder", summary: "Owns strategy, decisions, and handoff clarity." },
      { name: "Operations Lead", summary: "Keeps delivery, systems, and reliability on track." },
    ],
    activities: [
      {
        name: "Serve a customer",
        process: "Sales & Customers",
        description: "Deliver the core offer to one customer end to end.",
        expectedOutcome: "Customer received the promised value.",
      },
      {
        name: "Review weekly numbers",
        process: "Finance & Admin",
        description: "Check cash, sales, and costs for the week.",
        expectedOutcome: "No financial surprise goes unnoticed.",
      },
      {
        name: "Improve one process",
        process: "Operations",
        description: "Pick the worst bottleneck and fix one step.",
        expectedOutcome: "One measurable improvement shipped.",
      },
    ],
    kpis: [
      {
        name: "Revenue",
        definition: "Total revenue in the period.",
        target: "",
        unit: "currency/month",
      },
      {
        name: "Active customers",
        definition: "Customers who bought or used the offer in the period.",
        target: "",
        unit: "customers",
      },
      {
        name: "Cash runway",
        definition: "Cash balance divided by average monthly net burn.",
        target: "",
        unit: "months",
      },
    ],
  },
];

export function templateForIndustry(id: IndustryId): IndustryTemplate {
  return (
    INDUSTRY_TEMPLATES.find((template) => template.id === id) ??
    INDUSTRY_TEMPLATES[INDUSTRY_TEMPLATES.length - 1]
  );
}

/** Which parts of a template the user chose to apply (all default on). */
export interface TemplateSelection {
  processes: string[];
  roles: string[];
  activities: string[];
  kpis: string[];
  /** Also set profile industry (+ business model when still empty). */
  setProfile: boolean;
}

export function fullTemplateSelection(template: IndustryTemplate): TemplateSelection {
  return {
    processes: template.processes,
    roles: template.roles.map((role) => role.name),
    activities: template.activities.map((activity) => activity.name),
    kpis: template.kpis.map((kpi) => kpi.name),
    setProfile: true,
  };
}

export interface TemplateApplyResult {
  state: AppState;
  added: { processes: number; roles: number; activities: number; kpis: number };
  /** Selected items skipped because something with that name exists. */
  skipped: number;
}

const normalizeName = (name: string) => name.trim().toLowerCase();

/**
 * Apply the selected template suggestions to a workspace. Additive and
 * idempotent: existing items (same name, any case) are kept untouched,
 * unselected items are not created, and nothing is ever removed. A
 * selected activity whose process lane does not exist yet creates that
 * lane too (an activity must live somewhere), even if the process
 * itself was not selected.
 */
export function applyIndustryTemplate(
  state: AppState,
  template: IndustryTemplate,
  selection: TemplateSelection,
): TemplateApplyResult {
  const added = { processes: 0, roles: 0, activities: 0, kpis: 0 };
  let skipped = 0;

  const types = [...state.types];
  const laneByName = new Map(types.map((type) => [normalizeName(type.name), type]));
  const ensureLane = (name: string) => {
    const existing = laneByName.get(normalizeName(name));
    if (existing) return existing;
    const lane = {
      id: uid(),
      name,
      color: PALETTE[(types.length + added.processes) % PALETTE.length] ?? DEFAULT_LANE_COLOR,
    };
    types.push(lane);
    laneByName.set(normalizeName(name), lane);
    added.processes += 1;
    return lane;
  };

  for (const process of template.processes) {
    if (!selection.processes.includes(process)) continue;
    if (laneByName.has(normalizeName(process))) skipped += 1;
    else ensureLane(process);
  }

  const roles = [...state.roles];
  const roleNames = new Set(roles.map((role) => normalizeName(role.name)));
  for (const role of template.roles) {
    if (!selection.roles.includes(role.name)) continue;
    if (roleNames.has(normalizeName(role.name))) {
      skipped += 1;
      continue;
    }
    roles.push(createRole(uid(), role.name, role.summary));
    roleNames.add(normalizeName(role.name));
    added.roles += 1;
  }

  const activities = [...state.activities];
  const activityNames = new Set(activities.map((activity) => normalizeName(activity.name)));
  for (const activity of template.activities) {
    if (!selection.activities.includes(activity.name)) continue;
    if (activityNames.has(normalizeName(activity.name))) {
      skipped += 1;
      continue;
    }
    const lane = ensureLane(activity.process);
    activities.push(
      createActivity({
        id: uid(),
        name: activity.name,
        typeId: lane.id,
        description: activity.description,
        expectedOutcome: activity.expectedOutcome,
      }),
    );
    activityNames.add(normalizeName(activity.name));
    added.activities += 1;
  }

  const kpis = [...state.kpis];
  const kpiNames = new Set(kpis.map((kpi) => normalizeName(kpi.name)));
  for (const kpi of template.kpis) {
    if (!selection.kpis.includes(kpi.name)) continue;
    if (kpiNames.has(normalizeName(kpi.name))) {
      skipped += 1;
      continue;
    }
    kpis.push({ id: uid(), ...kpi, productId: null });
    kpiNames.add(normalizeName(kpi.name));
    added.kpis += 1;
  }

  const profile = selection.setProfile
    ? {
        ...state.profile,
        industry: template.id,
        // Never overwrite a business model the user already wrote.
        businessModel: state.profile.businessModel || template.businessModel,
      }
    : state.profile;

  return {
    state: { ...state, types, roles, activities, kpis, profile },
    added,
    skipped,
  };
}
