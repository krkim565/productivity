import { describe, it, expect } from "vitest";
import { buildPrompt, generateSchedule, parseBlocks, type Ask, type Message } from "./generate";
import type { Block, Goal, Unavailable } from "./validator";

const goals: Goal[] = [
  { id: "goal-1", title: "System design", durationMin: 30, cadence: "daily" },
  { id: "goal-2", title: "Mindset session", durationMin: 45, cadence: "weekly", timesPerWeek: 3 },
];
const unavailable: Unavailable[] = [1, 2, 3, 4, 5].map((d) => ({
  day: d as Unavailable["day"],
  start: "09:00",
  end: "17:00",
}));

const good: Block[] = [
  ...[0, 1, 2, 3, 4, 5, 6].map((day) => ({ goalId: "goal-1", day, start: "07:00", end: "07:30" })),
  ...[1, 3, 5].map((day) => ({ goalId: "goal-2", day, start: "18:00", end: "18:45" })),
];
const missingOneMindset = good.slice(0, -1);

const json = (blocks: Block[]) => JSON.stringify({ blocks });

/** A fake model that replies with the given texts in order, and records what it was sent. */
function fakeModel(replies: string[]) {
  const calls: Message[][] = [];
  const ask: Ask = async (conversation) => {
    calls.push([...conversation]);
    const reply = replies[calls.length - 1];
    if (reply === undefined) throw new Error("fake model called too many times");
    return reply;
  };
  return { ask, calls };
}

describe("buildPrompt", () => {
  it("includes goal ids, cadence, and free windows instead of raw unavailability", () => {
    const prompt = buildPrompt(goals, unavailable);
    expect(prompt).toContain('id "goal-1"');
    expect(prompt).toContain("exactly 3 times per week");
    expect(prompt).toContain("Monday (day 1): 06:00-09:00, 17:00-22:00");
    expect(prompt).toContain("Sunday (day 0): 06:00-22:00");
  });
});

describe("parseBlocks", () => {
  it("parses plain and fenced JSON", () => {
    expect(parseBlocks(json(good))).toEqual(good);
    expect(parseBlocks("```json\n" + json(good) + "\n```")).toEqual(good);
  });

  it("drops extra fields", () => {
    expect(parseBlocks(JSON.stringify({ blocks: [{ ...good[0], note: "hi" }] }))).toEqual([good[0]]);
  });

  it("rejects non-JSON and the wrong shape", () => {
    expect(parseBlocks("Sure! Here is your schedule")).toBeNull();
    expect(parseBlocks(JSON.stringify(good))).toBeNull(); // bare array, no "blocks"
    expect(parseBlocks(JSON.stringify({ blocks: [{ goalId: "goal-1", day: "Mon" }] }))).toBeNull();
  });
});

describe("generateSchedule", () => {
  it("passes on the first try", async () => {
    const model = fakeModel([json(good)]);
    const result = await generateSchedule(goals, unavailable, model.ask);
    expect(result).toMatchObject({ ok: true, blocks: good });
    expect(result.attempts).toEqual([{ attempt: 1, valid: true, badJson: false, errorCounts: {} }]);
  });

  it("sends validator errors back and passes on a retry", async () => {
    const model = fakeModel([json(missingOneMindset), json(good)]);
    const result = await generateSchedule(goals, unavailable, model.ask);

    expect(result.ok).toBe(true);
    expect(result.attempts.map((a) => a.errorCounts)).toEqual([{ WEEKLY_COUNT: 1 }, {}]);

    // Second call carries the whole conversation: prompt, bad reply, feedback.
    const second = model.calls[1];
    expect(second.map((m) => m.role)).toEqual(["user", "model", "user"]);
    expect(second[2].text).toContain('Weekly goal "Mindset session" is scheduled 2x (expected 3)');
  });

  it("recovers from a reply that isn't JSON", async () => {
    const model = fakeModel(["not json", json(good)]);
    const result = await generateSchedule(goals, unavailable, model.ask);
    expect(result.ok).toBe(true);
    expect(result.attempts[0]).toMatchObject({ valid: false, badJson: true });
  });

  it("gives up after 3 attempts", async () => {
    const model = fakeModel([json(missingOneMindset), "nope", json(missingOneMindset)]);
    const result = await generateSchedule(goals, unavailable, model.ask);
    expect(result.ok).toBe(false);
    expect(result.attempts).toHaveLength(3);
    expect(model.calls).toHaveLength(3);
  });

  it("lets model errors (network, auth) propagate to the caller", async () => {
    const ask: Ask = async () => {
      throw new Error("network down");
    };
    await expect(generateSchedule(goals, unavailable, ask)).rejects.toThrow("network down");
  });
});
