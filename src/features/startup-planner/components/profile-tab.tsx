import { useEffect, useMemo, useRef, useState } from "react";
import { Building2, ImagePlus, LayoutTemplate, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  INDUSTRIES,
  LOGO_LIMITS,
  STARTUP_STAGES,
  type IndustryId,
} from "../../../config/app-config";
import { STRINGS } from "../../../config/i18n-en";
import { uid } from "../helpers";
import {
  applyIndustryTemplate,
  fullTemplateSelection,
  templateForIndustry,
  type TemplateSelection,
} from "../industry-templates";
import type { AppState, StartupProfile } from "../types";

const selectClassName =
  "min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

/**
 * Startup Profile + Industry Templates (M11). The profile is a draft
 * saved explicitly (so half-typed text never autosaves); templates
 * apply immediately but only add the suggestions the user selected.
 */
export function ProfileTab({
  state,
  update,
}: {
  state: AppState;
  update: (patch: Partial<AppState>, successMessage?: string) => boolean;
}) {
  const [draft, setDraft] = useState<StartupProfile>(state.profile);
  const previousProfileRef = useRef(state.profile);
  const dirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(state.profile),
    [draft, state.profile],
  );

  // Adopt external profile changes (template apply, import, startup
  // switch) only when the user has no unsaved edits of their own.
  useEffect(() => {
    const previous = previousProfileRef.current;
    previousProfileRef.current = state.profile;
    setDraft((current) =>
      JSON.stringify(current) === JSON.stringify(previous) ? state.profile : current,
    );
  }, [state.profile]);

  const patchDraft = (patch: Partial<StartupProfile>) =>
    setDraft((current) => ({ ...current, ...patch }));

  const saveProfile = () => {
    update({ profile: { ...draft, name: draft.name.trim() } }, STRINGS.profile.saved);
  };

  const onLogoFile = (file: File) => {
    if (!(LOGO_LIMITS.mimeTypes as readonly string[]).includes(file.type)) {
      toast.error(STRINGS.profile.logoInvalidType);
      return;
    }
    if (file.size > LOGO_LIMITS.maxBytes) {
      toast.error(STRINGS.profile.logoTooLarge);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => patchDraft({ logoDataUrl: String(reader.result) });
    reader.onerror = () => toast.error(STRINGS.profile.logoInvalidType);
    reader.readAsDataURL(file);
  };

  // --- Industry templates -------------------------------------------------
  const [templateId, setTemplateId] = useState<IndustryId>(state.profile.industry || INDUSTRIES[0]);
  const template = templateForIndustry(templateId);
  const [selection, setSelection] = useState<TemplateSelection>(() =>
    fullTemplateSelection(templateForIndustry(state.profile.industry || INDUSTRIES[0])),
  );

  const chooseTemplate = (id: IndustryId) => {
    setTemplateId(id);
    setSelection(fullTemplateSelection(templateForIndustry(id)));
  };

  const toggleSelection = (group: "processes" | "roles" | "activities" | "kpis", name: string) =>
    setSelection((current) => ({
      ...current,
      [group]: current[group].includes(name)
        ? current[group].filter((item) => item !== name)
        : [...current[group], name],
    }));

  const selectedCount =
    selection.processes.length +
    selection.roles.length +
    selection.activities.length +
    selection.kpis.length;

  const applyTemplate = () => {
    if (selectedCount === 0 && !selection.setProfile) {
      toast.error(STRINGS.templates.nothingSelected);
      return;
    }
    const result = applyIndustryTemplate(state, template, selection);
    const message =
      STRINGS.templates.applied(
        result.added.processes,
        result.added.roles,
        result.added.activities,
        result.added.kpis,
      ) + (result.skipped > 0 ? ` ${STRINGS.templates.appliedWithSkipped(result.skipped)}` : "");
    update(
      {
        types: result.state.types,
        roles: result.state.roles,
        activities: result.state.activities,
        kpis: result.state.kpis,
        profile: result.state.profile,
      },
      message,
    );
  };

  const selectionGroup = (
    group: "processes" | "roles" | "activities" | "kpis",
    title: string,
    names: string[],
  ) => (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{title}</legend>
      <div className="space-y-1.5">
        {names.map((name) => (
          <label key={name} className="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 shrink-0 accent-primary"
              checked={selection[group].includes(name)}
              onChange={() => toggleSelection(group, name)}
            />
            <span>{name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Building2 aria-hidden="true" className="h-4 w-4" /> {STRINGS.profile.title}
          </CardTitle>
          <CardDescription>{STRINGS.profile.description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap items-start gap-4">
            {draft.logoDataUrl ? (
              <img
                src={draft.logoDataUrl}
                alt={draft.name || STRINGS.profile.logo}
                className="h-20 w-20 rounded-2xl border border-border object-contain"
              />
            ) : (
              <div
                aria-hidden="true"
                className="flex h-20 w-20 items-center justify-center rounded-2xl border border-dashed border-border text-muted-foreground"
              >
                <Building2 className="h-8 w-8" />
              </div>
            )}
            <div className="space-y-2">
              <Label>{STRINGS.profile.logo}</Label>
              <p className="max-w-md text-xs text-muted-foreground">{STRINGS.profile.logoHelp}</p>
              <div className="flex flex-wrap gap-2">
                <label>
                  <input
                    type="file"
                    accept={LOGO_LIMITS.mimeTypes.join(",")}
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) onLogoFile(file);
                      event.target.value = "";
                    }}
                  />
                  <Button variant="outline" size="sm" asChild className="min-h-11">
                    <span className="cursor-pointer">
                      <ImagePlus aria-hidden="true" className="mr-1.5 h-4 w-4" />
                      {STRINGS.profile.uploadLogo}
                    </span>
                  </Button>
                </label>
                {draft.logoDataUrl && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="min-h-11 cursor-pointer text-destructive hover:text-destructive"
                    onClick={() => patchDraft({ logoDataUrl: null })}
                  >
                    <Trash2 aria-hidden="true" className="mr-1.5 h-4 w-4" />
                    {STRINGS.profile.removeLogo}
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Field id="profile-name" label={STRINGS.profile.name}>
              <Input
                id="profile-name"
                value={draft.name}
                onChange={(event) => patchDraft({ name: event.target.value })}
                placeholder={STRINGS.profile.namePlaceholder}
              />
            </Field>
            <Field id="profile-industry" label={STRINGS.profile.industry}>
              <select
                id="profile-industry"
                className={selectClassName}
                value={draft.industry}
                onChange={(event) =>
                  patchDraft({ industry: event.target.value as StartupProfile["industry"] })
                }
              >
                <option value="">{STRINGS.profile.industryUnset}</option>
                {INDUSTRIES.map((industry) => (
                  <option key={industry} value={industry}>
                    {STRINGS.labels.industries[industry]}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="profile-business-model" label={STRINGS.profile.businessModel}>
              <Input
                id="profile-business-model"
                value={draft.businessModel}
                onChange={(event) => patchDraft({ businessModel: event.target.value })}
                placeholder={STRINGS.profile.businessModelPlaceholder}
              />
            </Field>
            <Field id="profile-stage" label={STRINGS.profile.stage}>
              <select
                id="profile-stage"
                className={selectClassName}
                value={draft.stage}
                onChange={(event) =>
                  patchDraft({ stage: event.target.value as StartupProfile["stage"] })
                }
              >
                <option value="">{STRINGS.profile.stageUnset}</option>
                {STARTUP_STAGES.map((stage) => (
                  <option key={stage} value={stage}>
                    {STRINGS.labels.stages[stage]}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="profile-founding-date" label={STRINGS.profile.foundingDate}>
              <Input
                id="profile-founding-date"
                type="date"
                value={draft.foundingDate}
                onChange={(event) => patchDraft({ foundingDate: event.target.value })}
              />
            </Field>
          </div>

          <Field id="profile-description" label={STRINGS.profile.descriptionLabel}>
            <Textarea
              id="profile-description"
              value={draft.description}
              onChange={(event) => patchDraft({ description: event.target.value })}
              placeholder={STRINGS.profile.descriptionPlaceholder}
              rows={3}
            />
          </Field>
          <div className="grid gap-4 md:grid-cols-2">
            <Field id="profile-vision" label={STRINGS.profile.vision}>
              <Textarea
                id="profile-vision"
                value={draft.vision}
                onChange={(event) => patchDraft({ vision: event.target.value })}
                placeholder={STRINGS.profile.visionPlaceholder}
                rows={2}
              />
            </Field>
            <Field id="profile-mission" label={STRINGS.profile.mission}>
              <Textarea
                id="profile-mission"
                value={draft.mission}
                onChange={(event) => patchDraft({ mission: event.target.value })}
                placeholder={STRINGS.profile.missionPlaceholder}
                rows={2}
              />
            </Field>
          </div>
          <Field id="profile-value-proposition" label={STRINGS.profile.valueProposition}>
            <Textarea
              id="profile-value-proposition"
              value={draft.valueProposition}
              onChange={(event) => patchDraft({ valueProposition: event.target.value })}
              placeholder={STRINGS.profile.valuePropositionPlaceholder}
              rows={2}
            />
          </Field>

          <div className="space-y-3">
            <div>
              <h3 className="text-sm font-medium">{STRINGS.profile.objectives}</h3>
              <p className="text-xs text-muted-foreground">{STRINGS.profile.objectivesHelp}</p>
            </div>
            {draft.objectives.length === 0 && (
              <p className="text-sm text-muted-foreground">{STRINGS.profile.noObjectives}</p>
            )}
            {draft.objectives.map((objective) => (
              <div key={objective.id} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
                <Input
                  aria-label={STRINGS.profile.objectiveTitle}
                  value={objective.title}
                  placeholder={STRINGS.profile.objectiveTitlePlaceholder}
                  onChange={(event) =>
                    patchDraft({
                      objectives: draft.objectives.map((item) =>
                        item.id === objective.id ? { ...item, title: event.target.value } : item,
                      ),
                    })
                  }
                />
                <Input
                  aria-label={STRINGS.profile.objectiveDescriptionPlaceholder}
                  value={objective.description}
                  placeholder={STRINGS.profile.objectiveDescriptionPlaceholder}
                  onChange={(event) =>
                    patchDraft({
                      objectives: draft.objectives.map((item) =>
                        item.id === objective.id
                          ? { ...item, description: event.target.value }
                          : item,
                      ),
                    })
                  }
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="min-h-11 min-w-11 cursor-pointer text-destructive hover:text-destructive"
                  aria-label={STRINGS.profile.removeObjective(objective.title)}
                  onClick={() =>
                    patchDraft({
                      objectives: draft.objectives.filter((item) => item.id !== objective.id),
                    })
                  }
                >
                  <Trash2 aria-hidden="true" className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Button
              variant="outline"
              size="sm"
              className="min-h-11 cursor-pointer"
              onClick={() =>
                patchDraft({
                  objectives: [...draft.objectives, { id: uid(), title: "", description: "" }],
                })
              }
            >
              <Plus aria-hidden="true" className="mr-1.5 h-4 w-4" />
              {STRINGS.profile.addObjective}
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={saveProfile} disabled={!dirty} className="min-h-11 cursor-pointer">
              <Save aria-hidden="true" className="mr-1.5 h-4 w-4" />
              {STRINGS.profile.save}
            </Button>
            {dirty && <p className="text-xs text-muted-foreground">{STRINGS.profile.unsaved}</p>}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <LayoutTemplate aria-hidden="true" className="h-4 w-4" /> {STRINGS.templates.title}
          </CardTitle>
          <CardDescription>{STRINGS.templates.description}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-56 flex-1 space-y-2">
              <Label htmlFor="template-industry">{STRINGS.templates.chooseIndustry}</Label>
              <select
                id="template-industry"
                className={selectClassName}
                value={templateId}
                onChange={(event) => chooseTemplate(event.target.value as IndustryId)}
              >
                {INDUSTRIES.map((industry) => (
                  <option key={industry} value={industry}>
                    {STRINGS.labels.industries[industry]}
                  </option>
                ))}
              </select>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="min-h-11 cursor-pointer"
              onClick={() => setSelection(fullTemplateSelection(template))}
            >
              {STRINGS.templates.selectAll}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="min-h-11 cursor-pointer"
              onClick={() =>
                setSelection({
                  processes: [],
                  roles: [],
                  activities: [],
                  kpis: [],
                  setProfile: selection.setProfile,
                })
              }
            >
              {STRINGS.templates.selectNone}
            </Button>
          </div>

          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-4">
            {selectionGroup("processes", STRINGS.templates.processes, template.processes)}
            {selectionGroup(
              "roles",
              STRINGS.templates.roles,
              template.roles.map((role) => role.name),
            )}
            {selectionGroup(
              "activities",
              STRINGS.templates.activities,
              template.activities.map((activity) => activity.name),
            )}
            {selectionGroup(
              "kpis",
              STRINGS.templates.kpis,
              template.kpis.map((kpi) => kpi.name),
            )}
          </div>

          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 shrink-0 accent-primary"
              checked={selection.setProfile}
              onChange={(event) =>
                setSelection((current) => ({ ...current, setProfile: event.target.checked }))
              }
            />
            <span>{STRINGS.templates.setProfile}</span>
          </label>

          <Button onClick={applyTemplate} className="min-h-11 cursor-pointer">
            <LayoutTemplate aria-hidden="true" className="mr-1.5 h-4 w-4" />
            {STRINGS.templates.apply}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
