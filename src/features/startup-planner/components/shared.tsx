import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function SummaryPill({
  icon,
  dotClass,
  label,
  value,
}: {
  icon?: ReactNode;
  dotClass?: string;
  label: string;
  value: number;
}) {
  return (
    <div className="flex min-w-[110px] items-center gap-2 rounded-full border border-border/80 bg-card px-3 py-1.5 text-xs shadow-[var(--shadow-soft)]">
      <span aria-hidden="true" className="flex items-center">
        {icon}
      </span>
      {dotClass && <span aria-hidden="true" className={cn("h-2 w-2 rounded-full", dotClass)} />}
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  /** Optional next-step control (e.g. "Go to Setup") so an empty
   *  screen always tells the user how to fill it. */
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border/80 bg-card p-6 text-center shadow-[var(--shadow-soft)] sm:p-12">
      <div
        aria-hidden="true"
        className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-secondary text-muted-foreground"
      >
        {icon}
      </div>
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-muted-foreground">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  icon,
  accent,
}: {
  label: string;
  value: ReactNode;
  icon: ReactNode;
  accent?: "destructive";
}) {
  return (
    <Card>
      {/* sm:p-4 overrides CardContent's sm:pt-0 (meant for cards with a header); without it the KPI label clips at the top edge (M8). */}
      <CardContent className="flex items-center justify-between gap-3 p-4 sm:p-4">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{label}</p>
          <p
            className={cn(
              "mt-1 break-words text-lg font-semibold tracking-tight sm:text-2xl",
              accent === "destructive" && "text-destructive",
            )}
          >
            {value}
          </p>
        </div>
        <div
          aria-hidden="true"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/12 text-primary"
        >
          {icon}
        </div>
      </CardContent>
    </Card>
  );
}
