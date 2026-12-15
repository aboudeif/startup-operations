import { useState, type DragEvent } from "react";
import {
  CalendarDays,
  CheckCircle2,
  GripVertical,
  Pencil,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { STRINGS } from "../../../../config/i18n-en";
import { FIVE_S_PRIORITIES, type FiveSPriority, type FiveSTask } from "../../five-s-types";
import type { Role } from "../../types";
import { ConfirmDialog } from "../confirm-dialog";

const PRIORITY_TONES: Record<FiveSPriority, string> = {
  low: "bg-muted text-muted-foreground",
  medium: "bg-primary/10 text-primary",
  high: "bg-destructive/10 text-destructive",
};

const selectClassName = "h-8 w-full rounded-md border border-input bg-background px-2 text-xs";

interface TaskItemProps {
  task: FiveSTask;
  roles: Role[];
  onToggle: (taskId: string, completed: boolean) => void;
  onUpdate: (taskId: string, patch: Partial<FiveSTask>) => void;
  onDelete: (taskId: string) => void;
  onDragStart: (taskId: string) => void;
}

export function TaskItem({
  task,
  roles,
  onToggle,
  onUpdate,
  onDelete,
  onDragStart,
}: TaskItemProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [draft, setDraft] = useState(task.title);
  const [draftOwner, setDraftOwner] = useState(task.ownerRoleId ?? "");
  const [draftPriority, setDraftPriority] = useState<FiveSPriority>(task.priority);
  const [draftDueDate, setDraftDueDate] = useState(task.dueDate ?? "");

  const ownerName = roles.find((role) => role.id === task.ownerRoleId)?.name;

  const startEditing = () => {
    setDraft(task.title);
    setDraftOwner(task.ownerRoleId ?? "");
    setDraftPriority(task.priority);
    setDraftDueDate(task.dueDate ?? "");
    setIsEditing(true);
  };

  const submit = () => {
    const title = draft.trim();
    if (!title) return;
    onUpdate(task.id, {
      title,
      ownerRoleId: draftOwner || null,
      priority: draftPriority,
      dueDate: draftDueDate || null,
    });
    setIsEditing(false);
  };

  return (
    <div
      draggable={!isEditing}
      onDragStart={(event: DragEvent<HTMLDivElement>) => {
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", task.id);
        onDragStart(task.id);
      }}
      className={cn(
        "group rounded-xl border border-border/80 bg-background/90 p-3 transition",
        task.completed && "border-[--success]/30 bg-[--success]/8",
      )}
    >
      <div className="flex items-start gap-3">
        <button
          type="button"
          className="mt-0.5 cursor-grab text-muted-foreground transition hover:text-foreground"
          aria-label="Drag task"
        >
          <GripVertical className="h-4 w-4" />
        </button>

        <Checkbox
          checked={task.completed}
          onCheckedChange={(checked) => onToggle(task.id, Boolean(checked))}
          aria-label={`Mark ${task.title} as completed`}
          className={cn(task.completed && "border-[--success] data-[state=checked]:bg-[--success]")}
        />

        <div className="min-w-0 flex-1">
          {isEditing ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Input
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") submit();
                    if (event.key === "Escape") setIsEditing(false);
                  }}
                  autoFocus
                  aria-label="Task title"
                  className="h-8 text-xs"
                />
                <Button
                  size="icon"
                  variant="secondary"
                  className="h-8 w-8 shrink-0"
                  onClick={submit}
                  disabled={!draft.trim()}
                  aria-label="Save task"
                >
                  <CheckCircle2 className="h-4 w-4" />
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 shrink-0"
                  onClick={() => setIsEditing(false)}
                  aria-label="Cancel editing"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <Label className="text-[10px]">{STRINGS.fiveS.owner}</Label>
                  <select
                    value={draftOwner}
                    onChange={(event) => setDraftOwner(event.target.value)}
                    className={selectClassName}
                    aria-label={STRINGS.fiveS.owner}
                  >
                    <option value="">{STRINGS.fiveS.unassigned}</option>
                    {roles.map((role) => (
                      <option key={role.id} value={role.id}>
                        {role.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label className="text-[10px]">{STRINGS.fiveS.priority}</Label>
                  <select
                    value={draftPriority}
                    onChange={(event) => setDraftPriority(event.target.value as FiveSPriority)}
                    className={selectClassName}
                    aria-label={STRINGS.fiveS.priority}
                  >
                    {FIVE_S_PRIORITIES.map((priority) => (
                      <option key={priority} value={priority}>
                        {STRINGS.fiveS.priorities[priority]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2 space-y-1">
                  <Label className="text-[10px]">{STRINGS.fiveS.dueDate}</Label>
                  <Input
                    type="date"
                    value={draftDueDate}
                    onChange={(event) => setDraftDueDate(event.target.value)}
                    aria-label={STRINGS.fiveS.dueDate}
                    className="h-8 text-xs"
                  />
                </div>
              </div>
            </div>
          ) : (
            <>
              <p
                className={cn(
                  "text-sm font-medium text-foreground",
                  task.completed && "text-muted-foreground line-through",
                )}
              >
                {task.title}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {task.completed ? "Completed and ready to sustain." : "Active improvement item."}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge
                  variant="secondary"
                  className={cn("border-0 text-[10px]", PRIORITY_TONES[task.priority])}
                >
                  {STRINGS.fiveS.priorities[task.priority]}
                </Badge>
                {ownerName && (
                  <Badge variant="secondary" className="border-0 bg-secondary text-[10px]">
                    <UserRound className="mr-1 h-3 w-3" />
                    {ownerName}
                  </Badge>
                )}
                {task.dueDate && (
                  <Badge variant="secondary" className="border-0 bg-secondary text-[10px]">
                    <CalendarDays className="mr-1 h-3 w-3" />
                    {STRINGS.fiveS.due(task.dueDate)}
                  </Badge>
                )}
              </div>
            </>
          )}
        </div>

        {!isEditing && (
          <div className="flex items-center gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              onClick={startEditing}
              aria-label={`Edit ${task.title}`}
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 text-muted-foreground hover:text-destructive"
              onClick={() => setConfirmingDelete(true)}
              aria-label={`Delete ${task.title}`}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmingDelete}
        onOpenChange={setConfirmingDelete}
        title={STRINGS.deleteFiveSTask.title}
        description={STRINGS.deleteFiveSTask.description(task.title)}
        confirmLabel={STRINGS.deleteFiveSTask.confirm}
        cancelLabel={STRINGS.deleteFiveSTask.cancel}
        onConfirm={() => onDelete(task.id)}
      />
    </div>
  );
}
