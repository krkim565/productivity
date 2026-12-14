import { describe, it, expect } from "vitest";
import { parseSetup, STORAGE_VERSION, type GoalSetup } from "./storage";

const setup: GoalSetup = {
  goals: [
    { id: "goal-1", title: "System design", durationMin: 30, cadence: "daily" },
    { id: "goal-2", title: "Mindset session", durationMin: 45, cadence: "weekly", timesPerWeek: 3 },
  ],
  unavailable: [{ day: 1, start: "09:00", end: "17:00" }],
};

const wrap = (value: unknown) => JSON.stringify(value);

describe("parseSetup", () => {
  it("round-trips a saved setup", () => {
    expect(parseSetup(wrap({ version: STORAGE_VERSION, setup }))).toEqual(setup);
  });

  it("returns null when nothing is saved", () => {
    expect(parseSetup(null)).toBeNull();
    expect(parseSetup("")).toBeNull();
  });

  it("returns null for corrupt JSON", () => {
    expect(parseSetup("{not json")).toBeNull();
  });

  it("returns null for data saved by an older version", () => {
    expect(parseSetup(wrap({ version: STORAGE_VERSION - 1, setup }))).toBeNull();
    expect(parseSetup(wrap(setup))).toBeNull(); // no version wrapper at all
  });

  it("returns null when the shape is wrong", () => {
    const weeklyWithoutCount = {
      ...setup,
      goals: [{ id: "g", title: "x", durationMin: 30, cadence: "weekly" }],
    };
    const badTime = { ...setup, unavailable: [{ day: 1, start: "9am", end: "17:00" }] };
    const badDay = { ...setup, unavailable: [{ day: 7, start: "09:00", end: "17:00" }] };
    for (const s of [weeklyWithoutCount, badTime, badDay]) {
      expect(parseSetup(wrap({ version: STORAGE_VERSION, setup: s }))).toBeNull();
    }
  });
});
