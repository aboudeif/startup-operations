import { ClipboardList } from "lucide-react";
import { TaskItem } from "./task-item";
import { EmptyState } from "../shared";
import type { FiveSTask } from "../../five-s-types";
import type { Role } from "../../types";

interface TaskListProps {
  tasks: FiveSTask[];
  roles: Role[];
  emptyTitle: string;
  emptyDescription: string;
  onToggle: (taskId: string, completed: boolean) => void;
  onUpdate: (taskId: string, patch: Partial<FiveSTask>) => void;
  onDelete: (taskId: string) => void;
  onDragStart: (taskId: string) => void;
}

export function TaskList({
  tasks,
  roles,
  emptyTitle,
  emptyDescription,
  onToggle,
  onUpdate,
  onDelete,
  onDragStart,
}: TaskListProps) {
  if (tasks.length === 0) {
    return (
      <EmptyState
        icon={<ClipboardList className="h-7 w-7" />}
        title={emptyTitle}
        description={emptyDescription}
      />
    );
  }

  return (
    <div className="space-y-2">
      {tasks.map((task) => (
        <TaskItem
          key={task.id}
          task={task}
          roles={roles}
          onToggle={onToggle}
          onUpdate={onUpdate}
          onDelete={onDelete}
          onDragStart={onDragStart}
        />
      ))}
    </div>
  );
}
