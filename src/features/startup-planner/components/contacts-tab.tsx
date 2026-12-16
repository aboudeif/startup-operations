import { useMemo, useState } from "react";
import { Network, Pencil, Plus, Search, Trash2, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  CONTACT_KINDS,
  CONTACT_TYPES,
  DOCUMENTATION_LAYOUT,
  INTERACTION_KINDS,
  NETWORK_MAP,
  type ContactType,
} from "../../../config/app-config";
import { STRINGS } from "../../../config/i18n-en";
import {
  activitiesForContact,
  buildNetworkGraph,
  companiesForContact,
  contactTypeCounts,
  createContact,
  createInteraction,
  executionsForContact,
  filterContacts,
  lastInteractionAt,
  membersOfOrganization,
  productsForContact,
  rolesForContact,
  sortedInteractions,
  tasksForContact,
} from "../contacts";
import type { AppState, Contact, ContactInteraction } from "../types";
import { ConfirmDialog } from "./confirm-dialog";
import { EmptyState, SummaryPill } from "./shared";

const C = STRINGS.contacts;
const selectClass =
  "min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm";

/**
 * Contacts & Relationships (M15): CRUD + classification, profile with
 * derived links (roles held, activities, tasks, executions, products,
 * companies), interaction history, and a Network Map. Contacts are
 * local data in this startup's workspace — not user accounts.
 */
