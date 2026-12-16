import { DEFAULT_CURRENCY } from "../../config/app-config";
import { STRINGS } from "../../config/i18n-en";
import { RESPONSIBILITY_META } from "./constants";
import type { Activity, CurrencyCode, Role } from "./types";

/** Format a cost with the workspace currency label (never converts). */
export const formatMoney = (value: number, currency: CurrencyCode = DEFAULT_CURRENCY) =>
  `${currency} ${value.toLocaleString()}`;

/** Collision-resistant ID (crypto UUID where available). */
export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

/** Download text content as a file (exports, corrupt-payload rescue). */
export function downloadTextFile(filename: string, text: string) {
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function getRoleName(roles: Role[], roleId: string | null | undefined) {
  return roles.find((role) => role.id === roleId)?.name ?? STRINGS.common.unassigned;
}

export function getPrimaryRoleAssignment(activity: Activity) {
  return (
    activity.roles.find((assignment) => assignment.responsibility === "accountable") ||
    activity.roles.find((assignment) => assignment.responsibility === "responsible") ||
    activity.roles[0] ||
    null
  );
}

export function getPrimaryRoleShort(activity: Activity) {
  const primaryRole = getPrimaryRoleAssignment(activity);
  return primaryRole ? RESPONSIBILITY_META[primaryRole.responsibility].short : "?";
}

/** Round to 2 decimal places for display (thresholds, variances). */
export const round2 = (value: number) => Math.round(value * 100) / 100;
