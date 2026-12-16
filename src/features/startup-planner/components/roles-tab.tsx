import { useState } from "react";
import { ArrowRight, BookOpenText, Plus, Trash2, Users2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { DOCUMENTATION_LAYOUT } from "../../../config/app-config";
import { STRINGS } from "../../../config/i18n-en";
import { RESPONSIBILITY_META } from "../constants";
import { deleteSop } from "../deletions";
import {
  activitiesForSop,
  createSop,
  directReports,
  generateRoleDescription,
  reportingCreatesCycle,
  roleActivityLinks,
  roleHandoffs,
  roleInputsOutputs,
  rolesForSop,
  type GeneratedResponsibility,
} from "../documentation";
import type { FiveSState } from "../five-s-types";
import { uid } from "../helpers";
import { ConfirmDialog } from "./confirm-dialog";
import type { AppState, Role, Sop } from "../types";

/** Format one generated line + its source (domain stays string-free). */
function generatedLine(entry: GeneratedResponsibility): { text: string; source: string } {
  const g = STRINGS.roles.generated;
  switch (entry.kind) {
    case "manual":
      return { text: g.manual(entry.text), source: g.manualSource };
    case "raci":
      return {
        text: g.raci(
          entry.activityName,
          RESPONSIBILITY_META[entry.responsibility].label,
          entry.expectedOutcome,
        ),
        source: g.raciSource(entry.activityName),
      };
    case "subtask":
      return {
        text: g.subtask(entry.subtaskTitle, entry.activityName, entry.expectedOutput),
        source: g.subtaskSource(entry.activityName),
      };
    case "flow-step":
      return {
        text: g.flowStep(
          entry.stepTitle,
          STRINGS.activityEditor.flowStepKinds[entry.stepKind],
          entry.activityName,
        ),
        source: g.flowStepSource(entry.activityName),
      };
    case "handoff":
      return {
        text: g.handoff(entry.fromActivityName, entry.toActivityName),
        source: g.handoffSource,
      };
    case "output":
      return {
        text: g.output(entry.line, entry.activityName),
        source: g.outputSource(entry.activityName),
      };
  }
}

/**
 * Central Role Documentation (M13) plus the minimal central SOP list.
 * A role is edited once here; activities/subtasks/flow steps reference
 * it. Related activities, inputs/outputs, and handoffs are derived.
 */
export function RolesTab({
  state,
  fiveSState,
  selectedRoleId,
  onSelectRole,
  update,
  onOpenActivity,
  onDeleteSop,
}: {
  state: AppState;
  fiveSState: FiveSState;
  selectedRoleId: string | null;
  onSelectRole: (roleId: string | null) => void;
  update: (p: Partial<AppState>, successMessage?: string) => boolean;
  onOpenActivity: (activityId: string) => void;
  onDeleteSop: (sopId: string) => void;
}) {
  const [newSopTitle, setNewSopTitle] = useState("");
  const [pendingSopDelete, setPendingSopDelete] = useState<Sop | null>(null);
  const role = state.roles.find((item) => item.id === selectedRoleId) ?? state.roles[0] ?? null;

  const patchRole = (patch: Partial<Role>) => {
    if (!role) return;
    update({
      roles: state.roles.map((item) => (item.id === role.id ? { ...item, ...patch } : item)),
    });
  };
  const toggleLink = (field: "kpiIds" | "sopIds", id: string) => {
    if (!role) return;
    patchRole({
      [field]: role[field].includes(id)
        ? role[field].filter((item) => item !== id)
        : [...role[field], id],
    });
  };
  const patchSop = (sopId: string, patch: Partial<Sop>) =>
    update({ sops: state.sops.map((sop) => (sop.id === sopId ? { ...sop, ...patch } : sop)) });

  const generated = role ? generateRoleDescription(state, role.id) : [];
  const links = role ? roleActivityLinks(state, role.id) : [];
  const io = role ? roleInputsOutputs(state, role.id) : { inputs: [], outputs: [] };
  const handoffs = role ? roleHandoffs(state, role.id) : [];
  const reports = role ? directReports(state, role.id) : [];
  const sopImpact = pendingSopDelete
    ? deleteSop({ planner: state, fiveS: fiveSState }, pendingSopDelete.id).impact
    : null;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Users2 aria-hidden="true" className="h-4 w-4 text-primary" />
            {STRINGS.roles.title}
          </CardTitle>
          <CardDescription>{STRINGS.roles.description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {state.roles.length === 0 || !role ? (
            <p className="text-sm text-muted-foreground">{STRINGS.roles.noRoles}</p>
          ) : (
            <>
              <div
                className="flex flex-wrap gap-2"
                role="group"
                aria-label={STRINGS.roles.selectRole}
              >
                {state.roles.map((item) => (
                  <Button
                    key={item.id}
                    variant={item.id === role.id ? "default" : "outline"}
                    className="min-h-11"
                    aria-pressed={item.id === role.id}
                    onClick={() => onSelectRole(item.id)}
                  >
                    {item.name}
                  </Button>
                ))}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="role-name">{STRINGS.roles.name}</Label>
                  <Input
                    id="role-name"
                    value={role.name}
                    onChange={(e) => patchRole({ name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="role-summary">{STRINGS.roles.summary}</Label>
                  <Input
                    id="role-summary"
                    value={role.summary}
                    onChange={(e) => patchRole({ summary: e.target.value })}
                  />
                </div>
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="role-purpose">{STRINGS.roles.purpose}</Label>
                  <Textarea
                    id="role-purpose"
                    rows={DOCUMENTATION_LAYOUT.shortRows}
                    value={role.purpose}
                    placeholder={STRINGS.roles.purposePlaceholder}
                    onChange={(e) => patchRole({ purpose: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="role-responsibilities">{STRINGS.roles.responsibilities}</Label>
                  <Textarea
                    id="role-responsibilities"
                    rows={DOCUMENTATION_LAYOUT.longRows}
                    value={role.responsibilities}
                    placeholder={STRINGS.roles.responsibilitiesPlaceholder}
                    onChange={(e) => patchRole({ responsibilities: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="role-skills">{STRINGS.roles.skills}</Label>
                  <Textarea
                    id="role-skills"
                    rows={DOCUMENTATION_LAYOUT.longRows}
                    value={role.skills}
                    placeholder={STRINGS.roles.skillsPlaceholder}
                    onChange={(e) => patchRole({ skills: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="role-authority">{STRINGS.roles.authority}</Label>
                  <Textarea
                    id="role-authority"
                    rows={DOCUMENTATION_LAYOUT.shortRows}
                    value={role.authority}
                    placeholder={STRINGS.roles.authorityPlaceholder}
                    onChange={(e) => patchRole({ authority: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="role-reports-to">{STRINGS.roles.reportsTo}</Label>
                  <select
                    id="role-reports-to"
                    value={role.reportsToRoleId ?? ""}
                    onChange={(e) => patchRole({ reportsToRoleId: e.target.value || null })}
                    className="h-11 w-full rounded-md border border-input bg-background px-3 text-sm"
                  >
                    <option value="">{STRINGS.roles.reportsToNone}</option>
                    {state.roles
                      .filter((item) => item.id !== role.id)
                      .map((item) => (
                        <option
                          key={item.id}
                          value={item.id}
                          disabled={reportingCreatesCycle(state, role.id, item.id)}
                        >
                          {item.name}
                        </option>
                      ))}
                  </select>
                  {reports.length > 0 && (
                    <p className="text-xs text-muted-foreground">
                      {STRINGS.roles.directReports}: {reports.map((item) => item.name).join(", ")}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <section aria-label={STRINGS.roles.relatedActivities} className="space-y-2">
                  <h3 className="text-sm font-semibold">{STRINGS.roles.relatedActivities}</h3>
                  {links.length === 0 && (
                    <p className="text-xs text-muted-foreground">
                      {STRINGS.roles.noRelatedActivities}
                    </p>
                  )}
                  {links.map((link) => (
                    <button
                      key={link.activity.id}
                      type="button"
                      onClick={() => onOpenActivity(link.activity.id)}
                      aria-label={STRINGS.roles.openActivity(link.activity.name)}
                      className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-border px-3 py-2 text-left text-sm transition hover:bg-accent/50"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{link.activity.name}</span>
                        {(link.subtasksOwned > 0 || link.flowStepsOwned > 0) && (
                          <span className="block text-xs text-muted-foreground">
                            {STRINGS.roles.activityLinkDetail(
                              link.subtasksOwned,
                              link.flowStepsOwned,
                            )}
                          </span>
                        )}
                      </span>
                      {link.responsibility && (
                        <Badge
                          variant="secondary"
                          className={cn(
                            "border-0 text-[10px]",
                            RESPONSIBILITY_META[link.responsibility].tone,
                          )}
                        >
                          {RESPONSIBILITY_META[link.responsibility].label}
                        </Badge>
                      )}
                      <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                    </button>
                  ))}
                </section>

                <div className="space-y-4">
                  <section aria-label={STRINGS.roles.handoffsTitle} className="space-y-2">
                    <h3 className="text-sm font-semibold">{STRINGS.roles.handoffsTitle}</h3>
                    {handoffs.length === 0 && (
                      <p className="text-xs text-muted-foreground">{STRINGS.roles.noHandoffs}</p>
                    )}
                    {handoffs.map((handoff, index) => (
                      <p key={index} className="text-sm">
                        {STRINGS.roles.handoffLine(
                          handoff.fromActivity.name,
                          handoff.toActivity.name,
                        )}
                        {handoff.step?.title.trim() && (
                          <span className="text-xs text-muted-foreground">
                            {" "}
                            ({handoff.step.title.trim()})
                          </span>
                        )}
                      </p>
                    ))}
                  </section>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <section aria-label={STRINGS.roles.inputsTitle} className="space-y-1">
                      <h3 className="text-sm font-semibold">{STRINGS.roles.inputsTitle}</h3>
                      {io.inputs.length === 0 && (
                        <p className="text-xs text-muted-foreground">{STRINGS.roles.noInputs}</p>
                      )}
                      {io.inputs.map((entry, index) => (
                        <p key={index} className="text-sm">
                          {entry.line}{" "}
                          <span className="text-xs text-muted-foreground">
                            {STRINGS.roles.sourceActivity(entry.activity.name)}
                          </span>
                        </p>
                      ))}
                    </section>
                    <section aria-label={STRINGS.roles.outputsTitle} className="space-y-1">
                      <h3 className="text-sm font-semibold">{STRINGS.roles.outputsTitle}</h3>
                      {io.outputs.length === 0 && (
                        <p className="text-xs text-muted-foreground">{STRINGS.roles.noOutputs}</p>
                      )}
                      {io.outputs.map((entry, index) => (
                        <p key={index} className="text-sm">
                          {entry.line}{" "}
                          <span className="text-xs text-muted-foreground">
                            {STRINGS.roles.sourceActivity(entry.activity.name)}
                          </span>
                        </p>
                      ))}
                    </section>
                  </div>
                </div>
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <fieldset className="space-y-1.5">
                  <legend className="text-sm font-semibold">{STRINGS.roles.kpisTitle}</legend>
                  {state.kpis.length === 0 && (
                    <p className="text-xs text-muted-foreground">{STRINGS.roles.noKpis}</p>
                  )}
                  {state.kpis.map((kpi) => (
                    <label
                      key={kpi.id}
                      className="flex min-h-9 cursor-pointer items-center gap-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        className="h-4 w-4 shrink-0 accent-primary"
                        checked={role.kpiIds.includes(kpi.id)}
                        onChange={() => toggleLink("kpiIds", kpi.id)}
                        aria-label={STRINGS.roles.linkKpi(kpi.name)}
                      />
                      <span>
                        {kpi.name}
                        {kpi.target && (
                          <span className="text-xs text-muted-foreground">
                            {" "}
                            ({kpi.target} {kpi.unit})
                          </span>
                        )}
                      </span>
                    </label>
                  ))}
                </fieldset>
                <fieldset className="space-y-1.5">
                  <legend className="text-sm font-semibold">{STRINGS.roles.sopsTitle}</legend>
                  {state.sops.length === 0 && (
                    <p className="text-xs text-muted-foreground">{STRINGS.roles.noSops}</p>
                  )}
                  {state.sops.map((sop) => (
                    <label
                      key={sop.id}
                      className="flex min-h-9 cursor-pointer items-center gap-2 text-sm"
                    >
                      <input
                        type="checkbox"
                        className="h-4 w-4 shrink-0 accent-primary"
                        checked={role.sopIds.includes(sop.id)}
                        onChange={() => toggleLink("sopIds", sop.id)}
                        aria-label={STRINGS.roles.linkSop(sop.title)}
                      />
                      <span>{sop.title}</span>
                    </label>
                  ))}
                </fieldset>
              </div>

              <section aria-label={STRINGS.roles.generatedTitle} className="space-y-2">
                <h3 className="text-sm font-semibold">{STRINGS.roles.generatedTitle}</h3>
                <p className="text-xs text-muted-foreground">
                  {STRINGS.roles.generatedDescription}
                </p>
                {generated.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{STRINGS.roles.generatedEmpty}</p>
                ) : (
                  <ul className="space-y-1.5">
                    {generated.map((entry, index) => {
                      const line = generatedLine(entry);
                      return (
                        <li key={index} className="rounded-lg border border-border px-3 py-2">
                          <p className="text-sm">{line.text}</p>
                          <p className="text-xs text-muted-foreground">{line.source}</p>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <Button
                  variant="outline"
                  className="min-h-11"
                  disabled={generated.length === 0}
                  onClick={() =>
                    patchRole({
                      manualDescription: generated
                        .map((entry) => generatedLine(entry).text)
                        .join("\n"),
                    })
                  }
                >
                  {STRINGS.roles.useGenerated}
                </Button>
              </section>

              <div className="space-y-2">
                <Label htmlFor="role-manual-description">{STRINGS.roles.manualTitle}</Label>
                <p className="text-xs text-muted-foreground">{STRINGS.roles.manualDescription}</p>
                <Textarea
                  id="role-manual-description"
                  rows={DOCUMENTATION_LAYOUT.longRows}
                  value={role.manualDescription}
                  placeholder={STRINGS.roles.manualPlaceholder}
                  onChange={(e) => patchRole({ manualDescription: e.target.value })}
                />
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BookOpenText aria-hidden="true" className="h-4 w-4 text-primary" />
            {STRINGS.sops.title}
          </CardTitle>
          <CardDescription>{STRINGS.sops.description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {state.sops.length === 0 && (
            <p className="text-sm text-muted-foreground">{STRINGS.sops.noSops}</p>
          )}
          {state.sops.map((sop) => (
            <div key={sop.id} className="space-y-3 rounded-xl border border-border p-4">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1 space-y-2">
                  <Label htmlFor={`sop-title-${sop.id}`}>{STRINGS.sops.titleLabel}</Label>
                  <Input
                    id={`sop-title-${sop.id}`}
                    value={sop.title}
                    onChange={(e) => patchSop(sop.id, { title: e.target.value })}
                  />
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="mt-6 min-h-11 min-w-11 text-destructive hover:text-destructive"
                  aria-label={STRINGS.sops.deleteConfirm}
                  onClick={() => setPendingSopDelete(sop)}
                >
                  <Trash2 aria-hidden="true" className="h-4 w-4" />
                </Button>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor={`sop-purpose-${sop.id}`}>{STRINGS.sops.purpose}</Label>
                  <Textarea
                    id={`sop-purpose-${sop.id}`}
                    rows={DOCUMENTATION_LAYOUT.shortRows}
                    value={sop.purpose}
                    placeholder={STRINGS.sops.purposePlaceholder}
                    onChange={(e) => patchSop(sop.id, { purpose: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`sop-steps-${sop.id}`}>{STRINGS.sops.steps}</Label>
                  <Textarea
                    id={`sop-steps-${sop.id}`}
                    rows={DOCUMENTATION_LAYOUT.shortRows}
                    value={sop.steps}
                    placeholder={STRINGS.sops.stepsPlaceholder}
                    onChange={(e) => patchSop(sop.id, { steps: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor={`sop-review-${sop.id}`}>{STRINGS.sops.reviewDate}</Label>
                  <Input
                    id={`sop-review-${sop.id}`}
                    type="date"
                    value={sop.reviewDate}
                    onChange={(e) => patchSop(sop.id, { reviewDate: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`sop-owner-${sop.id}`}>{STRINGS.sops.ownerRole}</Label>
                  <select
                    id={`sop-owner-${sop.id}`}
                    className="min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    value={sop.ownerRoleId ?? ""}
                    onChange={(e) => patchSop(sop.id, { ownerRoleId: e.target.value || null })}
                  >
                    <option value="">{STRINGS.sops.noOwnerRole}</option>
                    {state.roles.map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                {STRINGS.sops.linkedActivities(activitiesForSop(state, sop.id).length)} ·{" "}
                {STRINGS.sops.linkedRoles(rolesForSop(state, sop.id).length)}
              </p>
            </div>
          ))}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={newSopTitle}
              placeholder={STRINGS.sops.titlePlaceholder}
              aria-label={STRINGS.sops.titleLabel}
              onChange={(e) => setNewSopTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && newSopTitle.trim()) {
                  update(
                    { sops: [...state.sops, createSop(uid(), newSopTitle.trim())] },
                    STRINGS.feedback.sopAdded,
                  );
                  setNewSopTitle("");
                }
              }}
            />
            <Button
              className="min-h-11 shrink-0"
              disabled={!newSopTitle.trim()}
              onClick={() => {
                update(
                  { sops: [...state.sops, createSop(uid(), newSopTitle.trim())] },
                  STRINGS.feedback.sopAdded,
                );
                setNewSopTitle("");
              }}
            >
              <Plus aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" /> {STRINGS.sops.add}
            </Button>
          </div>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={pendingSopDelete !== null}
        onOpenChange={(open) => !open && setPendingSopDelete(null)}
        title={STRINGS.sops.deleteTitle}
        description={[
          pendingSopDelete ? STRINGS.sops.deleteDescription(pendingSopDelete.title) : "",
          sopImpact && sopImpact.sopLinksRemoved > 0
            ? STRINGS.deletionImpact.sopLinksRemoved(sopImpact.sopLinksRemoved)
            : null,
        ]
          .filter((line): line is string => Boolean(line))
          .join("\n")}
        confirmLabel={STRINGS.sops.deleteConfirm}
        cancelLabel={STRINGS.common.cancel}
        onConfirm={() => {
          if (pendingSopDelete) onDeleteSop(pendingSopDelete.id);
          setPendingSopDelete(null);
        }}
      />
    </div>
  );
}
