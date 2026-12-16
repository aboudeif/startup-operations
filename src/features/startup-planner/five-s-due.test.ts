import { describe, expect, it } from "vitest";
import {
  createFiveSTask,
  daysBetweenIsoDays,
  fiveSDaysOverdue,
  fiveSDueStatus,
  sanitizeDueDate,
  sanitizePriority,
} from "./5sService";

/** M8 coverage: 5S due-date rules (local calendar days, real dates only). */

describe("sanitizeDueDate", () => {
  it("accepts real ISO calendar dates including leap day", () => {
    expect(sanitizeDueDate("2026-12-16")).toBe("2026-12-16");
    expect(sanitizeDueDate("2028-02-29")).toBe("2028-02-29");
  });
  it("rejects impossible dates and non-ISO shapes", () => {
    for (const value of [
      "2026-02-30",
      "2026-13-01",
      "2026-00-10",
      "16/12/2026",
      "2026-12-16T00:00:00Z",
      "",
      null,
      20261216,
    ]) {
      expect(sanitizeDueDate(value)).toBeNull();
    }
  });
});

describe("sanitizePriority", () => {
  it("keeps valid priorities and defaults the rest to medium", () => {
    expect(sanitizePriority("high")).toBe("high");
    expect(sanitizePriority("urgent")).toBe("medium");
    expect(sanitizePriority(undefined)).toBe("medium");
  });
});

describe("daysBetweenIsoDays", () => {
  it("counts whole days across month and year boundaries, signed", () => {
    expect(daysBetweenIsoDays("2026-12-16", "2026-12-16")).toBe(0);
    expect(daysBetweenIsoDays("2026-12-30", "2027-01-02")).toBe(3);
    expect(daysBetweenIsoDays("2027-01-02", "2026-12-30")).toBe(-3);
    expect(daysBetweenIsoDays("2028-02-28", "2028-03-01")).toBe(2);
  });
});

describe("fiveSDueStatus / fiveSDaysOverdue", () => {
  const today = "2026-12-16";
  it("classifies overdue, due-today, upcoming, none, and completed", () => {
    expect(fiveSDueStatus(createFiveSTask("t", { dueDate: "2026-12-10" }), today)).toBe("overdue");
    expect(fiveSDueStatus(createFiveSTask("t", { dueDate: today }), today)).toBe("due-today");
    expect(fiveSDueStatus(createFiveSTask("t", { dueDate: "2026-12-20" }), today)).toBe("upcoming");
    expect(fiveSDueStatus(createFiveSTask("t"), today)).toBe("none");
    expect(
      fiveSDueStatus(createFiveSTask("t", { dueDate: "2026-12-10", completed: true }), today),
    ).toBe("completed");
  });
  it("counts days overdue only for open overdue tasks", () => {
    expect(fiveSDaysOverdue(createFiveSTask("t", { dueDate: "2026-12-10" }), today)).toBe(6);
    expect(fiveSDaysOverdue(createFiveSTask("t", { dueDate: today }), today)).toBe(0);
    expect(
      fiveSDaysOverdue(createFiveSTask("t", { dueDate: "2026-12-10", completed: true }), today),
    ).toBe(0);
  });
});
