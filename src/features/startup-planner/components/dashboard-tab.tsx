import {
  Activity as ActivityIcon,
  AlertTriangle,
  BarChart3,
  CalendarDays,
  ClipboardList,
  FolderKanban,
  GitBranch,
  HeartPulse,
  History,
  Map,
  Rocket,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { CALENDAR_UI } from "../../../config/app-config";
import { STRINGS } from "../../../config/i18n-en";
import { warningStyles } from "../constants";
import type { FiveSState } from "../five-s-types";
import { dashboardData } from "../intelligence";
import { todayIso } from "../tasks";
import type { Activity, AppState } from "../types";
import { EmptyState, KpiCard } from "./shared";

const T = STRINGS.dashboard;

/**
 * Dashboard (M20, roadmap §5): the startup at a glance with a clear
 * hierarchy — health score + KPIs first, then actionable lists
 * (upcoming, overdue, activities needing attention, bottlenecks),
 * then roadmap/improvement/recent-history status. The Flow Map
 * itself stays on Reports (Abdullah's correction); the dashboard
 * links to it. Everything is derived from source records.
 */
export function DashboardTab({
  state,
  fiveSState,
  onNavigate,
  onEditActivity,
}: {
  state: AppState;
  fiveSState: FiveSState;
  onNavigate: (tab: string) => void;
  onEditActivity: (activity: Activity) => void;
}) {
  const today = todayIso();
  const data = dashboardData(state, fiveSState, today, CALENDAR_UI.upcomingDays);
  const isEmpty =
    state.activities.length === 0 &&
    state.tasks.length === 0 &&
    state.executions.length === 0 &&
    data.fiveS.total === 0;

  if (isEmpty) {
    return (
      <div className="space-y-4 sm:space-y-6">
        <DashboardHeading />
        <EmptyState
          icon={<Rocket className="h-8 w-8" />}
          title={T.emptyTitle}
          description={T.emptyDescription}
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => onNavigate("chain")} className="min-h-11 cursor-pointer">
                {T.goToPlanner}
              </Button>
              <Button
                variant="outline"
                onClick={() => onNavigate("profile")}
                className="min-h-11 cursor-pointer"
              >
                {T.goToProfile}
              </Button>
            </div>
          }
        />
      </div>
    );
  }

  const pct = (value: number | null) => (value === null ? T.unavailable : `${value}%`);

  return (
    <div className="space-y-4 sm:space-y-6">
      <DashboardHeading />

      {/* Health + KPIs */}
      <section aria-label={T.healthScore} className="grid gap-3 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <HeartPulse aria-hidden="true" className="h-4 w-4 text-primary" />
              {T.healthScore}
            </CardTitle>
            <CardDescription>{T.healthFormula}</CardDescription>
          </CardHeader>
          <CardContent>
            {data.health.score === null ? (
              <p className="text-sm text-muted-foreground">{T.healthUnavailable}</p>
            ) : (
              <>
                <p className="text-4xl font-semibold tracking-tight">{data.health.score}%</p>
                <Progress
                  value={data.health.score}
                  className="mt-3 h-2"
                  aria-label={`${T.healthScore}: ${data.health.score}%`}
                />
                <ul className="mt-3 space-y-1 text-xs text-muted-foreground">
                  {data.health.components.map((component) => (
                    <li key={component.key}>
                      {STRINGS.intelligence.componentRow(
                        STRINGS.intelligence.healthComponents[component.key],
                        pct(component.value),
                        component.weight,
                        component.basedOn,
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
            <Button
              variant="outline"
              size="sm"
              className="mt-4 min-h-10 cursor-pointer"
              onClick={() => onNavigate("reports")}
            >
              <GitBranch aria-hidden="true" className="h-3.5 w-3.5" />
              {T.openFlowMap}
            </Button>
          </CardContent>
        </Card>
        <div className="grid grid-cols-2 gap-3 lg:col-span-2 lg:grid-cols-3">
          <KpiCard
            label={T.kpiActivities}
            value={state.activities.length}
            icon={<ActivityIcon className="h-4 w-4" />}
          />
          <KpiCard
            label={T.kpiTasks}
            value={data.tasks.open}
            icon={<ClipboardList className="h-4 w-4" />}
          />
          <KpiCard
            label={T.kpiOverdue}
            value={data.tasks.overdue}
            icon={<AlertTriangle className="h-4 w-4" />}
            accent={data.tasks.overdue > 0 ? "destructive" : undefined}
          />
          <KpiCard
            label={T.kpiFiveS}
            value={pct(data.fiveS.percentage)}
            icon={<FolderKanban className="h-4 w-4" />}
          />
          <KpiCard
            label={T.kpiRoadmap}
            value={pct(data.roadmap.averageInitiativeProgress)}
            icon={<Map className="h-4 w-4" />}
          />
          <KpiCard
            label={T.kpiImprovements}
            value={data.improvements.open}
            icon={<Wrench className="h-4 w-4" />}
          />
        </div>
      </section>

      {/* Actionable lists */}
      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        <ListCard
          icon={<CalendarDays aria-hidden="true" className="h-4 w-4 text-primary" />}
          title={T.upcomingTitle}
          empty={data.upcoming.length === 0 ? T.upcomingEmpty : null}
          onViewAll={() => onNavigate("calendar")}
        >
          {data.upcoming.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium">{entry.title}</span>
              <span className="text-xs text-muted-foreground">{entry.startDate}</span>
            </li>
          ))}
        </ListCard>

        <ListCard
          icon={<AlertTriangle aria-hidden="true" className="h-4 w-4 text-destructive" />}
          title={T.overdueTitle}
          empty={data.overdueTasks.length === 0 ? T.overdueEmpty : null}
          onViewAll={() => onNavigate("tasks")}
        >
          {data.overdueTasks.map((task) => (
            <li key={task.id} className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium">{task.title}</span>
              <span className="text-xs text-destructive">{T.dueLine(task.dueDate)}</span>
            </li>
          ))}
        </ListCard>

        <ListCard
          icon={<ActivityIcon aria-hidden="true" className="h-4 w-4 text-primary" />}
          title={T.activeTitle}
          empty={data.activeActivities.length === 0 ? T.activeEmpty : null}
          onViewAll={() => onNavigate("chain")}
        >
          {data.activeActivities.map(({ activity, health }) => (
            <li key={activity.id}>
              <button
                type="button"
                className="flex w-full flex-wrap items-center justify-between gap-2 rounded-lg px-1 py-0.5 text-left cursor-pointer hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring"
                onClick={() => onEditActivity(activity)}
              >
                <span className="flex items-center gap-2 text-sm font-medium">
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full ${warningStyles[activity.warning].dot}`}
                  />
                  {activity.name}
                  <span className="text-xs text-muted-foreground">
                    {warningStyles[activity.warning].label}
                  </span>
                </span>
                <span className="text-xs text-muted-foreground">{T.healthLine(health.score)}</span>
              </button>
            </li>
          ))}
        </ListCard>

        <ListCard
          icon={<BarChart3 aria-hidden="true" className="h-4 w-4 text-primary" />}
          title={T.bottlenecksTitle}
          empty={data.bottlenecks.findings === 0 ? T.bottlenecksNone : null}
          onViewAll={() => onNavigate("reports")}
        >
          <li className="text-sm">
            {T.bottlenecksSummary(
              data.bottlenecks.findings,
              data.bottlenecks.activitiesAffected,
              data.bottlenecks.highSeverity,
            )}
          </li>
        </ListCard>
      </div>

      {/* Status strip */}
      <div className="grid gap-4 sm:gap-6 lg:grid-cols-3">
        <ListCard
          icon={<Map aria-hidden="true" className="h-4 w-4 text-primary" />}
          title={T.roadmapTitle}
          empty={data.roadmap.initiatives === 0 ? T.roadmapEmpty : null}
          onViewAll={() => onNavigate("roadmap")}
        >
          <li className="text-sm">
            {T.roadmapSummary(
              data.roadmap.initiatives,
              data.roadmap.milestones,
              data.roadmap.delayed.length,
              data.roadmap.blocked.length,
            )}
          </li>
          {data.roadmap.averageInitiativeProgress !== null && (
            <li>
              <Progress
                value={data.roadmap.averageInitiativeProgress}
                className="h-1.5"
                aria-label={`${T.roadmapTitle}: ${data.roadmap.averageInitiativeProgress}%`}
              />
            </li>
          )}
        </ListCard>

        <ListCard
          icon={<Wrench aria-hidden="true" className="h-4 w-4 text-primary" />}
          title={T.improvementTitle}
          empty={data.improvements.total === 0 ? T.improvementSummary(0, 0, 0) : null}
          onViewAll={() => onNavigate("five-s")}
        >
          <li className="text-sm">
            {T.improvementSummary(
              data.improvements.open,
              data.improvements.done,
              data.improvements.overdue,
            )}
          </li>
        </ListCard>

        <ListCard
          icon={<History aria-hidden="true" className="h-4 w-4 text-primary" />}
          title={T.recentTitle}
          empty={data.recentHistory.length === 0 ? T.recentEmpty : null}
          onViewAll={() => onNavigate("history")}
        >
          {data.recentHistory.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0 truncate text-sm">{entry.summary || entry.entityName}</span>
              <span className="text-xs text-muted-foreground">{entry.at.slice(0, 10)}</span>
            </li>
          ))}
        </ListCard>
      </div>
    </div>
  );
}

function DashboardHeading() {
  return (
    <div>
      <h2 className="text-xl font-semibold tracking-tight">{T.title}</h2>
      <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{T.description}</p>
    </div>
  );
}

function ListCard({
  icon,
  title,
  empty,
  onViewAll,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  empty: string | null;
  onViewAll: () => void;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2 text-base">
          <span className="flex items-center gap-2">
            {icon}
            {title}
          </span>
          <Button
            variant="ghost"
            size="sm"
            className="min-h-10 cursor-pointer text-xs"
            onClick={onViewAll}
            aria-label={`${T.viewAll}: ${title}`}
          >
            {T.viewAll}
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {empty ? (
          <p className="text-sm text-muted-foreground">{empty}</p>
        ) : (
          <ul className="space-y-2">{children}</ul>
        )}
      </CardContent>
    </Card>
  );
}
