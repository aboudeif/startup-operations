import { useState, type DragEvent } from "react";
import {
  AlertTriangle,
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
import {
  fiveSDaysOverdue,
  fiveSDueStatus,
  localTodayISO,
  validateFiveSTaskInput,
} from "../../5sService";
import {
  DEFAULT_FIVE_S_PRIORITY,
  FIVE_S_PRIORITIES,
  FIVE_S_SECTION_KEYS,
  type FiveSPriority,
  type FiveSSectionKey,
  type FiveSTask,
} from "../../five-s-types";
import type { Role } from "../../types";
import { ConfirmDialog } from "../confirm-dialog";

const PRIORITY_TONES: Record<FiveSPriority, string> = {
  low: "bg-muted text-muted-foreground",
  medium: "bg-primary/10 text-primary",
  high: "bg-destructive/10 text-destructive",
};

const selectClassName = "h-10 w-full rounded-md border border-input bg-background px-2 text-xs";

interface TaskItemProps {
  task: FiveSTask;
  section: FiveSSectionKey;
  roles: Role[];
  /** Provenance label when created from a planner activity/subtask. */
  sourceLabel?: string | null;
  onToggle: (taskId: string, completed: boolean) => void;
  onUpdate: (taskId: string, patch: Partial<FiveSTask>) => void;
  onDelete: (taskId: string) => void;
  onDragStart: (taskId: string) => void;
  /** Clear the board's dragging state when a drag ends without a drop. */
  onDragEnd: () => void;
  /** Move-To menu alternative to drag & drop (touch/keyboard path). */
  onMove: (taskId: string, to: FiveSSectionKey) => void;
}

export function TaskItem({
  task,
  section,
  roles,
  sourceLabel,
  onToggle,
  onUpdate,
  onDelete,
  onDragStart,
  onDragEnd,
  onMove,
}: TaskItemProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [draft, setDraft] = useState(task.title);
  const [draftOwner, setDraftOwner] = useState(task.ownerRoleId ?? "");
  const [draftPriority, setDraftPriority] = useState<FiveSPriority>(task.priority);
  const [draftDueDate, setDraftDueDate] = useState(task.dueDate ?? "");
  const [editError, setEditError] = useState<string | null>(null);
  const today = localTodayISO();
  const dueStatus = fiveSDueStatus(task, today);

  const ownerName = roles.find((role) => role.id === task.ownerRoleId)?.name;

  const startEditing = () => {
    setDraft(task.title);
    setDraftOwner(task.ownerRoleId ?? "");
    setDraftPriority(task.priority);
    setDraftDueDate(task.dueDate ?? "");
    setEditError(null);
    setIsEditing(true);
  };

  const submit = () => {
    const errors = validateFiveSTaskInput(
      {
        title: draft,
        dueDate: draftDueDate || null,
        ownerRoleId: draftOwner || null,
        priority: draftPriority,
      },
      new Set(roles.map((role) => role.id)),
    );
    if (errors.length > 0) {
      setEditError(STRINGS.fiveS.validation[errors[0]]);
      return;
    }
    onUpdate(task.id, {
      title: draft.trim(),
      ownerRoleId: draftOwner || null,
      priority: draftPriority,
      dueDate: draftDueDate || null,
    });
    setEditError(null);
    setIsEditing(false);
  };

  return (
    <div
      draggable={!isEditing}
      onDragStart={(event: DragEvent<HTMLDivElement>) => {
        // Dragging starts from the card body / grip, never from an
        // interactive control: grabbing the Move-to select, checkbox,
        // or an action button must operate that control, not start a
        // drag of the whole card.
        if (
          (event.target as HTMLElement).closest(
            "button, select, input, textarea, a, [role='checkbox']",
          )
        ) {
          event.preventDefault();
          return;
        }
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", task.id);
        onDragStart(task.id);
      }}
      onDragEnd={onDragEnd}
      className={cn(
        "group rounded-xl border border-border/80 bg-background/90 p-3 transition",
        !isEditing && "cursor-grab active:cursor-grabbing",
        task.completed && "border-[--success]/30 bg-[--success]/8",
      )}
    >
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
              aria-label={STRINGS.fiveS.taskTitle}
              className="h-10 min-w-0 text-sm"
            />
            <Button
              size="icon"
              variant="secondary"
              className="min-h-10 min-w-10 shrink-0"
              onClick={submit}
              aria-label={STRINGS.fiveS.saveTask}
            >
              <CheckCircle2 className="h-4 w-4" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="min-h-10 min-w-10 shrink-0"
              onClick={() => setIsEditing(false)}
              aria-label={STRINGS.fiveS.cancelEditing}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label className="text-[10px]" htmlFor={`five-s-edit-owner-${task.id}`}>
                {STRINGS.fiveS.owner}
              </Label>
              <select
                id={`five-s-edit-owner-${task.id}`}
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
              <Label className="text-[10px]" htmlFor={`five-s-edit-priority-${task.id}`}>
                {STRINGS.fiveS.priority}
              </Label>
              <select
                id={`five-s-edit-priority-${task.id}`}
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
              <Label className="text-[10px]" htmlFor={`five-s-edit-due-${task.id}`}>
                {STRINGS.fiveS.dueDate}
              </Label>
              <Input
                id={`five-s-edit-due-${task.id}`}
                type="date"
                value={draftDueDate}
                onChange={(event) => setDraftDueDate(event.target.value)}
                aria-label={STRINGS.fiveS.dueDate}
                className="h-10 text-sm"
              />
            </div>
          </div>
          {editError && (
            <p role="alert" className="text-[11px] font-medium text-destructive">
              {editError}
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="flex items-start gap-2">
            {/* Decorative grip: the whole card drags, and Move to is the
                keyboard/touch path, so this is not a separate control. */}
            <span aria-hidden="true" className="mt-0.5 shrink-0 text-muted-foreground">
              <GripVertical className="h-4 w-4" />
            </span>

            <Checkbox
              checked={task.completed}
              onCheckedChange={(checked) => onToggle(task.id, Boolean(checked))}
              aria-label={STRINGS.fiveS.markCompleted(task.title)}
              className={cn(
                "mt-0.5 shrink-0",
                task.completed && "border-[--success] data-[state=checked]:bg-[--success]",
              )}
            />

            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  "break-words text-sm font-medium text-foreground",
                  task.completed && "text-muted-foreground line-through",
                )}
              >
                {task.title}
              </p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {task.completed ? STRINGS.fiveS.completedItem : STRINGS.fiveS.activeItem}
              </p>
            </div>

            <div className="flex shrink-0 items-center">
              <Button
                size="icon"
                variant="ghost"
                className="min-h-10 min-w-10"
                onClick={startEditing}
                aria-label={STRINGS.fiveS.editTask(task.title)}
              >
                <Pencil className="h-4 w-4" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="min-h-10 min-w-10 text-muted-foreground hover:text-destructive"
                onClick={() => setConfirmingDelete(true)}
                aria-label={STRINGS.fiveS.deleteTask(task.title)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>

          {/* Meta + Move to share one wrapping row. Default values
              (medium priority, unassigned) get no badge — absence is
              the default, and the editor shows the exact values — so a
              plain task keeps the reference card's compact height. */}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {task.priority !== DEFAULT_FIVE_S_PRIORITY && (
              <Badge
                variant="secondary"
                className={cn("border-0 text-[10px]", PRIORITY_TONES[task.priority])}
              >
                {STRINGS.fiveS.priorityBadge(STRINGS.fiveS.priorities[task.priority])}
              </Badge>
            )}
            {ownerName && (
              <Badge variant="secondary" className="border-0 bg-secondary text-[10px]">
                <UserRound className="mr-1 h-3 w-3" />
                {ownerName}
              </Badge>
            )}
            {dueStatus === "overdue" && (
              <Badge
                variant="secondary"
                className="border-0 bg-destructive/10 text-[10px] text-destructive"
              >
                <AlertTriangle className="mr-1 h-3 w-3" />
                {STRINGS.fiveS.overdue(fiveSDaysOverdue(task, today))}
              </Badge>
            )}
            {dueStatus === "due-today" && (
              <Badge variant="secondary" className="border-0 bg-[--warning]/15 text-[10px]">
                <CalendarDays className="mr-1 h-3 w-3" />
                {STRINGS.fiveS.dueToday}
              </Badge>
            )}
            {task.dueDate && dueStatus !== "overdue" && dueStatus !== "due-today" && (
              <Badge variant="secondary" className="border-0 bg-secondary text-[10px]">
                <CalendarDays className="mr-1 h-3 w-3" />
                {STRINGS.fiveS.due(task.dueDate)}
              </Badge>
            )}
            {task.completed && task.completedAt && (
              <Badge variant="secondary" className="border-0 bg-[--success]/12 text-[10px]">
                <CheckCircle2 className="mr-1 h-3 w-3" />
                {STRINGS.fiveS.completedOn(task.completedAt.slice(0, 10))}
              </Badge>
            )}
            {sourceLabel && (
              <Badge variant="outline" className="text-[10px]">
                {sourceLabel}
              </Badge>
            )}

            <div className="flex min-w-36 flex-1 items-center gap-2">
              <Label
                className="shrink-0 text-[10px] text-muted-foreground"
                htmlFor={`five-s-move-${task.id}`}
              >
                {STRINGS.fiveS.moveTo}
              </Label>
              <select
                id={`five-s-move-${task.id}`}
                value={section}
                onChange={(event) => {
                  const to = event.target.value as FiveSSectionKey;
                  if (to !== section) onMove(task.id, to);
                }}
                className="h-10 min-h-10 min-w-0 flex-1 rounded-md border border-input bg-background px-2 text-xs"
                aria-label={STRINGS.fiveS.moveTaskTo(task.title)}
              >
                {FIVE_S_SECTION_KEYS.map((key) => (
                  <option key={key} value={key}>
                    {STRINGS.fiveS.sections[key]}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </>
      )}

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
