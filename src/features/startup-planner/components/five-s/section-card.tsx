import { useEffect, useState } from "react";
import { ArrowRightLeft, ChevronDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { STRINGS } from "../../../../config/i18n-en";
import type { FiveSTaskDraft } from "../../5sService";
import { TaskList } from "./task-list";
import {
  DEFAULT_FIVE_S_PRIORITY,
  FIVE_S_PRIORITIES,
  type FiveSPriority,
  type FiveSSectionKey,
  type FiveSSectionMeta,
  type FiveSTask,
} from "../../five-s-types";
import type { Role } from "../../types";

const selectClassName = "h-10 w-full rounded-md border border-input bg-background/80 px-2 text-xs";

interface SectionCardProps {
  section: FiveSSectionMeta;
  tasks: FiveSTask[];
  roles: Role[];
  activityOptions: Array<{ id: string; name: string }>;
  sourceLabels?: Map<string, string>;
  onAdd: (activityId: string, defaults: FiveSTaskDraft) => void;
  onAddFreeText: (title: string, defaults: FiveSTaskDraft) => void;
  onToggle: (taskId: string, completed: boolean) => void;
  onUpdate: (taskId: string, patch: Partial<FiveSTask>) => void;
  onDelete: (taskId: string) => void;
  onDropTask: () => void;
  onDragStart: (taskId: string) => void;
  onDragEnd: () => void;
  /** True while a task from another section is being dragged. */
  isDropTargetEnabled: boolean;
  onMove: (taskId: string, to: FiveSSectionKey) => void;
}

export function SectionCard({
  section,
  tasks,
  roles,
  activityOptions,
  sourceLabels,
  onAdd,
  onAddFreeText,
  onToggle,
  onUpdate,
  onDelete,
  onDropTask,
  onDragStart,
  onDragEnd,
  isDropTargetEnabled,
  onMove,
}: SectionCardProps) {
  const [isDragOver, setIsDragOver] = useState(false);
  const [selectedActivityId, setSelectedActivityId] = useState("");
  const [freeTextTitle, setFreeTextTitle] = useState("");
  const [defaultOwner, setDefaultOwner] = useState("");
  const [defaultPriority, setDefaultPriority] = useState<FiveSPriority>(DEFAULT_FIVE_S_PRIORITY);
  const [defaultDueDate, setDefaultDueDate] = useState("");
  const taskDefaults: FiveSTaskDraft = {
    ownerRoleId: defaultOwner || null,
    priority: defaultPriority,
    dueDate: defaultDueDate || null,
  };
  // Non-default creation options stay visible on the collapsed summary
  // so a set owner/priority/due date is never hidden state.
  const activeDefaults = [
    roles.find((role) => role.id === defaultOwner)?.name,
    defaultPriority !== DEFAULT_FIVE_S_PRIORITY
      ? STRINGS.fiveS.priorityBadge(STRINGS.fiveS.priorities[defaultPriority])
      : null,
    defaultDueDate ? STRINGS.fiveS.due(defaultDueDate) : null,
  ].filter((part): part is string => Boolean(part));
  const submitFreeText = () => {
    const title = freeTextTitle.trim();
    if (!title) return;
    onAddFreeText(title, taskDefaults);
    setFreeTextTitle("");
  };
  const completed = tasks.filter((task) => task.completed).length;
  const progress = tasks.length ? (completed / tasks.length) * 100 : 0;

  // A drag that ends without a drop (Esc, drop outside) must not
  // leave the drop-target highlight stuck on.
  useEffect(() => {
    if (!isDropTargetEnabled) setIsDragOver(false);
  }, [isDropTargetEnabled]);

  useEffect(() => {
    if (
      selectedActivityId &&
      !activityOptions.some((activity) => activity.id === selectedActivityId)
    ) {
      setSelectedActivityId("");
    }
  }, [activityOptions, selectedActivityId]);

  return (
    <Card
      className={cn(
        "flex flex-col overflow-hidden border-border/80 bg-card/95 backdrop-blur-sm xl:min-h-[34rem]",
        section.accentClass,
        isDragOver && isDropTargetEnabled && "ring-2 ring-primary",
      )}
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = "move";
        if (isDropTargetEnabled) setIsDragOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsDragOver(false);
        }
      }}
      onDrop={() => {
        setIsDragOver(false);
        onDropTask();
      }}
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
            {STRINGS.fiveSExtra.sectionTaskCount(completed, tasks.length)}
          </div>
        </div>

        <div className="space-y-2 pt-3">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{STRINGS.fiveS.sectionProgress}</span>
            <span>{Math.round(progress)}%</span>
          </div>
          <Progress
            value={progress}
            className="h-2"
            aria-label={STRINGS.fiveSExtra.progressLabel(section.title, Math.round(progress))}
          />
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col gap-4 p-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Input
              value={freeTextTitle}
              onChange={(event) => setFreeTextTitle(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && submitFreeText()}
              placeholder={STRINGS.fiveS.freeTextPlaceholder}
              aria-label={STRINGS.fiveSExtra.addTaskTo(section.title)}
              className="min-h-11 bg-background/80"
            />
            <Button
              size="icon"
              className="min-h-11 min-w-11 shrink-0"
              onClick={submitFreeText}
              aria-label={STRINGS.fiveSExtra.addTaskTo(section.title)}
              disabled={!freeTextTitle.trim()}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <Select value={selectedActivityId} onValueChange={setSelectedActivityId}>
              <SelectTrigger
                className="min-h-11 bg-background/80"
                aria-label={STRINGS.fiveS.chooseActivityIn(section.title)}
              >
                <SelectValue placeholder={STRINGS.fiveS.chooseActivity} />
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
              variant="outline"
              className="min-h-11 min-w-11 shrink-0"
              onClick={() => {
                if (!selectedActivityId) return;
                onAdd(selectedActivityId, taskDefaults);
                setSelectedActivityId("");
              }}
              aria-label={STRINGS.fiveS.addActivityTask(section.title)}
              disabled={!selectedActivityId || activityOptions.length === 0}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>

          <details className="group rounded-xl border border-border/70 bg-background/70 px-3">
            <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-2 py-1 text-[11px] font-medium [&::-webkit-details-marker]:hidden">
              <span>
                {STRINGS.fiveS.newTaskOptions}
                {activeDefaults.length > 0 && (
                  <span className="font-normal text-muted-foreground">
                    {" · "}
                    {activeDefaults.join(" · ")}
                  </span>
                )}
              </span>
              <ChevronDown
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition group-open:rotate-180"
              />
            </summary>
            <div className="grid grid-cols-2 gap-2 pb-3 pt-1">
              <div className="space-y-1">
                <Label className="text-[10px]" htmlFor={`five-s-${section.key}-owner`}>
                  {STRINGS.fiveS.owner}
                </Label>
                <select
                  id={`five-s-${section.key}-owner`}
                  value={defaultOwner}
                  onChange={(event) => setDefaultOwner(event.target.value)}
                  className={selectClassName}
                  aria-label={STRINGS.fiveSExtra.fieldForNewTasks(
                    STRINGS.fiveS.owner,
                    section.title,
                  )}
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
                <Label className="text-[10px]" htmlFor={`five-s-${section.key}-priority`}>
                  {STRINGS.fiveS.priority}
                </Label>
                <select
                  id={`five-s-${section.key}-priority`}
                  value={defaultPriority}
                  onChange={(event) => setDefaultPriority(event.target.value as FiveSPriority)}
                  className={selectClassName}
                  aria-label={STRINGS.fiveSExtra.fieldForNewTasks(
                    STRINGS.fiveS.priority,
                    section.title,
                  )}
                >
                  {FIVE_S_PRIORITIES.map((priority) => (
                    <option key={priority} value={priority}>
                      {STRINGS.fiveS.priorities[priority]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2 space-y-1">
                <Label className="text-[10px]" htmlFor={`five-s-${section.key}-due`}>
                  {STRINGS.fiveS.dueDate}
                </Label>
                <Input
                  id={`five-s-${section.key}-due`}
                  type="date"
                  value={defaultDueDate}
                  onChange={(event) => setDefaultDueDate(event.target.value)}
                  aria-label={STRINGS.fiveSExtra.fieldForNewTasks(
                    STRINGS.fiveS.dueDate,
                    section.title,
                  )}
                  className="h-10 bg-background/80 text-xs"
                />
              </div>
            </div>
          </details>
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-dashed border-border/70 bg-muted/20 px-3 py-2 text-[11px] text-muted-foreground">
          <ArrowRightLeft aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <p>
            <span className="font-medium text-foreground">{STRINGS.fiveS.moveHintTitle}</span>
            {" — "}
            {STRINGS.fiveS.moveHint}
          </p>
        </div>

        <TaskList
          tasks={tasks}
          section={section.key}
          roles={roles}
          sourceLabels={sourceLabels}
          emptyTitle={STRINGS.fiveS.emptySection(section.title)}
          emptyDescription={STRINGS.fiveS.emptySectionDescription}
          onToggle={onToggle}
          onUpdate={onUpdate}
          onDelete={onDelete}
          onDragStart={onDragStart}
          onDragEnd={onDragEnd}
          onMove={onMove}
        />
      </CardContent>
    </Card>
  );
}
