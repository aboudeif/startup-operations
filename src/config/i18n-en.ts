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
    failed:
      "Reset could not be completed on this device. Your previous data was not replaced — export a backup and try again.",
    backupClearFailed: "Reset complete, but an old backup could not be removed from this device.",
  },
  deleteActivity: {
    title: "Delete this activity?",
    description: (name: string) =>
      `"${name}" and its subtasks will be removed, along with flow links pointing to it. You can undo right after deleting.`,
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
    description: (title: string) =>
      `"${title}" will be removed from the 5S board. You can undo right after deleting.`,
    confirm: "Delete task",
    cancel: "Cancel",
  },
  deleteLane: {
    title: "Remove this lane?",
    description: (name: string) =>
      `"${name}" and all activities in it will be removed. You can undo right after deleting.`,
    confirm: "Remove lane",
    cancel: "Cancel",
  },
  deleteRole: {
    title: "Remove this role?",
    description: (name: string) =>
      `"${name}" will be removed from the planner and unassigned from activities and subtasks. You can undo right after deleting.`,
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
    bottleneckTitle: "Bottleneck thresholds",
    bottleneckHelp:
      "Used by Reports to detect bottlenecks. High execution time is compared with each activity's expected duration first, then with the median of its lane — never with a global average. See docs/BOTTLENECK_RULES.md.",
    lowEfficiency: "Low efficiency below (%)",
    highTimeFactor: "High time above (× baseline)",
    absoluteTime: "Absolute time ceiling (hrs / run, empty = off)",
    thresholdsChanged: "Bottleneck thresholds updated",
  },
  bottleneck: {
    detectedTitle: "Detected bottlenecks",
    detectedDescription:
      "Computed by the bottleneck rules from your metrics and assignments. Each finding shows its reason, the measured value, and the threshold it crossed.",
    manualTitle: "Manual risk status",
    manualDescription:
      "Activities you marked At Risk or Critical yourself. This is your judgement, kept separate from automatically detected bottlenecks.",
    noneDetected: "No bottlenecks detected with the current thresholds.",
    noneManual: "No activities are marked At Risk or Critical.",
    severity: { high: "High severity", medium: "Medium severity" },
    efficiencyBadge: (efficiency: number) => `Efficiency: ${efficiency}%`,
    reasons: {
      "critical-status": "Marked Critical manually",
      "low-efficiency": (value: number, threshold: number) =>
        `Efficiency ${value}% is below the ${threshold}% threshold`,
      "high-execution-time": (value: number, threshold: number, baseline: string) =>
        `Takes ${value}h per run, above the ${threshold}h threshold (${baseline})`,
      "missing-accountable": "No Accountable role owns this activity",
    },
    baselines: {
      expected: (baselineValue: number, factor: number) => `expected ${baselineValue}h × ${factor}`,
      "lane-median": (baselineValue: number, factor: number) =>
        `lane median ${baselineValue}h × ${factor}`,
      "user-absolute": "your absolute ceiling",
    },
    investigations: {
      "critical-status":
        "Investigate: confirm what makes it critical, who owns the fix, and what would return it to Healthy.",
      "low-efficiency":
        "Investigate: where does effort go without output — waiting, rework, or unclear inputs? Check waste tags and subtask notes.",
      "high-execution-time":
        "Investigate: which step consumes the time, is the expected duration realistic, and can work be parallelised or handed off?",
      "missing-accountable":
        "Investigate: assign exactly one Accountable role so decisions and escalation have an owner.",
    },
  },
  handoff: {
    title: "Handoff readiness",
    description:
      "How completely each activity is documented for someone else to pick up. Lowest scores first.",
    formula:
      "Score = Accountable owner 20 + Responsible executor 15 + purpose/description 15 + execution instructions 20 + expected outputs 15 + subtask documentation 10 (share of subtasks with expected output and notes) + status clarity 5. Multiple Accountable roles earn half of the accountable points. See docs/HANDOFF_READINESS.md.",
    average: (score: number) => `Average readiness: ${score}%`,
    criteria: {
      accountable: "Accountable owner",
      responsible: "Responsible executor",
      description: "Purpose / description",
      instructions: "Execution instructions",
      expectedOutputs: "Expected outputs",
      subtaskDocumentation: "Subtask documentation",
      statusClarity: "Status clarity",
    },
    missing: (labels: string) => `Missing: ${labels}`,
    complete: "Fully documented",
  },
  flow: {
    title: "Flow Map",
    description:
      "How activities connect across lanes. Select a node to see its details inside the map and highlight what feeds into it and where it hands off; click empty space to clear the selection, or open the activity to edit it.",
    emptyTitle: "No activities yet",
    emptyDescription:
      "Add activities in the lanes below, then use Connects To in the activity editor to map the operating flow.",
    noLinks:
      "No flow links yet. Open an activity and use Connects To to map the next step. Activities without links are shown as independent — that is not automatically a problem.",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    fit: "Fit to screen",
    fitHint: "Show the whole graph inside the map",
    resetView: "Reset view",
    resetHint: "Return to the default view at 100%",
    zoomLevel: (percent: number) => `${percent}%`,
    wheelHint: "Ctrl/⌘ + scroll to zoom — plain scroll moves the page.",
    panHint:
      "Drag to pan, pinch to zoom, click empty space or press Esc to clear the selection. Keyboard: Tab to a node, Enter to select, arrow keys move to related activities; with the map focused, arrow keys pan, + / − zoom, 0 fits, 1 resets.",
    legendDownstream: "Downstream (to a later lane)",
    legendBackLink: "Back-link (returns to an earlier lane)",
    legendSameLane: "Same lane",
    legendIndependent: "Independent (no links)",
    relationship: {
      downstream: "hands off downstream",
      "back-link": "back-link to earlier lane",
      "same-lane": "same-lane handoff",
    },
    independentBadge: "independent",
    branchBadge: (outgoing: number, incoming: number) => `in ${incoming} · out ${outgoing}`,
    nodeLabel: (lane: string, incoming: number, outgoing: number) =>
      `Lane ${lane}, ${incoming} incoming, ${outgoing} outgoing. Press Enter for details, arrow keys to move to related activities.`,
    detailsTitle: "Activity details",
    closeDetails: "Close activity details",
    selectHint: "Select an activity node to see its details and connections.",
    openActivity: "Open activity",
    incoming: "Incoming (feeds into this)",
    outgoing: "Outgoing (hands off to)",
    noIncoming: "Nothing feeds into this activity — it is a starting point.",
    noOutgoing: "This activity hands off nowhere — it is an end point, or independent.",
    lane: "Lane",
    owner: "Owner",
    time: "Time",
    cost: "Cost",
    efficiency: "Eff.",
    roles: "Roles",
    subtasks: "Subtasks",
    analysisTitle: "Flow analysis",
    analysisDescription:
      "Structure of the operating flow. Independent activities are listed for visibility only — some activities are independent by nature and are not flagged as problems.",
    independentTitle: "Independent activities (no links either way)",
    independentEmpty: "Every activity is connected to at least one other.",
    startsTitle: "No incoming links (starting points)",
    startsEmpty: "Every activity has something feeding into it.",
    endsTitle: "No outgoing links (end points / no declared next step)",
    endsEmpty: "Every activity hands off to a next step.",
    branchingTitle: "Branching & converging",
    branchingEmpty: "No activity branches to several next steps or gathers several inputs.",
    branchingRow: (name: string, incoming: number, outgoing: number) =>
      `${name}: ${incoming} incoming · ${outgoing} outgoing`,
    complexTitle: "Complex handoffs",
    complexDescription:
      "Handoffs that cross lanes while ownership changes, skip a lane, or loop back — worth documenting carefully.",
    complexEmpty: "No complex handoffs detected.",
    complexReasons: {
      "cross-lane": "crosses lanes",
      "role-change": "accountable owner changes",
      "skips-lane": "skips a lane",
      "back-link": "returns to an earlier lane",
    },
    handoffRow: (from: string, to: string, reasons: string) => `${from} → ${to} (${reasons})`,
    cyclesTitle: "Circular dependencies",
    cyclesEmpty: "No circular dependencies.",
    cycleRow: (names: string) => `Loop: ${names}`,
    criticalTitle: "Critical operational path",
    criticalDescription:
      "The longest chain by total execution time per run — where a delay propagates furthest.",
    criticalEmpty: "Add flow links to see the critical path.",
    criticalSummary: (steps: number, hours: number) =>
      `${steps} activities · ${hours}h total execution time per run`,
    unassignedLane: "Unassigned lane",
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
    moveTo: "Move to",
    moveTaskTo: (title: string) => `Move "${title}" to another 5S section`,
    newTaskOptions: "Owner, priority & due date for new tasks",
    taskListLabel: (section: string) => `${section} tasks`,
    overdue: (days: number) => `Overdue by ${days} day${days === 1 ? "" : "s"}`,
    dueToday: "Due today",
    completedOn: (date: string) => `Completed ${date}`,
    priorityBadge: (priority: string) => `${priority} priority`,
    sourceActivity: (name: string) => `From activity: ${name}`,
    sourceSubtask: (name: string) => `From subtask: ${name}`,
    relationshipTitle: "How 5S tasks relate to planner activities",
    relationship:
      "A 5S task is its own improvement action. Creating one from an activity copies the name and keeps a link for reference — after that they are independent: renaming or completing one does not change the other, and completing a 5S task does not complete the activity or its subtasks (or the reverse). If the source activity is deleted, the task is kept and simply unlinked.",
    chooseActivity: "Choose a planner activity (copies its name)",
    chooseActivityIn: (section: string) =>
      `Choose a planner activity to add as a task in ${section}`,
    addActivityTask: (section: string) => `Add planner activity as a task in ${section}`,
    sectionProgress: "Section progress",
    moveHintTitle: "Move tasks between steps",
    moveHint:
      "Drag a task here, or use its Move to menu — the menu works with touch and keyboard too.",
    emptySection: (section: string) => `No ${section.toLowerCase()} tasks yet`,
    emptySectionDescription:
      "Add your own task, pick an activity from Planner, or move items in from other 5S steps.",
    editTask: (title: string) => `Edit "${title}"`,
    deleteTask: (title: string) => `Delete "${title}"`,
    saveTask: "Save task",
    cancelEditing: "Cancel editing",
    taskTitle: "Task title",
    markCompleted: (title: string) => `Mark "${title}" as completed`,
    activeItem: "Active improvement item.",
    completedItem: "Completed and ready to sustain.",
    validation: {
      "title-required": "Task title is required.",
      "due-date-invalid": "Due date must be a real calendar date, or empty.",
      "owner-unknown": "That owner role no longer exists. Choose another or leave unassigned.",
      "priority-invalid": "Priority must be low, medium, or high.",
    },
    report: {
      overdueTitle: "Overdue tasks",
      overdueNone: "No overdue tasks.",
      overdueSummary: (count: number) =>
        `${count} open task${count === 1 ? " is" : "s are"} past due`,
      dueTodaySummary: (count: number) => `${count} due today`,
      moreOverdue: (count: number) => `+${count} more overdue`,
      overdueRow: (title: string, section: string, days: number) =>
        `${title} (${section}, ${days} day${days === 1 ? "" : "s"} overdue)`,
      priorityTitle: "Priority distribution",
      priorityRow: (priority: string, open: number, completed: number, total: number) =>
        `${priority}: ${total} (${open} open · ${completed} completed)`,
      trendTitle: "Completion trend",
      trendDescription: (weeks: number) =>
        `Tasks completed per week over the last ${weeks} weeks (by completion date).`,
      trendWeek: (weekStart: string, completed: number, cumulative: number) =>
        `Week of ${weekStart}: ${completed} completed (${cumulative} total)`,
      trendEmpty: "Complete a task to start the trend.",
      sectionProgressTitle: "Section progress",
      overallProgress: (completed: number, total: number, percent: number) =>
        `${completed} of ${total} tasks complete (${percent}%)`,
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
    healthTitle: "Operational health summary",
    healthDescription:
      "Manual risk, detected bottlenecks, ownership, and documentation at a glance.",
    healthManual: (healthy: number, atRisk: number, critical: number) =>
      `Manual risk: ${healthy} healthy · ${atRisk} at risk · ${critical} critical`,
    healthDetected: (activities: number, high: number) =>
      `Detected bottlenecks in ${activities} activit${activities === 1 ? "y" : "ies"} (${high} high-severity finding${high === 1 ? "" : "s"})`,
    healthMissingAccountable: (count: number) =>
      `${count} activit${count === 1 ? "y has" : "ies have"} no accountable owner`,
    healthHandoff: (score: number) => `Average handoff readiness: ${score}%`,
    healthTopWaste: (waste: string, count: number, percent: number) =>
      `Most frequent waste: ${waste} (${count} activities, ${percent}%)`,
    healthMostLoaded: (role: string, count: number) =>
      `Most loaded role: ${role} (${count} activities)`,
    riskSummaryTitle: "Operational risk summary",
    actualVsExpectedTitle: "Actual vs expected time",
    actualVsExpectedDescription:
      "Only activities with an expected duration are compared. Positive variance means the activity takes longer than planned.",
    actualVsExpectedEmpty:
      "No activity has an expected duration yet. Set one in the activity editor to compare actual vs expected.",
    actualVsExpectedRow: (
      actual: number,
      expected: number,
      variance: number,
      percent: number | null,
    ) =>
      `Actual ${actual}h vs expected ${expected}h (${variance >= 0 ? "+" : ""}${variance}h${percent === null ? "" : `, ${percent >= 0 ? "+" : ""}${percent}%`})`,
    wasteTitle: "Lean waste frequency",
    wasteDescription: "How often each of the 7 wastes appears, and in what share of activities.",
    wasteRow: (count: number, percent: number) => `${count} · ${percent}% of activities`,
    roleLoadTitle: "Role load",
    roleLoadDescription: "How work and ownership are distributed across roles.",
    roleLoadRow: (activities: number, accountable: number, responsible: number, open: number) =>
      `${activities} activities · ${accountable} accountable · ${responsible} responsible · ${open} open subtasks owned`,
    roleLoadEmpty: "No role assignments yet.",
    bottlenecksKpi: "Detected bottlenecks",
    handoffKpi: "Handoff readiness",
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
    backupPreservationFailed:
      "Your original data could not be copied to the backup slot (storage may be full), so it has NOT been overwritten. Export a backup, free up space, then try again.",
    backupPreservationFailedQuota:
      "Browser storage is full, so your original data could not be copied to the backup slot and has NOT been overwritten. Export a backup, free up space, then try again.",
  },
  documents: {
    planner: "Planner",
    fiveS: "5S board",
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
      "The planner will be reset to defaults. Any restorable backup is kept, the damaged data is preserved in the backup slot when no restorable backup exists, and your 5S tasks are kept but unlinked from the old planner. This cannot be undone from here.",
    startFreshFiveSDescription:
      "The 5S board will start empty. Any restorable backup is kept, and the damaged data is preserved in the backup slot when no restorable backup exists. This cannot be undone from here.",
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
  common: {
    cancel: "Cancel",
    delete: "Delete",
    close: "Close",
    unassigned: "Unassigned",
    loading: (label: string) => `Loading ${label}…`,
    skipToContent: "Skip to main content",
    primaryNavigation: "Primary",
    errorTitle: "Something went wrong",
    errorDescription: "An unexpected error occurred. Please try again.",
    tryAgain: "Try again",
    goHome: "Go home",
  },
  undo: {
    action: "Undo",
    done: "Change undone",
    hint: "You can also press Ctrl+Z (Cmd+Z on Mac) to undo the last deletion.",
  },
  saveState: {
    saved: (time: string) => `Saved on this device · ${time}`,
    savedShort: "Saved",
    saving: "Saving…",
    error: "Not saved — export a backup",
    errorDocuments: (documents: string) => `Not saved: ${documents} — export a backup`,
    recovery: "Recovery needed — data preserved",
    localOnly:
      "Local-first: your data is stored only in this browser/app on this device. Export a backup to move it.",
  },
  nav: {
    planner: "Planner",
    reports: "Reports",
    fiveS: "5S Management",
    fiveSShort: "5S",
    setup: "Setup",
  },
  header: {
    actions: "Actions",
    quickActions: "Quick actions",
    quickActionsDescription: "Access import, export, reset, and contact links.",
    export: "Export",
    import: "Import",
    reset: "Reset",
    meetUs: "Meet Us",
    feedbackQuestion: "Your feedback matters — how was your experience?",
    feedbackLike: "Like",
    feedbackDislike: "Dislike",
    connectLinkedIn: "Let’s connect on LinkedIn",
    linkedInProfile: "LinkedIn Profile",
    toggleTheme: "Toggle theme",
    morePillars: (count: number) => `+${count} more planning pillars selected`,
  },
  planner: {
    title: "Your Startup Operating System",
    description:
      "Model how work moves across the startup, who owns each activity, and what someone new must execute to keep the business running.",
    activities: "Activities",
    assigned: "Assigned",
    atRisk: "At Risk",
    critical: "Critical",
    noLanesTitle: "No operating lanes yet",
    noLanesDescription: "Go to Setup to create the parts of your startup you want to plan.",
    goToSetup: "Go to Setup",
    laneActivityCount: (count: number) => `${count} activit${count === 1 ? "y" : "ies"}`,
    emptyLane: "No activities in this lane yet.",
    addActivity: "Add activity",
    addActivityTo: (lane: string) => `Add activity to ${lane}`,
    activityName: "Activity name",
    activityNameIn: (lane: string) => `Activity name in ${lane}`,
    confirmAddActivity: (lane: string) => `Add activity to ${lane}`,
    cancelAddActivity: "Cancel adding activity",
    owner: (name: string) => `Owner: ${name}`,
    noOwner: "No owner assigned",
    rolesCount: (count: number) => `${count} role${count === 1 ? "" : "s"}`,
    openSubtasks: (count: number) => `${count} open`,
    moreWastes: (count: number) => `+${count} more waste tags`,
    timeHours: (hours: number) => `${hours}h`,
    efficiencyShort: (percent: number) => `${percent}% eff.`,
  },
  activityEditor: {
    title: "Edit Activity",
    description:
      "Capture how the activity works, who owns it, and what a future teammate needs to execute.",
    name: "Name",
    businessLane: "Business lane",
    addRolesFirst: "Add roles in Setup before assigning this activity.",
    noRoleSummary: "No role summary yet.",
    assignRole: (name: string) => `Assign ${name} to this activity`,
    step: (index: number) => `Step ${index}`,
    removeSubtask: (title: string) =>
      title.trim() ? `Remove subtask ${title.trim()}` : "Remove subtask",
    subtaskTitlePlaceholder: "e.g. Review weekly cash position",
    addSubtask: "Add subtask",
    leanWaste: "Lean waste risks",
    addMoreForFlow: "Add more activities to define a workflow.",
    connectsTo: (name: string, lane: string) => `Connects to ${name} (${lane})`,
    saveChanges: "Save Changes",
    thisActivity: "This activity",
  },
  setup: {
    lanesTitle: "Operating Lanes",
    lanesDescription: "Define the major business lanes that organize your startup.",
    laneName: "Lane name",
    laneNamePlaceholder: "e.g. Finance & Operations",
    laneColor: "Lane color",
    colorOption: (color: string) => `Lane color ${color}`,
    addLane: "Add lane",
    noLanes: "No stages yet. Add your first one above.",
    laneActivities: (count: number) => `${count} activit${count === 1 ? "y" : "ies"}`,
    removeLane: (name: string) => `Remove lane ${name}`,
    rolesTitle: "Roles & Handoff",
    rolesDescription: "Create roles so each activity can be assigned and transferred clearly.",
    roleName: "Role name",
    roleNamePlaceholder: "e.g. Customer Success Lead",
    roleSummary: "Role summary",
    roleSummaryPlaceholder: "What this role owns or protects in the business",
    addRole: "Add role",
    noRoles: "No roles yet. Add your first one above.",
    noSummary: "No summary yet.",
    usedInActivities: (count: number) => `Used in ${count} activit${count === 1 ? "y" : "ies"}`,
    removeRole: (name: string) => `Remove role ${name}`,
    pillarsTitle: "Planning Pillars",
    pillarsDescription: "Choose the lenses you want visible while shaping the business.",
    selectedPillars: (selected: number, total: number) => `Selected: ${selected} of ${total}`,
  },
  reportsExtra: {
    noDataTitle: "No data to analyze yet",
    noActivitiesTitle: "No planner activities yet",
    emptyDescription:
      "Add startup activities in the Planner tab to see bottlenecks, handoff gaps, and role coverage.",
    goToPlanner: "Go to Planner",
    activities: "Activities",
    progressLabel: (label: string, percent: number) => `${label}: ${percent}%`,
  },
  fiveSExtra: {
    eyebrow: "5S Workspace Discipline",
    title: "Operational clarity from Sort to Sustain",
    description:
      "Capture team actions, keep every improvement visible, and move work through the full 5S cycle with lightweight reporting.",
    totalTasks: "Total Tasks",
    totalTasksShort: "Total tasks",
    completed: "Completed",
    pending: "Pending",
    completionPercent: "Completion %",
    completion: "Completion",
    exportJson: "Export JSON",
    flowTitle: "5S Flow",
    flowDescription: "Follow the team’s improvement loop from triage to habit.",
    sectionComplete: (completed: number, total: number) => `${completed}/${total} complete`,
    summaryTitle: "Summary Panel",
    summaryDescription: "See workload balance and how much of the system is finished.",
    chartLabel: "5S tasks by section, completed and pending",
    chartRow: (section: string, completed: number, pending: number) =>
      `${section}: ${completed} completed, ${pending} pending`,
    sectionSubtitles: {
      sort: "Identify what matters now and remove noise from the workspace.",
      setInOrder: "Place tools, information, and owners where teams can act fast.",
      shine: "Clean up blockers, quality gaps, and friction in execution.",
      standardize: "Turn repeatable wins into shared routines and clear standards.",
      sustain: "Keep habits alive with ownership, cadence, and follow-through.",
    },
    addTaskTo: (section: string) => `Add task to ${section}`,
    fieldForNewTasks: (field: string, section: string) => `${field} for new ${section} tasks`,
    progressLabel: (section: string, percent: number) => `${section} progress: ${percent}%`,
    sectionTaskCount: (completed: number, total: number) =>
      `${completed} of ${total} tasks complete`,
  },
  labels: {
    wastes: {
      transport: "Transport",
      inventory: "Inventory",
      motion: "Motion",
      waiting: "Waiting",
      overproduction: "Overproduction",
      overprocessing: "Overprocessing",
      defects: "Defects",
    },
    responsibility: {
      accountable: {
        label: "Accountable",
        short: "A",
        description: "Owns the outcome and final decision. Exactly one per activity.",
      },
      responsible: {
        label: "Responsible",
        short: "R",
        description: "Executes the work directly. Can be several; does not own the final decision.",
      },
      consulted: {
        label: "Consulted",
        short: "C",
        description: "Advises before important changes.",
      },
      informed: {
        label: "Informed",
        short: "I",
        description: "Needs visibility on progress and changes.",
      },
    },
    subtaskStatus: {
      planned: "Planned",
      active: "Active",
      done: "Done",
    },
    warning: {
      green: "Healthy",
      yellow: "At Risk",
      red: "Critical",
    },
  },
  notFound: {
    code: "404",
    title: "Page not found",
    description: "The page you're looking for doesn't exist or has been moved.",
    goHome: "Go home",
  },
  backup: {
    title: "Backup & portability",
    description:
      "Your data lives only on this device. Download a backup file to keep it safe or move it to another browser or computer — no account or server involved.",
    usage: (kilobytes: number) => `Stored on this device: about ${kilobytes} KB.`,
    downloadBackup: "Download backup",
    exportWorkspace: "Export full workspace",
    restore: "Restore from backup",
    restoreHelp:
      "Restoring replaces the planner, 5S board, and theme with the backup contents. You will see a summary and confirm first; your current data is kept in the backup slots and the restore can be undone.",
    backupDone: "Backup downloaded",
    workspaceExported: "Workspace exported",
    restoreTitle: "Restore this backup?",
    restoreSummary: (
      exportedAt: string,
      schemaVersion: number,
      lanes: number,
      roles: number,
      activities: number,
      fiveSTasks: number,
    ) =>
      `Backup from ${exportedAt} (storage format v${schemaVersion}): ${lanes} lanes, ${roles} roles, ${activities} activities, ${fiveSTasks} 5S tasks.\nRestoring replaces your current planner, 5S board, and theme. Your current data stays in the backup slots, and you can undo right after restoring.`,
    restoreConfirm: "Restore backup",
    restored: "Backup restored",
    restoredRepaired: (count: number) =>
      `Backup restored with ${count} broken reference${count === 1 ? "" : "s"} repaired.`,
    invalid: "That file is not a valid workspace backup. Nothing was changed.",
    unsupported: (schemaVersion: number) =>
      `That backup uses storage format v${schemaVersion}, which is newer than this app understands. Update the app, then restore again. Nothing was changed.`,
    plannerExportNote:
      "The header Export/Import buttons move only the planner document; use the workspace backup to move everything.",
    restoreFailedRolledBack:
      "Restore could not be completed, so nothing was changed: your current data is exactly as it was. Export a backup, free up space, then try again.",
    restoreRecoveryPending:
      "Restore was interrupted and recovery is still pending. Your data is preserved and saving is paused — export a backup, free up space, then reload the app.",
    restoreInterruptedRolledBack:
      "A previous restore was interrupted, so your data was rolled back to exactly how it was before that restore.",
  },
} as const;
