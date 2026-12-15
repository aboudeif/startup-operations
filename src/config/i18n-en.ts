/**
 * English UI strings for the planner feature.
 *
 * New user-facing text goes here instead of being hardcoded in
 * components (Technical Requirements §6), so a future translation only
 * needs a sibling module with the same shape.
 */
export const STRINGS = {
  reset: {
    title: "Reset all data?",
    description:
      "This clears the planner (lanes, roles, activities) and the 5S board stored on this device, and restores the defaults. Export first if you want a backup. This cannot be undone.",
    confirm: "Reset everything",
    cancel: "Cancel",
    done: "Reset complete",
  },
  deleteActivity: {
    title: "Delete this activity?",
    description: (name: string) =>
      `"${name}" and its subtasks will be removed, along with flow links pointing to it. This cannot be undone.`,
    confirm: "Delete activity",
    cancel: "Cancel",
  },
  deleteSubtask: {
    title: "Remove this subtask?",
    description: (title: string) => `"${title}" will be removed from this activity.`,
    confirm: "Remove subtask",
    cancel: "Cancel",
  },
  deleteFiveSTask: {
    title: "Delete this 5S task?",
    description: (title: string) => `"${title}" will be removed from the 5S board.`,
    confirm: "Delete task",
    cancel: "Cancel",
  },
  deleteLane: {
    title: "Remove this lane?",
    description: (name: string) =>
      `"${name}" and all activities in it will be removed. This cannot be undone.`,
    confirm: "Remove lane",
    cancel: "Cancel",
  },
  deleteRole: {
    title: "Remove this role?",
    description: (name: string) =>
      `"${name}" will be removed from the planner and unassigned from activities and subtasks.`,
    confirm: "Remove role",
    cancel: "Cancel",
  },
  validation: {
    activityNameRequired: "Activity name is required.",
    timeInvalid: "Time must be a number of 0 or more.",
    costInvalid: "Cost must be a number of 0 or more.",
    efficiencyInvalid: "Efficiency must be between 0 and 100.",
    laneNameRequired: "Lane name is required.",
    roleNameRequired: "Role name is required.",
    fiveSTitleRequired: "Task title is required.",
  },
  fiveS: {
    freeTextPlaceholder: "Add your own task…",
    addTask: "Add task",
    owner: "Owner",
    unassigned: "Unassigned",
    priority: "Priority",
    dueDate: "Due date",
    noDueDate: "No due date",
    due: (date: string) => `Due ${date}`,
    priorities: {
      low: "Low",
      medium: "Medium",
      high: "High",
    },
    sections: {
      sort: "Sort",
      setInOrder: "Set in Order",
      shine: "Shine",
      standardize: "Standardize",
      sustain: "Sustain",
    },
  },
  reports: {
    fiveSCompletion: "5S Completion",
    fiveSCardTitle: "5S Management",
    fiveSCardDescription: "Completion across the five 5S sections.",
    fiveSOf: (done: number, total: number) => `${done} of ${total} tasks complete`,
  },
} as const;
