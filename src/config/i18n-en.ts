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
    subtaskTitleRequired: "Subtask title is required.",
    expectedTimeInvalid: "Expected time must be empty or a number of 0 or more.",
    frequencyInvalid: "Frequency must be empty or a number of 0 or more.",
  },
  activity: {
    purpose: "Purpose / description",
    purposePlaceholder: "Why does this activity exist? What does it protect or produce?",
    trigger: "Trigger",
    triggerPlaceholder:
      "What starts it? e.g. New order received, every Monday, stock below threshold",
    inputs: "Inputs",
    inputsPlaceholder: "What it consumes, one per line (documents, materials, approvals)",
    outputs: "Outputs",
    outputsPlaceholder: "What it produces, one per line",
    expectedOutcome: "Expected outcome",
    expectedOutcomePlaceholder: "The result that means this activity succeeded",
    executionSteps: "Execution steps",
    executionStepsPlaceholder: "Summary of how it is executed; detailed steps go in subtasks below",
    riskStatus: "Risk status (manual)",
    dependencies: "Dependencies (Connects To)",
  },
  raci: {
    title: "Roles & Responsibility (RACI)",
    subtitle: "Assign one Accountable owner and the Responsible executors.",
    accountableVsResponsible:
      "Accountable owns the outcome and the final decision — exactly one role per activity. Responsible does the work — there can be several. Consulted advises, Informed stays in the loop.",
    missingAccountable:
      "No Accountable role: nobody owns the outcome of this activity. Assign exactly one.",
    noAccountableShort: "No accountable owner",
    multipleAccountable: (count: number) =>
      `${count} Accountable roles: ownership is ambiguous. Keep exactly one Accountable and move the rest to Responsible or Consulted.`,
    missingResponsible: "No Responsible role: nobody is assigned to execute this activity.",
    unassignedTitle: "Activities without an accountable owner",
    unassignedEmpty: "Every activity has exactly one accountable owner.",
    distributionTitle: "Role distribution",
    distributionDescription: "How responsibilities are spread across roles.",
    distributionEmpty: "No roles yet. Add roles above to see the distribution.",
    counts: (accountable: number, responsible: number, consulted: number, informed: number) =>
      `${accountable} accountable · ${responsible} responsible · ${consulted} consulted · ${informed} informed`,
    subtasksOwned: (count: number) => `${count} subtask${count === 1 ? "" : "s"} owned`,
    noAssignments: "No activity assignments",
  },
  subtasks: {
    title: "Subtasks & SOP hints",
    subtitle: "Break the work into steps another teammate can follow.",
    expectedOutput: "Expected output",
    expectedOutputPlaceholder: "What this step produces when done",
    notes: "Notes / instructions",
    notesPlaceholder: "Checklist detail, tool used, or escalation note",
    ownerRole: "Owner role",
    noOwnerRole: "No owner role",
    status: "Status",
    completion: (done: number, total: number, percent: number) =>
      `${done} of ${total} subtasks done (${percent}%)`,
    completionNone: "No subtasks yet",
  },
  metrics: {
    title: "Operational metrics",
    definitions:
      "Time and cost are per single execution. Expected time is the planned target for one run. Efficiency is a self-assessment (0-100%). Frequency is how many times the activity runs per measurement period; leave it empty if you do not track it. Reports only total activities that share a measurement period — unlike units are never added together.",
    time: "Actual time (hrs / run)",
    expectedTime: "Expected time (hrs / run)",
    expectedTimePlaceholder: "No target",
    cost: (currency: string) => `Cost (${currency} / run)`,
    efficiency: "Efficiency %",
    frequency: "Frequency (runs / period)",
    frequencyPlaceholder: "Not tracked",
    measurementPeriod: "Measurement period",
    periods: {
      "per-run": "Per run (no period)",
      daily: "Daily",
      weekly: "Weekly",
      monthly: "Monthly",
    },
    periodShort: {
      "per-run": "per run",
      daily: "daily",
      weekly: "weekly",
      monthly: "monthly",
    },
  },
  settings: {
    title: "Workspace settings",
    description: "Settings saved with this workspace on this device.",
    currency: "Currency",
    currencyHelp:
      "Labels every cost in the planner and reports. Changing it relabels amounts; it does not convert them.",
    currencyChanged: (currency: string) => `Currency set to ${currency}`,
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
    metricTotalsTitle: "Time & cost by measurement period",
    metricTotalsDescription:
      "Totals only combine activities that share a measurement period. Period load multiplies per-run time/cost by frequency and only includes activities whose frequency is tracked.",
    metricTotalsRow: (period: string, count: number, timePerRun: number, costPerRun: string) =>
      `${period}: ${count} activit${count === 1 ? "y" : "ies"} · ${timePerRun}h per run combined · ${costPerRun} per run combined`,
    metricPeriodLoad: (time: number, cost: string, tracked: number, total: number) =>
      `Period load (frequency tracked for ${tracked} of ${total}): ${time}h · ${cost}`,
    mixedPeriods: "Mixed periods",
    timePerRunLabel: (period: string) => `Time per run (${period})`,
    costPerRunLabel: (period: string) => `Cost per run (${period})`,
    totalTimeLabel: "Total Time",
    totalCostLabel: "Total Cost",
    mixedPeriodsHelp: "See the per-period breakdown below; unlike units are not summed.",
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
