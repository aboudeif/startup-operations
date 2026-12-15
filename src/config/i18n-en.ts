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
      "This clears the planner (lanes, roles, activities), the 5S board, and their backups stored on this device, and restores the defaults. Export first if you want a backup. This cannot be undone.",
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
    fiveSUnavailable:
      "5S data could not be loaded, so 5S completion is unavailable. Open the 5S tab to recover it.",
  },
  storage: {
    saveFailedQuota:
      "Could not save: browser storage is full. Export a backup now, then free up space. Your latest changes are only in memory.",
    saveFailed:
      "Could not save your changes to this device. Export a backup now so you do not lose them.",
    repaired: (count: number) =>
      `Your saved data had ${count} broken reference${count === 1 ? "" : "s"} that ${count === 1 ? "was" : "were"} repaired automatically. The original was kept as a backup.`,
    migrated:
      "Your saved data was upgraded to the new storage format. The original was kept as a backup.",
    importInvalid: "That file is not valid planner data. Nothing was changed.",
    importUnsupported: (schemaVersion: number) =>
      `That file uses storage format v${schemaVersion}, which is newer than this app understands. Update the app, then import again. Nothing was changed.`,
    importDone: "Data imported",
    importRepaired: (count: number) =>
      `Imported with ${count} broken reference${count === 1 ? "" : "s"} repaired. Your previous data was kept as a backup.`,
    exportDone: "Data exported",
    fiveSExportDone: "5S report exported",
    fiveSCleanupSkipped:
      "5S data needs recovery, so linked 5S tasks could not be cleaned up. Open the 5S tab to recover it.",
  },
  recovery: {
    plannerTitle: "Your planner data could not be loaded",
    fiveSTitle: "Your 5S data could not be loaded",
    corruptDescription:
      "The saved data on this device is damaged or unreadable. It has NOT been overwritten — the original is preserved. Restore the backup, export the damaged data for safekeeping, or start fresh only if you are sure.",
    unsupportedDescription: (schemaVersion: number) =>
      `The saved data uses storage format v${schemaVersion}, which is newer than this app understands. It has NOT been overwritten. Update the app to open it, or export it below. Starting fresh will replace it with defaults.`,
    restoreBackup: "Restore backup",
    exportCorrupt: "Export damaged data",
    startFresh: "Start fresh",
    noBackup: "No usable backup was found on this device.",
    restored: "Backup restored",
    restoreFailed: "That backup could not be restored. Your saved data is still preserved.",
    startFreshTitle: "Start fresh and discard the saved data?",
    startFreshPlannerDescription:
      "The planner will be reset to defaults. The damaged data stays preserved in the backup slot, and your 5S tasks are kept but unlinked from the old planner. This cannot be undone from here.",
    startFreshFiveSDescription:
      "The 5S board will start empty. The damaged data stays preserved in the backup slot. This cannot be undone from here.",
    startFreshConfirm: "Start fresh",
    cancel: "Cancel",
    startedFresh: "Started fresh. The previous data remains in the backup slot.",
  },
  feedback: {
    activityAdded: "Activity added",
    activityUpdated: "Activity updated",
    activityDeleted: "Activity deleted",
    laneAdded: "Stage added",
    laneRemoved: "Lane removed",
    roleAdded: "Role added",
    roleRemoved: "Role removed",
    taskAdded: (section: string) => `${section} task added`,
    taskUpdated: "Task updated",
    taskDeleted: "Task deleted",
    taskMoved: (section: string) => `Task moved to ${section}`,
  },
  deletionImpact: {
    activitiesRemoved: (count: number) =>
      `${count} activit${count === 1 ? "y" : "ies"} in this lane will also be removed.`,
    flowLinksRemoved: (count: number) =>
      `${count} flow link${count === 1 ? "" : "s"} pointing to removed activities will be cleaned up.`,
    fiveSTasksUnlinked: (count: number) =>
      `${count} linked 5S task${count === 1 ? "" : "s"} will be kept but unlinked.`,
    fiveSOwnersCleared: (count: number) =>
      `${count} 5S task${count === 1 ? "" : "s"} owned by this role will become unassigned.`,
    roleAssignmentsRemoved: (count: number) =>
      `It is assigned to ${count} activit${count === 1 ? "y" : "ies"} and will be unassigned from them.`,
    subtasksRemoved: (count: number) =>
      `Its ${count} subtask${count === 1 ? "" : "s"} will also be removed.`,
    fiveSUnavailable:
      "5S data needs recovery, so linked 5S tasks cannot be checked or cleaned up right now.",
    recoveredLaneName: "Recovered lane",
  },
} as const;
