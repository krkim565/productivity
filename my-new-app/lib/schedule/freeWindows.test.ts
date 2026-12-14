import { describe, it, expect } from "vitest";
import { feasibilityProblems, freeWindows } from "./freeWindows";
import type { Goal, Unavailable } from "./validator";

describe("freeWindows", () => {
  it("gives the whole day when nothing is blocked", () => {
    const w = freeWindows([]);
    expect(w).toHaveLength(7);
    expect(w[3]).toEqual([{ start: "06:00", end: "22:00" }]);
  });

  it("cuts unavailable time out of the day", () => {
    const w = freeWindows([{ day: 1, start: "09:00", end: "17:00" }]);
    expect(w[1]).toEqual([
      { start: "06:00", end: "09:00" },
      { start: "17:00", end: "22:00" },
    ]);
    expect(w[2]).toEqual([{ start: "06:00", end: "22:00" }]); // other days untouched
  });

  it("merges overlapping and unsorted blocks, and clips to the day", () => {
    const blocked: Unavailable[] = [
      { day: 2, start: "12:00", end: "14:00" },
      { day: 2, start: "05:00", end: "07:00" }, // starts before 06:00
      { day: 2, start: "13:00", end: "15:00" }, // overlaps the first
      { day: 2, start: "21:00", end: "23:30" }, // runs past 22:00
    ];
    expect(freeWindows(blocked)[2]).toEqual([
      { start: "07:00", end: "12:00" },
      { start: "15:00", end: "21:00" },
    ]);
  });

  it("returns no windows for a fully blocked day", () => {
    expect(freeWindows([{ day: 0, start: "00:00", end: "23:59" }])[0]).toEqual([]);
  });
});

describe("feasibilityProblems", () => {
  const daily: Goal = { id: "sd", title: "System design", durationMin: 30, cadence: "daily" };
  const weekly: Goal = { id: "m", title: "Mindset", durationMin: 90, cadence: "weekly", timesPerWeek: 2 };

  it("finds no problems when there is room", () => {
    expect(feasibilityProblems([daily, weekly], freeWindows([]))).toEqual([]);
  });

  it("flags a daily goal that can't fit on some day", () => {
    const windows = freeWindows([{ day: 6, start: "06:00", end: "21:45" }]); // Saturday: 15 min free
    const problems = feasibilityProblems([daily], windows);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("Saturday");
  });

  it("flags a weekly goal with no slot long enough on any day", () => {
    const blocked: Unavailable[] = [0, 1, 2, 3, 4, 5, 6].map((d) => ({
      day: d as Unavailable["day"],
      start: "07:00",
      end: "21:00",
    })); // only 60-minute windows left
    expect(feasibilityProblems([weekly], freeWindows(blocked))).toHaveLength(1);
  });
});
