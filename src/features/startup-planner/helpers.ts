import { CURRENCY_LABEL } from "../../config/app-config";
import { RESPONSIBILITY_META } from "./constants";
import type { Activity, Role } from "./types";

export const formatEgp = (value: number) => `${CURRENCY_LABEL} ${value.toLocaleString()}`;
export const uid = () => Math.random().toString(36).slice(2, 10);

export function getRoleName(roles: Role[], roleId: string | null | undefined) {
  return roles.find((role) => role.id === roleId)?.name ?? "Unassigned";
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
