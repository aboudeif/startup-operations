import { useState, type DragEvent } from "react";
import { CheckCircle2, GripVertical, Pencil, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { FiveSTask } from "../../five-s-types";

interface TaskItemProps {
  task: FiveSTask;
  onToggle: (taskId: string, completed: boolean) => void;
  onUpdate: (taskId: string, title: string) => void;
  onDelete: (taskId: string) => void;
  onDragStart: (taskId: string) => void;
}

export function TaskItem({ task, onToggle, onUpdate, onDelete, onDragStart }: TaskItemProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(task.title);

  const submit = () => {
    const title = draft.trim();
    if (!title) return;
    onUpdate(task.id, title);
    setIsEditing(false);
  };

  return (
    <div
      draggable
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
            <div className="flex items-center gap-2">
              <Input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") submit();
                  if (event.key === "Escape") {
                    setDraft(task.title);
                    setIsEditing(false);
                  }
                }}
                autoFocus
                className="h-8 text-xs"
              />
              <Button size="icon" variant="secondary" className="h-8 w-8" onClick={submit}>
                <CheckCircle2 className="h-4 w-4" />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="h-8 w-8"
                onClick={() => {
                  setDraft(task.title);
                  setIsEditing(false);
                }}
              >
                <X className="h-4 w-4" />
              </Button>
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
            </>
          )}
        </div>

        {!isEditing && (
          <div className="flex items-center gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8"
              onClick={() => setIsEditing(true)}
              aria-label={`Edit ${task.title}`}
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 text-muted-foreground hover:text-destructive"
              onClick={() => onDelete(task.id)}
              aria-label={`Delete ${task.title}`}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
