import { ClipboardList } from "lucide-react";
import { TaskItem } from "./task-item";
import { EmptyState } from "../shared";
import { FIVE_S_LAYOUT } from "../../../../config/app-config";
import { STRINGS } from "../../../../config/i18n-en";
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
  onDragEnd: () => void;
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
  onDragEnd,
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
    // A long list scrolls inside its own section instead of stretching
    // the whole board row to the longest column (M10-B). The region is
    // labelled and focusable so keyboard users can scroll it too.
    <div
      role="region"
      aria-label={STRINGS.fiveS.taskListLabel(STRINGS.fiveS.sections[section])}
      tabIndex={0}
      className="space-y-2 overflow-y-auto rounded-xl pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      style={{ maxHeight: FIVE_S_LAYOUT.taskListMaxHeightPx }}
    >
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
          onDragEnd={onDragEnd}
          onMove={onMove}
        />
      ))}
    </div>
  );
}
