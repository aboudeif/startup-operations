import { createFileRoute } from "@tanstack/react-router";
import { APP_CONFIG } from "@/config/app-config";
import { StartupPlannerPage } from "@/features/startup-planner/startup-planner-page";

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
