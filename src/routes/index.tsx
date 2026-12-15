import { createFileRoute } from "@tanstack/react-router";
import { APP_CONFIG } from "@/config/app-config";
import { StartupPlannerPage } from "@/features/startup-planner/startup-planner-page";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: `${APP_CONFIG.name} — Design, Run, and Hand Off Your Business` },
      {
        name: "description",
        content:
          "Plan startup operations, assign roles with RACI responsibility, map dependencies, and document sub-tasks so a solo founder can build, operate, and hand off the business clearly.",
      },
    ],
  }),
  component: StartupPlannerPage,
});
