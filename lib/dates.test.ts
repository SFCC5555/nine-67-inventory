import { describe, expect, it } from "vitest";
import { addDays, daysBetween, formatAhead, formatDay, weekday } from "./dates";

describe("dates (tests run in Ecuador's time zone, UTC-5)", () => {
  it("really runs in UTC-5", () => {
    expect(new Date("2026-12-15T00:00:00Z").getTimezoneOffset()).toBe(300);
  });

  it("shows the same day it stores, not the day before", () => {
    expect(formatDay("2026-12-15")).toBe("Dec 15, 2026");
    expect(formatDay("2027-01-01", { year: false })).toBe("Jan 1");
    // The bug this avoids: a local Date shows Dec 14 in Ecuador.
    expect(new Date("2026-12-15").toLocaleDateString("en-US")).toBe("12/14/2026");
  });

  it("adds and counts days across month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(daysBetween("2026-12-15", "2027-01-14")).toBe(30);
    expect(weekday("2026-12-15")).toBe(2); // Tuesday
  });
});

describe("formatAhead", () => {
  it("drops the year for dates within about six months, keeps it further out", () => {
    expect(formatAhead("2027-02-17", "2026-12-15")).toBe("Feb 17");
    expect(formatAhead("2027-11-13", "2026-12-15")).toBe("Nov 13, 2027");
  });
});
