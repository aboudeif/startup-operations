import { useEffect, useState } from "react";
import { ArrowDownToLine, ArrowRightLeft, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { TaskList } from "./task-list";
import type { FiveSSectionMeta, FiveSTask } from "../../five-s-types";

interface SectionCardProps {
  section: FiveSSectionMeta;
  tasks: FiveSTask[];
  activityOptions: Array<{ id: string; name: string }>;
  onAdd: (activityId: string) => void;
  onToggle: (taskId: string, completed: boolean) => void;
  onUpdate: (taskId: string, title: string) => void;
  onDelete: (taskId: string) => void;
  onDropTask: () => void;
  onDragStart: (taskId: string) => void;
}

export function SectionCard({
  section,
  tasks,
  activityOptions,
  onAdd,
  onToggle,
  onUpdate,
  onDelete,
  onDropTask,
  onDragStart,
}: SectionCardProps) {
  const [selectedActivityId, setSelectedActivityId] = useState("");
  const completed = tasks.filter((task) => task.completed).length;
  const progress = tasks.length ? (completed / tasks.length) * 100 : 0;

  useEffect(() => {
    if (selectedActivityId && !activityOptions.some((activity) => activity.id === selectedActivityId)) {
      setSelectedActivityId("");
    }
  }, [activityOptions, selectedActivityId]);

  return (
    <Card
      className={cn(
        "flex h-full min-h-[34rem] flex-col overflow-hidden border-border/80 bg-card/95 backdrop-blur-sm",
        section.accentClass,
      )}
      onDragOver={(event) => event.preventDefault()}
      onDrop={onDropTask}
    >
      <CardHeader className="border-b border-border/70 pb-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-border/70 bg-background/85 text-primary shadow-[var(--shadow-soft)]">
                <section.icon className="h-4 w-4" />
              </div>
              <CardTitle className="text-base">{section.title}</CardTitle>
            </div>
            <CardDescription className="mt-2 text-xs">{section.subtitle}</CardDescription>
          </div>
          <div className="rounded-full border border-border/70 bg-background/85 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
            {completed}/{tasks.length || 0}
          </div>
        </div>

        <div className="space-y-2 pt-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Section progress</span>
            <span>{Math.round(progress)}%</span>
          </div>
          <Progress value={progress} className="h-2" />
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-4 p-4">
        <div className="rounded-xl border border-border/70 bg-background/70 px-3 py-2 text-[11px] text-muted-foreground">
          Add tasks manually, but choose them from Planner activities.
        </div>

        <div className="flex items-center gap-2">
          <Select value={selectedActivityId} onValueChange={setSelectedActivityId}>
            <SelectTrigger className="bg-background/80">
              <SelectValue placeholder="Choose a planner activity" />
            </SelectTrigger>
            <SelectContent>
              {activityOptions.map((activity) => (
                <SelectItem key={activity.id} value={activity.id}>
                  {activity.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="icon"
            onClick={() => {
              if (!selectedActivityId) return;
              onAdd(selectedActivityId);
              setSelectedActivityId("");
            }}
            aria-label={`Add task to ${section.title}`}
            disabled={!selectedActivityId || activityOptions.length === 0}
          >
            <Plus className="h-4 w-4" />
          </Button>
        </div>

        <div className="rounded-xl border border-dashed border-border/70 bg-muted/20 px-3 py-2 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-2 font-medium text-foreground">
            <ArrowRightLeft className="h-3.5 w-3.5" />
            Move tasks between steps
          </div>
          <div className="mt-1 flex items-center gap-1">
            <ArrowDownToLine className="h-3.5 w-3.5" />
            Drag a task here to reclassify it in the 5S flow.
          </div>
        </div>

        <TaskList
          tasks={tasks}
          emptyTitle={`No ${section.title.toLowerCase()} tasks yet`}
          emptyDescription="Pick an activity from Planner, or drag items in from other 5S steps."
          onToggle={onToggle}
          onUpdate={onUpdate}
          onDelete={onDelete}
          onDragStart={onDragStart}
        />
      </CardContent>
    </Card>
  );
}
