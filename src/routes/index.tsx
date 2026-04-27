import { createFileRoute } from "@tanstack/react-router";
import { StartupPlannerPage } from "@/features/startup-planner/startup-planner-page";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Startup Planner — Design, Run, and Hand Off Your Business" },
      {
        name: "description",
        content:
          "Plan startup operations, assign roles with RACI responsibility, map dependencies, and document sub-tasks so a solo founder can build, operate, and hand off the business clearly.",
      },
    ],
  }),
  component: StartupPlannerPage,
});