export function ContactsTab({
  state,
  update,
  onDeleteContact,
}: {
  state: AppState;
  update: (patch: Partial<AppState>, successMessage?: string) => boolean;
  onDeleteContact: (contactId: string) => void;
}) {
  const [view, setView] = useState<"list" | "network">("list");
  const [typeFilter, setTypeFilter] = useState<ContactType | "all">("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Contact | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Contact | null>(null);
  const [interactionDraft, setInteractionDraft] = useState<ContactInteraction>(() =>
    createInteraction(),
  );

  const visible = useMemo(
    () => filterContacts(state.contacts, { type: typeFilter, query }),
    [state.contacts, typeFilter, query],
  );
  const counts = useMemo(() => contactTypeCounts(state.contacts), [state.contacts]);
  const selected =
    state.contacts.find((contact) => contact.id === selectedId) ?? visible[0] ?? null;
  const graph = useMemo(() => buildNetworkGraph(state), [state]);
  const organizations = state.contacts.filter((contact) => contact.kind === "organization");
  const roleHolders = new Set(
    state.contacts.filter((contact) => contact.roleIds.length > 0).map((c) => c.id),
  ).size;

  const saveDraft = () => {
    if (!draft) return;
    if (!draft.name.trim()) {
      toast.error(C.nameRequired);
      return;
    }
    const cleaned = {
      ...draft,
      name: draft.name.trim(),
      updatedAt: new Date().toISOString(),
    };
    const exists = state.contacts.some((contact) => contact.id === cleaned.id);
    update(
      {
        contacts: exists
          ? state.contacts.map((contact) => (contact.id === cleaned.id ? cleaned : contact))
          : [...state.contacts, cleaned],
      },
      exists ? C.saved : C.added,
    );
    setSelectedId(cleaned.id);
    setDraft(null);
  };

  const addInteraction = () => {
    if (!selected || !interactionDraft.summary.trim()) return;
    update(
      {
        contacts: state.contacts.map((contact) =>
          contact.id === selected.id
            ? {
                ...contact,
                interactions: [
                  ...contact.interactions,
                  { ...interactionDraft, summary: interactionDraft.summary.trim() },
                ],
                updatedAt: new Date().toISOString(),
              }
            : contact,
        ),
      },
      C.interactionAdded,
    );
    setInteractionDraft(createInteraction());
  };

  const linkList = (label: string, names: string[]) => (
    <div>
      <h4 className="text-xs font-semibold text-muted-foreground">{label}</h4>
      {names.length === 0 ? (
        <p className="mt-1 text-xs text-muted-foreground">{C.noneLinked}</p>
      ) : (
        <ul className="mt-1 space-y-0.5 text-xs">
          {names.map((name) => (
            <li key={name}>{name}</li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users aria-hidden="true" className="h-4 w-4 text-primary" />
            {C.title}
          </CardTitle>
          <CardDescription>{C.description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap gap-2">
            <SummaryPill label={C.summaryContacts} value={state.contacts.length} />
            <SummaryPill label={C.summaryOrganizations} value={organizations.length} />
            <SummaryPill label={C.summaryRoleHolders} value={roleHolders} />
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap gap-1" role="group" aria-label={C.title}>
              <Button
                size="sm"
                variant={view === "list" ? "default" : "outline"}
                className="min-h-10 cursor-pointer"
                aria-pressed={view === "list"}
                onClick={() => setView("list")}
              >
                {C.viewList}
              </Button>
              <Button
                size="sm"
                variant={view === "network" ? "default" : "outline"}
                className="min-h-10 cursor-pointer"
                aria-pressed={view === "network"}
                onClick={() => setView("network")}
              >
                <Network aria-hidden="true" className="mr-1 h-3.5 w-3.5" />
                {C.viewNetwork}
              </Button>
            </div>
            <Button className="min-h-11 cursor-pointer" onClick={() => setDraft(createContact())}>
              <Plus aria-hidden="true" className="mr-1 h-4 w-4" /> {C.addContact}
            </Button>
          </div>

          {view === "network" ? (
            <div className="space-y-3">
              <div>
                <h3 className="text-sm font-semibold">{C.networkTitle}</h3>
                <p className="text-xs text-muted-foreground">{C.networkDescription}</p>
              </div>
              {graph.nodes.length === 0 ? (
                <p className="text-xs text-muted-foreground">{C.networkEmpty}</p>
              ) : (
                <>
                  <div className="overflow-x-auto rounded-xl border border-border/80 bg-muted/10">
                    <svg
                      viewBox={`0 0 ${NETWORK_MAP.width} ${NETWORK_MAP.height}`}
                      className="h-auto w-full min-w-[640px]"
                      role="img"
                      aria-label={C.networkTitle}
                    >
                      {graph.edges.map((edge, index) => {
                        const from = graph.nodes.find((node) => node.id === edge.fromId);
                        const to = graph.nodes.find((node) => node.id === edge.toId);
                        if (!from || !to) return null;
                        return (
                          <line
                            key={`${edge.fromId}-${edge.toId}-${edge.relation}-${index}`}
                            x1={from.x}
                            y1={from.y}
                            x2={to.x}
                            y2={to.y}
                            className="stroke-border"
                            strokeWidth={1.5}
                          >
                            <title>{`${from.label} ${C.relation[edge.relation]} ${to.label}`}</title>
                          </line>
                        );
                      })}
                      {graph.nodes.map((node) => (
                        <g key={node.id}>
                          <circle
                            cx={node.x}
                            cy={node.y}
                            r={
                              node.kind === "contact" || node.kind === "organization"
                                ? NETWORK_MAP.nodeRadius
                                : node.kind === "role"
                                  ? NETWORK_MAP.roleNodeRadius
                                  : NETWORK_MAP.activityNodeRadius
                            }
                            className={cn(
                              node.kind === "organization"
                                ? "fill-primary"
                                : node.kind === "contact"
                                  ? "fill-primary/70"
                                  : node.kind === "role"
                                    ? "fill-secondary stroke-border"
                                    : "fill-muted stroke-border",
                            )}
                          >
                            <title>
                              {node.label}
                              {node.contactType ? ` (${C.type[node.contactType]})` : ""}
                            </title>
                          </circle>
                          <text
                            x={node.x}
                            y={node.y + NETWORK_MAP.nodeRadius + 14}
                            textAnchor="middle"
                            className="fill-foreground text-[11px]"
                          >
                            {node.label}
                          </text>
                        </g>
                      ))}
                    </svg>
                  </div>
                  {graph.truncatedCount > 0 && (
                    <p className="text-xs text-muted-foreground">
                      {C.networkTruncated(graph.truncatedCount)}
                    </p>
                  )}
                  <ul className="space-y-1 text-xs text-muted-foreground">
                    {graph.edges.map((edge, index) => {
                      const from = graph.nodes.find((node) => node.id === edge.fromId);
                      const to = graph.nodes.find((node) => node.id === edge.toId);
                      if (!from || !to) return null;
                      return (
                        <li key={`edge-${index}`}>
                          {from.label} — {C.relation[edge.relation]} — {to.label}
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-56 flex-1 space-y-1">
                  <Label htmlFor="contact-search">{C.searchPlaceholder}</Label>
                  <div className="relative">
                    <Search
                      aria-hidden="true"
                      className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    />
                    <Input
                      id="contact-search"
                      className="pl-8"
                      value={query}
                      placeholder={C.searchPlaceholder}
                      onChange={(event) => setQuery(event.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="contact-type-filter">{C.fields.type}</Label>
                  <select
                    id="contact-type-filter"
                    className={selectClass}
                    value={typeFilter}
                    onChange={(event) => setTypeFilter(event.target.value as ContactType | "all")}
                  >
                    <option value="all">{C.allTypes}</option>
                    {CONTACT_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {C.type[type]} ({counts.get(type) ?? 0})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {state.contacts.length === 0 ? (
                <EmptyState
                  icon={<Users className="h-6 w-6" />}
                  title={C.noContacts}
                  description={C.description}
                />
              ) : visible.length === 0 ? (
                <p className="text-xs text-muted-foreground">{C.noMatches}</p>
              ) : (
                <div className="grid gap-5 lg:grid-cols-2">
                  <ul className="space-y-2">
                    {visible.map((contact) => {
                      const last = lastInteractionAt(contact);
                      return (
                        <li key={contact.id}>
                          <button
                            type="button"
                            aria-pressed={selected?.id === contact.id}
                            className={cn(
                              "w-full cursor-pointer rounded-xl border border-border/80 bg-card p-3 text-left shadow-[var(--shadow-soft)]",
                              selected?.id === contact.id && "border-primary",
                            )}
                            onClick={() => setSelectedId(contact.id)}
                          >
                            <span className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-sm font-semibold">{contact.name}</span>
                              <span className="flex gap-1">
                                <Badge variant="secondary">
                                  {contact.type === "custom" && contact.customType
                                    ? contact.customType
                                    : C.type[contact.type]}
                                </Badge>
                                <Badge variant="outline">{C.kind[contact.kind]}</Badge>
                              </span>
                            </span>
                            <span className="mt-1 block text-xs text-muted-foreground">
                              {[
                                contact.position,
                                contact.organization,
                                contact.email,
                                contact.phone,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                            {last && (
                              <span className="mt-1 block text-xs text-muted-foreground">
                                {C.lastInteraction(last.slice(0, 10))}
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>

                  {selected ? (
                    <section
                      aria-label={C.profileTitle}
                      className="space-y-4 rounded-xl border border-border/80 bg-card p-4 shadow-[var(--shadow-soft)]"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-semibold">{selected.name}</h3>
                          <p className="text-xs text-muted-foreground">
                            {[
                              selected.type === "custom" && selected.customType
                                ? selected.customType
                                : C.type[selected.type],
                              C.kind[selected.kind],
                              selected.position,
                              selected.organization,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                        <span className="flex gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="min-h-10 cursor-pointer"
                            aria-label={C.editContact}
                            onClick={() => setDraft(structuredClone(selected))}
                          >
                            <Pencil aria-hidden="true" className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="min-h-10 cursor-pointer text-destructive"
                            aria-label={C.fields.delete}
                            onClick={() => setPendingDelete(selected)}
                          >
                            <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                          </Button>
                        </span>
                      </div>
                      <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                        {selected.email && (
                          <a className="text-primary underline" href={`mailto:${selected.email}`}>
                            {selected.email}
                          </a>
                        )}
                        {selected.phone && (
                          <a className="text-primary underline" href={`tel:${selected.phone}`}>
                            {selected.phone}
                          </a>
                        )}
                        {selected.website && <span>{selected.website}</span>}
                        {selected.address && <span>{selected.address}</span>}
                      </p>
                      {selected.notes && <p className="text-xs">{selected.notes}</p>}

                      <div className="grid gap-3 sm:grid-cols-2">
                        {linkList(
                          C.relatedRoles,
                          rolesForContact(state, selected).map((role) => role.name),
                        )}
                        {linkList(
                          C.relatedActivities,
                          activitiesForContact(state, selected).map((a) => a.name),
                        )}
                        {linkList(
                          C.relatedTasks,
                          tasksForContact(state, selected.id).map((task) => task.title),
                        )}
                        {linkList(
                          C.relatedProducts,
                          productsForContact(state, selected).map((p) => p.name),
                        )}
                        {linkList(
                          C.relatedCompanies,
                          companiesForContact(state, selected).map((c) => c.name),
                        )}
                        {selected.kind === "organization" &&
                          linkList(
                            C.members,
                            membersOfOrganization(state, selected.id).map((c) => c.name),
                          )}
                        {linkList(
                          C.relatedExecutions,
                          executionsForContact(state, selected.id).map(
                            (record) =>
                              `${record.activityNameSnapshot} (${record.startedAt.slice(0, 10)})`,
                          ),
                        )}
                      </div>

                      <div className="space-y-3">
                        <h4 className="text-sm font-semibold">{C.interactionsTitle}</h4>
                        {selected.interactions.length === 0 ? (
                          <p className="text-xs text-muted-foreground">{C.noInteractions}</p>
                        ) : (
                          <ul className="space-y-2">
                            {sortedInteractions(selected).map((interaction) => (
                              <li
                                key={interaction.id}
                                className="rounded-lg bg-muted/40 p-2 text-xs"
                              >
                                <span className="font-semibold">
                                  {C.interactionKind[interaction.kind]} ·{" "}
                                  {interaction.at.slice(0, 16).replace("T", " ")}
                                </span>
                                <span className="block">{interaction.summary}</span>
                                {interaction.notes && (
                                  <span className="block text-muted-foreground">
                                    {interaction.notes}
                                  </span>
                                )}
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="mt-1 min-h-8 cursor-pointer text-destructive"
                                  aria-label={C.interactionFields.delete}
                                  onClick={() =>
                                    update({
                                      contacts: state.contacts.map((contact) =>
                                        contact.id === selected.id
                                          ? {
                                              ...contact,
                                              interactions: contact.interactions.filter(
                                                (item) => item.id !== interaction.id,
                                              ),
                                            }
                                          : contact,
                                      ),
                                    })
                                  }
                                >
                                  <Trash2 aria-hidden="true" className="h-3.5 w-3.5" />
                                </Button>
                              </li>
                            ))}
                          </ul>
                        )}
                        <div className="grid gap-2 sm:grid-cols-2">
                          <div className="space-y-1">
                            <Label htmlFor="interaction-kind">{C.interactionFields.kind}</Label>
                            <select
                              id="interaction-kind"
                              className={selectClass}
                              value={interactionDraft.kind}
                              onChange={(event) =>
                                setInteractionDraft({
                                  ...interactionDraft,
                                  kind: event.target.value as ContactInteraction["kind"],
                                })
                              }
                            >
                              {INTERACTION_KINDS.map((kind) => (
                                <option key={kind} value={kind}>
                                  {C.interactionKind[kind]}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="interaction-at">{C.interactionFields.at}</Label>
                            <Input
                              id="interaction-at"
                              type="datetime-local"
                              value={interactionDraft.at.slice(0, 16)}
                              onChange={(event) =>
                                setInteractionDraft({
                                  ...interactionDraft,
                                  at: event.target.value
                                    ? new Date(event.target.value).toISOString()
                                    : interactionDraft.at,
                                })
                              }
                            />
                          </div>
                          <div className="space-y-1 sm:col-span-2">
                            <Label htmlFor="interaction-summary">
                              {C.interactionFields.summary}
                            </Label>
                            <Input
                              id="interaction-summary"
                              value={interactionDraft.summary}
                              placeholder={C.interactionFields.summaryPlaceholder}
                              onChange={(event) =>
                                setInteractionDraft({
                                  ...interactionDraft,
                                  summary: event.target.value,
                                })
                              }
                            />
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="interaction-task">{C.interactionFields.task}</Label>
                            <select
                              id="interaction-task"
                              className={selectClass}
                              value={interactionDraft.taskId ?? ""}
                              onChange={(event) =>
                                setInteractionDraft({
                                  ...interactionDraft,
                                  taskId: event.target.value || null,
                                })
                              }
                            >
                              <option value="">{C.fields.none}</option>
                              {state.tasks.map((task) => (
                                <option key={task.id} value={task.id}>
                                  {task.title}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="space-y-1">
                            <Label htmlFor="interaction-activity">
                              {C.interactionFields.activity}
                            </Label>
                            <select
                              id="interaction-activity"
                              className={selectClass}
                              value={interactionDraft.activityId ?? ""}
                              onChange={(event) =>
                                setInteractionDraft({
                                  ...interactionDraft,
                                  activityId: event.target.value || null,
                                })
                              }
                            >
                              <option value="">{C.fields.none}</option>
                              {state.activities.map((activity) => (
                                <option key={activity.id} value={activity.id}>
                                  {activity.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          className="min-h-10 cursor-pointer"
                          disabled={!interactionDraft.summary.trim()}
                          onClick={addInteraction}
                        >
                          <Plus aria-hidden="true" className="mr-1 h-3.5 w-3.5" />
                          {C.interactionFields.add}
                        </Button>
                      </div>
                    </section>
                  ) : (
                    <p className="text-xs text-muted-foreground">{C.selectContact}</p>
                  )}
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {draft && (
        <ContactEditor
          draft={draft}
          state={state}
          onChange={setDraft}
          onSave={saveDraft}
          onClose={() => setDraft(null)}
        />
      )}
      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={C.deleteTitle}
        description={pendingDelete ? C.deleteDescription(pendingDelete.name) : ""}
        confirmLabel={C.deleteConfirm}
        cancelLabel={STRINGS.common.cancel}
        onConfirm={() => {
          if (pendingDelete) onDeleteContact(pendingDelete.id);
          setPendingDelete(null);
          setSelectedId(null);
        }}
      />
    </div>
  );
}

function ContactEditor({
  draft,
  state,
  onChange,
  onSave,
  onClose,
}: {
  draft: Contact;
  state: AppState;
  onChange: (draft: Contact) => void;
  onSave: () => void;
  onClose: () => void;
}) {
  const patch = (values: Partial<Contact>) => onChange({ ...draft, ...values });
  const toggle = (
    field: "roleIds" | "activityIds" | "productIds" | "relatedCompanyIds",
    id: string,
  ) =>
    patch({
      [field]: draft[field].includes(id)
        ? draft[field].filter((item) => item !== id)
        : [...draft[field], id],
    });
  const organizations = state.contacts.filter(
    (contact) => contact.kind === "organization" && contact.id !== draft.id,
  );
  const checkList = (
    label: string,
    field: "roleIds" | "activityIds" | "productIds" | "relatedCompanyIds",
    options: { id: string; name: string }[],
  ) => (
    <div className="space-y-1">
      <Label>{label}</Label>
      <div className="space-y-1">
        {options.map((option) => (
          <label key={option.id} className="flex min-h-8 cursor-pointer items-center gap-2 text-xs">
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={draft[field].includes(option.id)}
              onChange={() => toggle(field, option.id)}
            />
            {option.name}
          </label>
        ))}
        {options.length === 0 && <p className="text-xs text-muted-foreground">{C.noneLinked}</p>}
      </div>
    </div>
  );
  const field = (label: string, control: React.ReactNode) => (
    <div className="space-y-1">
      <Label>{label}</Label>
      {control}
    </div>
  );
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {state.contacts.some((c) => c.id === draft.id) ? C.editContact : C.addContact}
          </DialogTitle>
          <DialogDescription>{C.description}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            {field(
              C.fields.name,
              <Input
                value={draft.name}
                placeholder={C.fields.namePlaceholder}
                aria-label={C.fields.name}
                onChange={(e) => patch({ name: e.target.value })}
              />,
            )}
          </div>
          {field(
            C.fields.kind,
            <select
              className={selectClass}
              aria-label={C.fields.kind}
              value={draft.kind}
              onChange={(e) => patch({ kind: e.target.value as Contact["kind"] })}
            >
              {CONTACT_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {C.kind[kind]}
                </option>
              ))}
            </select>,
          )}
          {field(
            C.fields.type,
            <select
              className={selectClass}
              aria-label={C.fields.type}
              value={draft.type}
              onChange={(e) => patch({ type: e.target.value as ContactType })}
            >
              {CONTACT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {C.type[type]}
                </option>
              ))}
            </select>,
          )}
          {draft.type === "custom" &&
            field(
              C.fields.customType,
              <Input
                value={draft.customType}
                aria-label={C.fields.customType}
                onChange={(e) => patch({ customType: e.target.value })}
              />,
            )}
          {field(
            C.fields.organization,
            <Input
              value={draft.organization}
              aria-label={C.fields.organization}
              onChange={(e) => patch({ organization: e.target.value })}
            />,
          )}
          {field(
            C.fields.organizationContact,
            <select
              className={selectClass}
              aria-label={C.fields.organizationContact}
              value={draft.organizationContactId ?? ""}
              onChange={(e) => patch({ organizationContactId: e.target.value || null })}
            >
              <option value="">{C.fields.none}</option>
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>,
          )}
          {field(
            C.fields.position,
            <Input
              value={draft.position}
              aria-label={C.fields.position}
              onChange={(e) => patch({ position: e.target.value })}
            />,
          )}
          {field(
            C.fields.email,
            <Input
              type="email"
              value={draft.email}
              aria-label={C.fields.email}
              onChange={(e) => patch({ email: e.target.value })}
            />,
          )}
          {field(
            C.fields.phone,
            <Input
              type="tel"
              value={draft.phone}
              aria-label={C.fields.phone}
              onChange={(e) => patch({ phone: e.target.value })}
            />,
          )}
          {field(
            C.fields.website,
            <Input
              value={draft.website}
              aria-label={C.fields.website}
              onChange={(e) => patch({ website: e.target.value })}
            />,
          )}
          {field(
            C.fields.address,
            <Input
              value={draft.address}
              aria-label={C.fields.address}
              onChange={(e) => patch({ address: e.target.value })}
            />,
          )}
          {field(
            C.fields.nextFollowUpDate,
            <Input
              type="date"
              value={draft.nextFollowUpDate}
              aria-label={C.fields.nextFollowUpDate}
              onChange={(e) => patch({ nextFollowUpDate: e.target.value })}
            />,
          )}
          <div className="sm:col-span-2">
            {field(
              C.fields.notes,
              <Textarea
                rows={DOCUMENTATION_LAYOUT.shortRows}
                value={draft.notes}
                aria-label={C.fields.notes}
                onChange={(e) => patch({ notes: e.target.value })}
              />,
            )}
          </div>
          {checkList(C.fields.roles, "roleIds", state.roles)}
          {checkList(C.fields.activities, "activityIds", state.activities)}
          {checkList(C.fields.products, "productIds", state.products)}
          {checkList(C.fields.relatedCompanies, "relatedCompanyIds", organizations)}
        </div>
        <DialogFooter>
          <Button variant="outline" className="min-h-11 cursor-pointer" onClick={onClose}>
            {C.fields.cancel}
          </Button>
          <Button className="min-h-11 cursor-pointer" onClick={onSave}>
            {C.fields.save}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
