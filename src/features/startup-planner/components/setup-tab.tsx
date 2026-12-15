import { useState } from "react";
import { Plus, Trash2, UserRoundCog } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { STRINGS } from "../../../config/i18n-en";
import { ALL_PILLARS, PALETTE } from "../constants";
import { ConfirmDialog } from "./confirm-dialog";
import { uid } from "../helpers";
import type { AppState } from "../types";

export function SetupTab({
  state,
  update,
}: {
  state: AppState;
  update: (p: Partial<AppState>) => void;
}) {
  const [stageName, setStageName] = useState("");
  const [color, setColor] = useState(PALETTE[0]);
  const [roleName, setRoleName] = useState("");
  const [roleSummary, setRoleSummary] = useState("");
  const [pendingDelete, setPendingDelete] = useState<{
    kind: "lane" | "role";
    id: string;
    name: string;
  } | null>(null);

  const addType = () => {
    if (!stageName.trim()) return;
    update({ types: [...state.types, { id: uid(), name: stageName.trim(), color }] });
    setStageName("");
    toast.success("Stage added");
  };

  const removeType = (id: string) => {
    update({
      types: state.types.filter((t) => t.id !== id),
      activities: state.activities.filter((a) => a.typeId !== id),
    });
  };

  const addRole = () => {
    if (!roleName.trim()) return;
    update({
      roles: [
        ...state.roles,
        {
          id: uid(),
          name: roleName.trim(),
          summary: roleSummary.trim(),
        },
      ],
    });
    setRoleName("");
    setRoleSummary("");
    toast.success("Role added");
  };

  const removeRole = (id: string) => {
    update({
      roles: state.roles.filter((role) => role.id !== id),
      activities: state.activities.map((activity) => ({
        ...activity,
        roles: activity.roles.filter((assignment) => assignment.roleId !== id),
        subtasks: activity.subtasks.map((subtask) => ({
          ...subtask,
          ownerRoleId: subtask.ownerRoleId === id ? null : subtask.ownerRoleId,
        })),
      })),
    });
  };

  const togglePillar = (pillarLabel: string) => {
    const has = state.pillars.includes(pillarLabel);
    update({
      pillars: has
        ? state.pillars.filter((item) => item !== pillarLabel)
        : [...state.pillars, pillarLabel],
    });
  };

  return (
    <>
      <div className="grid gap-6 xl:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Operating Lanes</CardTitle>
            <CardDescription>
              Define the major business lanes that organize your startup.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-3">
              <Input
                value={stageName}
                onChange={(e) => setStageName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addType()}
                placeholder="e.g. Finance & Operations"
              />
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-1 flex-wrap items-center gap-1 rounded-md border border-border p-1">
                  {PALETTE.map((tone) => (
                    <button
                      key={tone}
                      onClick={() => setColor(tone)}
                      className={cn(
                        "h-5 w-5 rounded-full border-2 transition",
                        color === tone ? "scale-110 border-foreground" : "border-transparent",
                      )}
                      style={{ background: tone }}
                      aria-label={`Color ${tone}`}
                    />
                  ))}
                </div>
                <Button onClick={addType} disabled={!stageName.trim()} className="w-full sm:w-auto">
                  <Plus className="mr-1.5 h-4 w-4" />
                  Add lane
                </Button>
              </div>
            </div>

            <Separator />

            <div className="space-y-2">
              {state.types.map((type) => (
                <div
                  key={type.id}
                  className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3"
                >
                  <span className="h-3 w-3 rounded-full" style={{ background: type.color }} />
                  <span className="min-w-0 flex-1 text-sm">{type.name}</span>
                  <span className="w-full text-xs text-muted-foreground sm:w-auto">
                    {state.activities.filter((activity) => activity.typeId === type.id).length}{" "}
                    activities
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove lane ${type.name}`}
                    onClick={() => setPendingDelete({ kind: "lane", id: type.id, name: type.name })}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-destructive" />
                  </Button>
                </div>
              ))}
              {state.types.length === 0 && (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  No stages yet. Add your first one above.
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Roles & Handoff</CardTitle>
            <CardDescription>
              Create roles so each activity can be assigned and transferred clearly.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Input
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addRole()}
                placeholder="e.g. Customer Success Lead"
              />
              <Textarea
                value={roleSummary}
                onChange={(e) => setRoleSummary(e.target.value)}
                rows={2}
                placeholder="What this role owns or protects in the business"
              />
              <Button onClick={addRole} disabled={!roleName.trim()} className="w-full">
                <Plus className="mr-1.5 h-3.5 w-3.5" /> Add role
              </Button>
            </div>

            <Separator />

            <div className="space-y-2">
              {state.roles.map((role) => (
                <div key={role.id} className="rounded-lg border border-border p-3">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                      <UserRoundCog className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">{role.name}</span>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Remove role ${role.name}`}
                          onClick={() =>
                            setPendingDelete({ kind: "role", id: role.id, name: role.name })
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {role.summary || "No summary yet."}
                      </p>
                      <p className="mt-2 text-[11px] text-muted-foreground">
                        Used in{" "}
                        {
                          state.activities.filter((activity) =>
                            activity.roles.some((assignment) => assignment.roleId === role.id),
                          ).length
                        }{" "}
                        activities
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Planning Pillars</CardTitle>
            <CardDescription>
              Choose the lenses you want visible while shaping the business.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3">
              {ALL_PILLARS.map((pillar, index) => {
                const on = state.pillars.includes(pillar.label);
                return (
                  <button
                    key={pillar.label}
                    onClick={() => togglePillar(pillar.label)}
                    className={cn(
                      "group relative overflow-hidden rounded-xl border p-3 text-left transition-all",
                      on
                        ? "border-primary bg-primary/[0.08] text-foreground shadow-[var(--shadow-soft)] ring-1 ring-primary/20"
                        : "border-border/80 bg-card hover:-translate-y-0.5 hover:border-primary/40 hover:bg-accent/40",
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={cn(
                          "flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border text-[11px] font-semibold shadow-sm transition-colors",
                          on
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background text-muted-foreground group-hover:border-primary/40 group-hover:text-foreground",
                        )}
                      >
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold leading-tight">
                          {pillar.label}
                        </span>
                        <span className="mt-1.5 block text-[11px] leading-relaxed text-muted-foreground">
                          {pillar.description}
                        </span>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              Selected: <span className="font-medium text-foreground">{state.pillars.length}</span>{" "}
              of {ALL_PILLARS.length}
            </p>
          </CardContent>
        </Card>
      </div>

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={pendingDelete?.kind === "role" ? STRINGS.deleteRole.title : STRINGS.deleteLane.title}
        description={
          pendingDelete?.kind === "role"
            ? STRINGS.deleteRole.description(pendingDelete.name)
            : STRINGS.deleteLane.description(pendingDelete?.name ?? "")
        }
        confirmLabel={
          pendingDelete?.kind === "role" ? STRINGS.deleteRole.confirm : STRINGS.deleteLane.confirm
        }
        cancelLabel={STRINGS.deleteLane.cancel}
        onConfirm={() => {
          if (!pendingDelete) return;
          if (pendingDelete.kind === "lane") removeType(pendingDelete.id);
          else removeRole(pendingDelete.id);
          setPendingDelete(null);
        }}
      />
    </>
  );
}
