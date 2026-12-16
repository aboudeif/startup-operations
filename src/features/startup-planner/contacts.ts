import {
  DEFAULT_CONTACT_KIND,
  DEFAULT_CONTACT_TYPE,
  DEFAULT_INTERACTION_KIND,
  NETWORK_MAP,
  type ContactType,
} from "../../config/app-config";
import { uid } from "./helpers";
import type {
  Activity,
  AppState,
  Contact,
  ContactInteraction,
  ExecutionRecord,
  OperationalTask,
  Product,
  Role,
} from "./types";

/**
 * Contacts & Relationships domain logic (M15, docs/CONTACT_MODEL.md).
 * Pure and React-free: contact creation, classification/search,
 * derived relations (tasks, executions, role holders), interaction
 * history ordering, and the Network Map graph (people, organizations,
 * roles held, activities). Contacts are local relationship data —
 * never login accounts. Role vs Contact stay separate: holders live
 * on contacts (`roleIds`), Role definitions are never edited here.
 */

export function createContact(now: Date = new Date()): Contact {
  const timestamp = now.toISOString();
  return {
    id: uid(),
    name: "",
    kind: DEFAULT_CONTACT_KIND,
    type: DEFAULT_CONTACT_TYPE,
    customType: "",
    organization: "",
    organizationContactId: null,
    relatedCompanyIds: [],
    position: "",
    email: "",
    phone: "",
    website: "",
    address: "",
    notes: "",
    roleIds: [],
    activityIds: [],
    productIds: [],
    interactions: [],
    nextFollowUpDate: "",
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

export function createInteraction(now: Date = new Date()): ContactInteraction {
  return {
    id: uid(),
    at: now.toISOString(),
    kind: DEFAULT_INTERACTION_KIND,
    summary: "",
    notes: "",
    taskId: null,
    activityId: null,
  };
}

/** Filter by type and free-text search over the profile fields. */
export function filterContacts(
  contacts: Contact[],
  options: { type?: ContactType | "all"; query?: string },
): Contact[] {
  const query = (options.query ?? "").trim().toLowerCase();
  return contacts
    .filter((contact) => !options.type || options.type === "all" || contact.type === options.type)
    .filter((contact) => {
      if (!query) return true;
      const haystack = [
        contact.name,
        contact.organization,
        contact.position,
        contact.email,
        contact.phone,
        contact.customType,
        contact.notes,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Count per contact type (classification summary). */
export function contactTypeCounts(contacts: Contact[]): Map<ContactType, number> {
  const counts = new Map<ContactType, number>();
  for (const contact of contacts) {
    counts.set(contact.type, (counts.get(contact.type) ?? 0) + 1);
  }
  return counts;
}

/** Tasks related to a contact (derived from task.contactId). */
export function tasksForContact(state: AppState, contactId: string): OperationalTask[] {
  return state.tasks.filter((task) => task.contactId === contactId);
}

/** Executions a contact performed (derived from executorContactId). */
export function executionsForContact(state: AppState, contactId: string): ExecutionRecord[] {
  return state.executions.filter((record) => record.executorContactId === contactId);
}

export function rolesForContact(state: AppState, contact: Contact): Role[] {
  return state.roles.filter((role) => contact.roleIds.includes(role.id));
}

export function activitiesForContact(state: AppState, contact: Contact): Activity[] {
  return state.activities.filter((activity) => contact.activityIds.includes(activity.id));
}

export function productsForContact(state: AppState, contact: Contact): Product[] {
  return state.products.filter((product) => contact.productIds.includes(product.id));
}

/** Companies linked to a contact (organization + related companies). */
export function companiesForContact(state: AppState, contact: Contact): Contact[] {
  const ids = new Set(
    [contact.organizationContactId, ...contact.relatedCompanyIds].filter(
      (id): id is string => id !== null,
    ),
  );
  return state.contacts.filter((item) => ids.has(item.id));
}

/** People who belong to an organization contact. */
export function membersOfOrganization(state: AppState, organizationId: string): Contact[] {
  return state.contacts.filter(
    (contact) =>
      contact.organizationContactId === organizationId ||
      contact.relatedCompanyIds.includes(organizationId),
  );
}

/** Contacts currently holding a role (holder changes edit contacts). */
export function holdersOfRole(state: AppState, roleId: string): Contact[] {
  return state.contacts.filter((contact) => contact.roleIds.includes(roleId));
}

/**
 * Assign a role to a contact (optionally removing it from every other
 * holder — a holder change). The Role definition itself is untouched.
 */
export function assignRoleHolder(
  contacts: Contact[],
  roleId: string,
  contactId: string,
  options: { exclusive?: boolean } = {},
): Contact[] {
  return contacts.map((contact) => {
    if (contact.id === contactId) {
      return contact.roleIds.includes(roleId)
        ? contact
        : { ...contact, roleIds: [...contact.roleIds, roleId] };
    }
    if (options.exclusive && contact.roleIds.includes(roleId)) {
      return { ...contact, roleIds: contact.roleIds.filter((id) => id !== roleId) };
    }
    return contact;
  });
}

/** Interaction history, newest first. */
export function sortedInteractions(contact: Contact): ContactInteraction[] {
  return [...contact.interactions].sort((a, b) => (a.at < b.at ? 1 : -1));
}

/** Most recent interaction timestamp, or null when none recorded. */
export function lastInteractionAt(contact: Contact): string | null {
  const [latest] = sortedInteractions(contact);
  return latest ? latest.at : null;
}

export type NetworkNodeKind = "contact" | "organization" | "role" | "activity";

export interface NetworkNode {
  id: string;
  kind: NetworkNodeKind;
  label: string;
  /** Contact type for contact/organization nodes. */
  contactType?: ContactType;
  x: number;
  y: number;
}

export interface NetworkEdge {
  fromId: string;
  toId: string;
  /** Relation kind: holds-role, works-at, related-company, activity. */
  relation: "holds-role" | "works-at" | "related-company" | "activity";
}

export interface NetworkGraph {
  nodes: NetworkNode[];
  edges: NetworkEdge[];
  /** Nodes omitted by the readability cap (list view shows all). */
  truncatedCount: number;
}

/**
 * Build the Network Map graph: contacts and organizations on a ring,
 * roles and activities they connect to on an inner ring, edges for
 * roles held, organization membership, related companies, and
 * activity links. Deterministic layout (no physics), capped at
 * NETWORK_MAP.maxNodes for readability.
 */
export function buildNetworkGraph(state: AppState): NetworkGraph {
  const centerX = NETWORK_MAP.width / 2;
  const centerY = NETWORK_MAP.height / 2;
  const contactNodes: NetworkNode[] = [];
  const satelliteNodes = new Map<string, NetworkNode>();
  const edges: NetworkEdge[] = [];

  const contacts = [...state.contacts].sort((a, b) => a.name.localeCompare(b.name));
  const shown = contacts.slice(0, NETWORK_MAP.maxNodes);
  const shownIds = new Set(shown.map((contact) => contact.id));

  shown.forEach((contact, index) => {
    const angle = (index / Math.max(shown.length, 1)) * Math.PI * 2 - Math.PI / 2;
    contactNodes.push({
      id: contact.id,
      kind: contact.kind === "organization" ? "organization" : "contact",
      label: contact.name,
      contactType: contact.type,
      x: centerX + Math.cos(angle) * NETWORK_MAP.ringRadius,
      y: centerY + Math.sin(angle) * NETWORK_MAP.ringRadius,
    });
  });

  const satellite = (id: string, kind: NetworkNodeKind, label: string): string => {
    const nodeId = `${kind}:${id}`;
    if (!satelliteNodes.has(nodeId)) {
      satelliteNodes.set(nodeId, { id: nodeId, kind, label, x: centerX, y: centerY });
    }
    return nodeId;
  };

  for (const contact of shown) {
    for (const roleId of contact.roleIds) {
      const role = state.roles.find((item) => item.id === roleId);
      if (role) {
        edges.push({
          fromId: contact.id,
          toId: satellite(role.id, "role", role.name),
          relation: "holds-role",
        });
      }
    }
    for (const activityId of contact.activityIds) {
      const activity = state.activities.find((item) => item.id === activityId);
      if (activity) {
        edges.push({
          fromId: contact.id,
          toId: satellite(activity.id, "activity", activity.name),
          relation: "activity",
        });
      }
    }
    if (contact.organizationContactId && shownIds.has(contact.organizationContactId)) {
      edges.push({
        fromId: contact.id,
        toId: contact.organizationContactId,
        relation: "works-at",
      });
    }
    for (const companyId of contact.relatedCompanyIds) {
      if (shownIds.has(companyId) && companyId !== contact.id) {
        edges.push({ fromId: contact.id, toId: companyId, relation: "related-company" });
      }
    }
  }

  const satellites = [...satelliteNodes.values()];
  satellites.forEach((node, index) => {
    const angle = (index / Math.max(satellites.length, 1)) * Math.PI * 2 - Math.PI / 2;
    const innerRadius = NETWORK_MAP.ringRadius / 2;
    node.x = centerX + Math.cos(angle) * innerRadius;
    node.y = centerY + Math.sin(angle) * innerRadius;
  });

  return {
    nodes: [...contactNodes, ...satellites],
    edges,
    truncatedCount: contacts.length - shown.length,
  };
}
