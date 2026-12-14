import { describe, it, expect } from "vitest";
import {
  HOURS,
  firstSunday,
  formatHour,
  formatStartDate,
  formatTime,
  gridPosition,
  isDateKey,
  parseDateKey,
  toDateKey,
} from "./calendar";

describe("firstSunday", () => {
  it("returns the same day when it is already Sunday", () => {
    expect(firstSunday(new Date(2026, 11, 20, 15, 30))).toBe("2026-12-20");
  });

  it("returns the next Sunday otherwise", () => {
    expect(firstSunday(new Date(2026, 11, 14))).toBe("2026-12-20"); // Monday
    expect(firstSunday(new Date(2026, 11, 19, 23, 59))).toBe("2026-12-20"); // Saturday night
  });

  it("crosses month and year boundaries", () => {
    expect(firstSunday(new Date(2026, 11, 28))).toBe("2027-01-03");
  });
});

describe("date keys", () => {
  it("round-trips through parseDateKey/toDateKey", () => {
    expect(toDateKey(parseDateKey("2027-02-07"))).toBe("2027-02-07");
  });

  it("recognises valid keys only", () => {
    expect(isDateKey("2026-12-20")).toBe(true);
    expect(isDateKey("2026-12-20T00:00")).toBe(false);
    expect(isDateKey(20261220)).toBe(false);
  });

  it("formats the start date for the label", () => {
    expect(formatStartDate("2026-12-20")).toBe("Sunday, Dec 20, 2026");
  });
});

describe("time formatting", () => {
  it("formats hours and times in 12-hour style", () => {
    expect(formatHour(6)).toBe("6 AM");
    expect(formatHour(12)).toBe("12 PM");
    expect(formatHour(21)).toBe("9 PM");
    expect(formatTime("07:05")).toBe("7:05 AM");
    expect(formatTime("00:30")).toBe("12:30 AM");
    expect(formatTime("18:45")).toBe("6:45 PM");
  });

  it("lists every hour from 6 AM up to (not including) 10 PM", () => {
    expect(HOURS[0]).toBe(6);
    expect(HOURS.at(-1)).toBe(21);
    expect(HOURS).toHaveLength(16);
  });
});

describe("gridPosition", () => {
  it("places a block relative to the 06:00-22:00 grid", () => {
    // 16 h grid: 07:00 is 1/16 down, 30 min is 1/32 tall.
    expect(gridPosition("07:00", "07:30")).toEqual({ top: 6.25, height: 3.125 });
    expect(gridPosition("06:00", "22:00")).toEqual({ top: 0, height: 100 });
  });

  it("clips ranges that run past the visible hours", () => {
    expect(gridPosition("05:00", "07:00")).toEqual({ top: 0, height: 6.25 });
    expect(gridPosition("21:00", "23:00")).toEqual({ top: 93.75, height: 6.25 });
  });

  it("returns null for ranges that are invisible or malformed", () => {
    expect(gridPosition("22:00", "23:30")).toBeNull();
    expect(gridPosition("bad", "07:00")).toBeNull();
  });
});
