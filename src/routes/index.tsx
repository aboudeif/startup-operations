import { createFileRoute } from "@tanstack/react-router";
import { APP_CONFIG } from "@/config/app-config";
import { StartupPlannerPage } from "@/features/startup-planner/startup-planner-page";

// B-26: this route is prerendered in full at build time (see
// vite.config.ts), so the static HTML already contains the planner
// rendered from its deterministic initial state, and the client's
// first render matches it exactly. The invariant that keeps hydration
// clean: the initial render must not read localStorage, the clock, or
// randomness — stored data is loaded in an effect after hydration.
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: `${APP_CONFIG.name} — ${APP_CONFIG.metaTitleSuffix}` },
      {
        name: "description",
        content: APP_CONFIG.metaDescription,
      },
    ],
  }),
  component: StartupPlannerPage,
});
