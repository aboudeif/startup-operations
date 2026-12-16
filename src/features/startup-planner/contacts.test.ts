import { describe, expect, it } from "vitest";
import { STORAGE_SCHEMA } from "../../config/app-config";
import { createEmptyFiveSState } from "./5sService";
import { DEFAULT_STATE } from "./constants";
import {
  assignRoleHolder,
  buildNetworkGraph,
  companiesForContact,
  contactTypeCounts,
  createContact,
  filterContacts,
  holdersOfRole,
  lastInteractionAt,
  membersOfOrganization,
  sortedInteractions,
  tasksForContact,
} from "./contacts";
import { deleteContact, deleteRole } from "./deletions";
import { repairWorkspace, validateWorkspace } from "./integrity";
import { sanitizeState } from "./storage";
import { createExecution, createTask } from "./tasks";
import type { AppState, Contact } from "./types";

/** M15: contacts & relationships (schema v9). */

const state = (): AppState => structuredClone(DEFAULT_STATE);
const contact = (patch: Partial<Contact>): Contact => ({
  ...createContact(new Date("2026-12-16T09:00:00Z")),
  name: "Contact",
  ...patch,
});

describe("schema v9 migration", () => {
  it("is current and pre-v9 data migrates losslessly", () => {
    expect(STORAGE_SCHEMA.current).toBe(13);
    const migrated = sanitizeState({
      types: [{ id: "t1", name: "Ops", color: "#000000" }],
      roles: [{ id: "r1", name: "Founder", summary: "" }],
      activities: [{ id: "a1", name: "Ship", typeId: "t1" }],
      tasks: [{ id: "task1", title: "Call", contactId: "c1" }],
    });
    expect(migrated.contacts).toEqual([]);
    expect(migrated.tasks[0].title).toBe("Call");
  });

  it("sanitizes contacts and interactions, dropping self-company links", () => {
    const migrated = sanitizeState({
      types: [],
      roles: [],
      activities: [],
      contacts: [
        {
          id: "c1",
          name: " Sara ",
          kind: "bogus",
          type: "supplier",
          relatedCompanyIds: ["c1", "org1"],
          interactions: [{ id: "i1", at: "2026-12-10T10:00:00Z", kind: "bogus", summary: "Met" }],
        },
      ],
    });
    expect(migrated.contacts[0].name).toBe("Sara");
    expect(migrated.contacts[0].kind).toBe("person");
    expect(migrated.contacts[0].relatedCompanyIds).toEqual(["org1"]);
    expect(migrated.contacts[0].interactions[0].kind).toBe("note");
  });
});

describe("classification and search", () => {
  it("filters by type and query, counts per type", () => {
    const contacts = [
      contact({ id: "a", name: "Sara", type: "supplier", organization: "Acme" }),
      contact({ id: "b", name: "Omar", type: "customer", email: "omar@example.com" }),
      contact({ id: "c", name: "Acme Ltd", kind: "organization", type: "supplier" }),
    ];
    expect(filterContacts(contacts, { type: "supplier" }).map((c) => c.id)).toEqual(["c", "a"]);
    expect(filterContacts(contacts, { query: "omar@" }).map((c) => c.id)).toEqual(["b"]);
    expect(contactTypeCounts(contacts).get("supplier")).toBe(2);
  });
});

describe("role vs contact separation", () => {
  it("a contact holds multiple roles; holder change leaves the role untouched", () => {
    const planner = state();
    const [founder, product] = planner.roles;
    planner.contacts = [
      contact({ id: "a", name: "Sara", roleIds: [founder.id, product.id] }),
      contact({ id: "b", name: "Omar" }),
    ];
    expect(holdersOfRole(planner, founder.id).map((c) => c.id)).toEqual(["a"]);
    const roleBefore = structuredClone(planner.roles);
    planner.contacts = assignRoleHolder(planner.contacts, founder.id, "b", {
      exclusive: true,
    });
    expect(holdersOfRole(planner, founder.id).map((c) => c.id)).toEqual(["b"]);
    // Sara keeps her other role; the Role definitions never changed.
    expect(planner.contacts[0].roleIds).toEqual([product.id]);
    expect(planner.roles).toEqual(roleBefore);
  });

  it("deleting a role unlinks holders; deleting a contact keeps roles/tasks", () => {
    const planner = state();
    const roleId = planner.roles[0].id;
    planner.contacts = [contact({ id: "a", name: "Sara", roleIds: [roleId] })];
    planner.tasks = [{ ...createTask(), id: "t1", title: "Call Sara", contactId: "a" }];
    planner.executions = [{ ...createExecution(null), id: "e1", executorContactId: "a" }];
    const workspace = { planner, fiveS: createEmptyFiveSState() };

    const afterRole = deleteRole(workspace, roleId);
    expect(afterRole.workspace.planner.contacts[0].roleIds).toEqual([]);
    expect(afterRole.impact.contactsUnlinked).toBe(1);

    const afterContact = deleteContact(workspace, "a");
    expect(afterContact.workspace.planner.contacts).toEqual([]);
    expect(afterContact.workspace.planner.roles).toHaveLength(planner.roles.length);
    expect(afterContact.workspace.planner.tasks[0].contactId).toBeNull();
    expect(afterContact.workspace.planner.executions[0].executorContactId).toBeNull();
  });
});

