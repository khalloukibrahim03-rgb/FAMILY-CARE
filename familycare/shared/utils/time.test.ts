// Time utilities + permission normalization (deny-by-default).
import { isValidDateString, yearlyOccurrences } from "./time";
import { formatDate } from "./time";
import { normalizeMemberPermissions } from "@/features/family/schemas";
import { clockTime, formatDuration, relativeTime, utcDayStartIso, utcToday } from "./time";

describe("relativeTime", () => {
  const now = new Date("2026-12-05T12:00:00.000Z");

  it("labels anything under a minute as now", () => {
    expect(relativeTime("2026-12-05T11:59:30.000Z", now)).toBe("now");
  });

  it("formats minutes, hours and days compactly", () => {
    expect(relativeTime("2026-12-05T11:58:00.000Z", now)).toBe("2m");
    expect(relativeTime("2026-12-05T10:00:00.000Z", now)).toBe("2h");
    expect(relativeTime("2026-12-03T12:00:00.000Z", now)).toBe("2d");
  });

  it("switches to a date after a week", () => {
    expect(relativeTime("2026-11-20T12:00:00.000Z", now)).toMatch(/Nov/);
  });

  it("returns an empty string for invalid input", () => {
    expect(relativeTime("not-a-date", now)).toBe("");
  });
});

describe("utcToday / utcDayStartIso", () => {
  it("derives the UTC date regardless of local offset", () => {
    const d = new Date("2026-12-05T01:30:00.000+02:00"); // 23:30Z previous day
    expect(utcToday(d)).toBe("2026-12-04");
    expect(utcDayStartIso(d)).toBe("2026-12-04T00:00:00.000Z");
  });
});

describe("clockTime / formatDuration", () => {
  it("formats a clock time", () => {
    expect(clockTime("2026-12-05T09:07:00.000Z")).toMatch(/9/);
  });

  it("formats durations as m:ss", () => {
    expect(formatDuration(42)).toBe("0:42");
    expect(formatDuration(387)).toBe("6:27");
    expect(formatDuration(null)).toBe("");
    expect(formatDuration(-3)).toBe("");
  });
});

describe("normalizeMemberPermissions", () => {
  it("denies everything for missing or partial jsonb", () => {
    expect(normalizeMemberPermissions(undefined)).toEqual({
      viewCheckins: false,
      viewRequests: false,
    });
    expect(normalizeMemberPermissions({ viewCheckins: true })).toEqual({
      viewCheckins: true,
      viewRequests: false,
    });
  });

  it("never treats truthy strings as enabled", () => {
    expect(normalizeMemberPermissions({ viewRequests: "true" }).viewRequests).toBe(false);
  });
});


describe("isValidDateString", () => {
  it("accepts valid dates including leap days", () => {
    expect(isValidDateString("2024-02-29")).toBe(true);
    expect(isValidDateString("2026-12-07")).toBe(true);
  });
  it("rejects malformed and impossible dates", () => {
    expect(isValidDateString("2026-02-29")).toBe(false);
    expect(isValidDateString("2026-04-31")).toBe(false);
    expect(isValidDateString("2026-13-01")).toBe(false);
    expect(isValidDateString("2026-1-01")).toBe(false);
    expect(isValidDateString("")).toBe(false);
  });
});


describe("yearlyOccurrences", () => {
  it("expands a yearly event across the previous and next two calendar years", () => {
    expect(yearlyOccurrences("2020-05-14", "yearly", "2026-12-07")).toEqual([
      "2025-05-14", "2026-05-14", "2027-05-14", "2028-05-14",
    ]);
  });
  it("keeps one-time events on their original date", () => {
    expect(yearlyOccurrences("2020-05-14", "none", "2026-12-07")).toEqual(["2020-05-14"]);
  });
  it("skips February 29 in non-leap years", () => {
    expect(yearlyOccurrences("2024-02-29", "yearly", "2026-01-01")).toEqual([
      "2028-02-29",
    ]);
  });
  it("returns no occurrences for invalid source or current dates", () => {
    expect(yearlyOccurrences("2026-02-30", "yearly", "2026-01-01")).toEqual([]);
    expect(yearlyOccurrences("2026-02-01", "yearly", "not-a-date")).toEqual([]);
  });
});


describe("formatDate", () => {
  it("formats date-only values in UTC so device offsets cannot shift the day", () => {
    expect(formatDate("2026-12-07")).toBe("Dec 7");
  });
});
