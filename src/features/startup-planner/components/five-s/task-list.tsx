import { ClipboardList } from "lucide-react";
import { TaskItem } from "./task-item";
import { EmptyState } from "../shared";
import type { FiveSTask } from "../../five-s-types";

interface TaskListProps {
  tasks: FiveSTask[];
  emptyTitle: string;
  emptyDescription: string;
  onToggle: (taskId: string, completed: boolean) => void;
  onUpdate: (taskId: string, title: string) => void;
  onDelete: (taskId: string) => void;
  onDragStart: (taskId: string) => void;
}

export function TaskList({
  tasks,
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
          onToggle={onToggle}
          onUpdate={onUpdate}
          onDelete={onDelete}
          onDragStart={onDragStart}
        />
      ))}
    </div>
  );
}