describe("relations and interaction history", () => {
  it("derives tasks, companies, members; history is newest first", () => {
    const planner = state();
    planner.contacts = [
      contact({
        id: "org1",
        name: "Acme Ltd",
        kind: "organization",
        type: "supplier",
      }),
      contact({
        id: "a",
        name: "Sara",
        organizationContactId: "org1",
        interactions: [
          {
            id: "i1",
            at: "2026-12-01T10:00:00.000Z",
            kind: "call",
            summary: "First",
            notes: "",
            taskId: null,
            activityId: null,
          },
          {
            id: "i2",
            at: "2026-12-10T10:00:00.000Z",
            kind: "meeting",
            summary: "Latest",
            notes: "",
            taskId: "t1",
            activityId: null,
          },
        ],
      }),
    ];
    planner.tasks = [{ ...createTask(), id: "t1", title: "Call Sara", contactId: "a" }];
    expect(tasksForContact(planner, "a").map((t) => t.id)).toEqual(["t1"]);
    expect(companiesForContact(planner, planner.contacts[1]).map((c) => c.id)).toEqual(["org1"]);
    expect(membersOfOrganization(planner, "org1").map((c) => c.id)).toEqual(["a"]);
    expect(sortedInteractions(planner.contacts[1])[0].summary).toBe("Latest");
    expect(lastInteractionAt(planner.contacts[1])).toBe("2026-12-10T10:00:00.000Z");
  });

  it("network graph links people, organizations, roles, activities", () => {
    const planner = state();
    planner.activities = [
      {
        id: "act1",
        name: "Ship",
        typeId: planner.types[0].id,
        description: "",
        objective: "",
        trigger: "",
        inputs: "",
        outputs: "",
        expectedOutcome: "",
        executionSteps: "",
        warning: "green",
        wastes: [],
        metrics: {
          time: 1,
          expectedTime: null,
          cost: 0,
          efficiency: 80,
          frequency: null,
          measurementPeriod: "per-run",
        },
        flow: [],
        roles: [],
        subtasks: [],
        customerOutcomeIds: [],
        productPillarIds: [],
        productIds: [],
        sopIds: [],
        flowSteps: [],
        nextExecutionDate: "",
        reviewDate: "",
      },
    ];
    planner.contacts = [
      contact({ id: "org1", name: "Acme Ltd", kind: "organization", type: "supplier" }),
      contact({
        id: "a",
        name: "Sara",
        organizationContactId: "org1",
        roleIds: [planner.roles[0].id],
        activityIds: ["act1"],
      }),
    ];
    const graph = buildNetworkGraph(planner);
    expect(graph.nodes.map((n) => n.kind).sort()).toEqual([
      "activity",
      "contact",
      "organization",
      "role",
    ]);
    expect(graph.edges.map((e) => e.relation).sort()).toEqual([
      "activity",
      "holds-role",
      "works-at",
    ]);
    expect(graph.truncatedCount).toBe(0);
  });
});

describe("integrity (M15)", () => {
  it("repair clears dangling contact links and validates task contact IDs", () => {
    const planner = state();
    planner.contacts = [
      contact({
        id: "a",
        name: "Sara",
        roleIds: ["missing"],
        activityIds: ["missing"],
        organizationContactId: "missing",
        interactions: [
          {
            id: "i1",
            at: "2026-12-10T10:00:00.000Z",
            kind: "note",
            summary: "Hi",
            notes: "",
            taskId: "missing",
            activityId: null,
          },
        ],
      }),
    ];
    planner.tasks = [{ ...createTask(), id: "t1", title: "X", contactId: "ghost" }];
    const codes = validateWorkspace(planner).map((issue) => issue.code);
    expect(codes).toContain("contact-missing-role");
    expect(codes).toContain("task-missing-contact");
    expect(codes).toContain("interaction-missing-task");
    const repaired = repairWorkspace(planner).planner;
    expect(validateWorkspace(repaired)).toEqual([]);
    expect(repaired.contacts[0].interactions[0].summary).toBe("Hi");
    expect(repaired.tasks[0].contactId).toBeNull();
  });
});
