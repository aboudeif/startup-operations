import { describe, expect, it } from "vitest";
import { STRINGS } from "../../config/i18n-en";
import { createActivity } from "./domain";
import { createRole } from "./documentation";
import {
  formatMoney,
  getPrimaryRoleAssignment,
  getPrimaryRoleShort,
  getRoleName,
  round2,
  uid,
} from "./helpers";

/** M8 coverage: display helpers used across cards and reports. */

describe("uid", () => {
  it("generates unique non-empty IDs at scale", () => {
    const ids = new Set(Array.from({ length: 5000 }, () => uid()));
    expect(ids.size).toBe(5000);
    expect([...ids].every((id) => id.length > 0)).toBe(true);
  });
});

describe("formatMoney", () => {
  it("labels amounts with the workspace currency without converting", () => {
    expect(formatMoney(1500, "USD")).toContain("USD");
    expect(formatMoney(1500, "USD")).toContain("1,500");
    expect(formatMoney(0)).toContain("EGP");
  });
});

describe("getRoleName", () => {
  const roles = [createRole("r1", "Founder")];
  it("resolves known roles and falls back to Unassigned", () => {
    expect(getRoleName(roles, "r1")).toBe("Founder");
    expect(getRoleName(roles, "missing")).toBe(STRINGS.common.unassigned);
    expect(getRoleName(roles, null)).toBe(STRINGS.common.unassigned);
    expect(getRoleName(roles, undefined)).toBe(STRINGS.common.unassigned);
  });
});

describe("getPrimaryRoleAssignment", () => {
  it("prefers Accountable, then Responsible, then any assignment", () => {
    const base = createActivity({ id: "a1", name: "a1", typeId: "t1" });
    expect(getPrimaryRoleAssignment(base)).toBeNull();
    expect(getPrimaryRoleShort(base)).toBe("?");

    const consultedOnly = {
      ...base,
      roles: [{ roleId: "r3", responsibility: "consulted" as const }],
    };
    expect(getPrimaryRoleAssignment(consultedOnly)?.roleId).toBe("r3");

    const mixed = {
      ...base,
      roles: [
        { roleId: "r2", responsibility: "responsible" as const },
        { roleId: "r1", responsibility: "accountable" as const },
      ],
    };
    expect(getPrimaryRoleAssignment(mixed)?.roleId).toBe("r1");
    expect(getPrimaryRoleShort(mixed)).toBe("A");
  });
});

describe("round2", () => {
  it("rounds to two decimals", () => {
    expect(round2(1.234)).toBe(1.23);
    expect(round2(1.2351)).toBe(1.24);
    expect(round2(2)).toBe(2);
  });
});
