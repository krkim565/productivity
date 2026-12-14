import { describe, it, expect } from "vitest";
import { validateSchedule, countByRule, toMinutes, type Block, type Goal, type Unavailable } from "./validator";

// Mirrors the real challenge: system design daily (30 min), mindset 3x/week (45 min).
const goals: Goal[] = [
  { id: "sd", title: "System design", durationMin: 30, cadence: "daily" },
  { id: "mind", title: "Mindset session", durationMin: 45, cadence: "weekly", timesPerWeek: 3 },
];

// Busy weekdays 09:00-17:00.
const unavailable: Unavailable[] = [1, 2, 3, 4, 5].map((day) => ({
  day: day as Unavailable["day"],
  start: "09:00",
  end: "17:00",
}));

// A known-good template: system design every morning, mindset Mon/Wed/Fri evening.
function goodSchedule(): Block[] {
  const daily = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ goalId: "sd", day, start: "07:00", end: "07:30" }));
  const weekly = [1, 3, 5].map((day) => ({ goalId: "mind", day, start: "18:00", end: "18:45" }));
  return [...daily, ...weekly];
}

const rules = (blocks: Block[]) => validateSchedule(blocks, goals, unavailable).errors.map((e) => e.rule);

describe("toMinutes", () => {
  it("parses valid times and rejects bad ones", () => {
    expect(toMinutes("00:00")).toBe(0);
    expect(toMinutes("09:30")).toBe(570);
    expect(toMinutes("23:59")).toBe(1439);
    expect(toMinutes("24:00")).toBeNull();
    expect(toMinutes("9:30")).toBeNull();
    expect(toMinutes("9am")).toBeNull();
  });
});

describe("validateSchedule", () => {
  it("accepts a valid schedule", () => {
    const result = validateSchedule(goodSchedule(), goals, unavailable);
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
  });

  it("flags malformed blocks without cascading into other rules for that block", () => {
    const blocks = goodSchedule();
    blocks.push({ goalId: "mind", day: 7, start: "18:00", end: "18:45" }); // no day 7
    blocks.push({ goalId: "mind", day: 6, start: "19:00", end: "18:00" }); // ends before it starts
    expect(rules(blocks)).toEqual(["INVALID_BLOCK", "INVALID_BLOCK"]);
  });

  it("flags blocks for goals that don't exist", () => {
    const blocks = goodSchedule();
    blocks.push({ goalId: "meditation", day: 6, start: "10:00", end: "10:30" });
    expect(rules(blocks)).toEqual(["UNKNOWN_GOAL"]);
  });

  it("flags blocks whose length doesn't match the goal", () => {
    const blocks = goodSchedule();
    blocks[0] = { ...blocks[0], end: "08:00" }; // 60 min instead of 30
    expect(rules(blocks)).toEqual(["WRONG_DURATION"]);
  });

  it("flags blocks during unavailable time, including partial overlap", () => {
    const blocks = goodSchedule();
    blocks[1] = { goalId: "sd", day: 1, start: "16:45", end: "17:15" }; // Monday, straddles 17:00
    expect(rules(blocks)).toEqual(["UNAVAILABLE_CONFLICT"]);
  });

  it("allows a block that ends exactly when unavailability starts", () => {
    const blocks = goodSchedule();
    blocks[1] = { goalId: "sd", day: 1, start: "08:30", end: "09:00" };
    expect(rules(blocks)).toEqual([]);
  });

  it("flags blocks that overlap each other", () => {
    const blocks = goodSchedule();
    blocks[7] = { goalId: "mind", day: 1, start: "07:15", end: "08:00" }; // collides with 07:00-07:30
    expect(rules(blocks)).toEqual(["OVERLAP"]);
  });

  it("flags a daily goal that is missing on a day", () => {
    const blocks = goodSchedule().filter((b) => !(b.goalId === "sd" && b.day === 0));
    const result = validateSchedule(blocks, goals, unavailable);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toMatchObject({ rule: "DAILY_COUNT", goalId: "sd", day: 0 });
  });

  it("flags a daily goal scheduled twice on one day", () => {
    const blocks = goodSchedule();
    blocks.push({ goalId: "sd", day: 6, start: "20:00", end: "20:30" });
    expect(rules(blocks)).toEqual(["DAILY_COUNT"]);
  });

  it("flags a weekly goal scheduled too few or too many times", () => {
    const tooFew = goodSchedule().filter((b) => !(b.goalId === "mind" && b.day === 5));
    expect(rules(tooFew)).toEqual(["WEEKLY_COUNT"]);

    const tooMany = goodSchedule();
    tooMany.push({ goalId: "mind", day: 6, start: "10:00", end: "10:45" });
    expect(rules(tooMany)).toEqual(["WEEKLY_COUNT"]);
  });

  it("reports every problem in a badly broken schedule", () => {
    const result = validateSchedule([], goals, unavailable);
    expect(result.valid).toBe(false);
    expect(countByRule(result.errors)).toEqual({ DAILY_COUNT: 7, WEEKLY_COUNT: 1 });
  });
});