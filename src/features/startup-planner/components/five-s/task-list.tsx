import { ClipboardList } from "lucide-react";
import { TaskItem } from "./task-item";
import { EmptyState } from "../shared";
import type { FiveSSectionKey, FiveSTask } from "../../five-s-types";
import type { Role } from "../../types";

interface TaskListProps {
  tasks: FiveSTask[];
  section: FiveSSectionKey;
  roles: Role[];
  sourceLabels?: Map<string, string>;
  emptyTitle: string;
  emptyDescription: string;
  onToggle: (taskId: string, completed: boolean) => void;
  onUpdate: (taskId: string, patch: Partial<FiveSTask>) => void;
  onDelete: (taskId: string) => void;
  onDragStart: (taskId: string) => void;
  onMove: (taskId: string, to: FiveSSectionKey) => void;
}

export function TaskList({
  tasks,
  section,
  roles,
  sourceLabels,
  emptyTitle,
  emptyDescription,
  onToggle,
  onUpdate,
  onDelete,
  onDragStart,
  onMove,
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
          section={section}
          roles={roles}
          sourceLabel={sourceLabels?.get(task.id) ?? null}
          onToggle={onToggle}
          onUpdate={onUpdate}
          onDelete={onDelete}
          onDragStart={onDragStart}
          onMove={onMove}
        />
      ))}
    </div>
  );
}
