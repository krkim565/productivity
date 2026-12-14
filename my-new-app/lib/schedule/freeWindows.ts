/**
 * Works out when the user is free each day, so the model is handed open slots
 * instead of having to subtract unavailable times itself (a common failure).
 */

import { toMinutes, type Goal, type Unavailable } from "./validator";

export type Window = { start: string; end: string };

/** Hours we schedule within. Nobody wants system design at 3am. */
export const DAY_START = "06:00";
export const DAY_END = "22:00";

export const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function fromMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Free windows for each day (index 0 = Sunday), inside DAY_START-DAY_END. */
export function freeWindows(unavailable: Unavailable[]): Window[][] {
  const dayStart = toMinutes(DAY_START)!;
  const dayEnd = toMinutes(DAY_END)!;

  return [0, 1, 2, 3, 4, 5, 6].map((day) => {
    const busy = unavailable
      .filter((u) => u.day === day)
      .map((u) => [toMinutes(u.start), toMinutes(u.end)] as const)
      .filter((r): r is readonly [number, number] => r[0] !== null && r[1] !== null && r[1] > r[0])
      .sort((a, b) => a[0] - b[0]);

    const windows: Window[] = [];
    let cursor = dayStart;
    for (const [start, end] of busy) {
      if (start > cursor) windows.push({ start: fromMinutes(cursor), end: fromMinutes(Math.min(start, dayEnd)) });
      cursor = Math.max(cursor, end);
      if (cursor >= dayEnd) break;
    }
    if (cursor < dayEnd) windows.push({ start: fromMinutes(cursor), end: fromMinutes(dayEnd) });
    return windows.filter((w) => toMinutes(w.end)! > toMinutes(w.start)!);
  });
}

/**
 * Cheap pre-check before spending API calls: is there obviously no room?
 * Returns human-readable problems; empty means "worth asking the model".
 * Not a full packing check: goals could still fail to fit together.
 */
export function feasibilityProblems(goals: Goal[], windows: Window[][]): string[] {
  const longest = windows.map((ws) =>
    ws.reduce((max, w) => Math.max(max, toMinutes(w.end)! - toMinutes(w.start)!), 0),
  );
  const problems: string[] = [];

  for (const goal of goals) {
    if (goal.cadence === "daily") {
      const noRoom = [0, 1, 2, 3, 4, 5, 6].filter((d) => longest[d] < goal.durationMin);
      if (noRoom.length > 0) {
        problems.push(
          `"${goal.title}" needs ${goal.durationMin} free minutes every day, but there isn't room on ` +
            `${noRoom.map((d) => DAY_NAMES[d]).join(", ")}.`,
        );
      }
    } else {
      const daysWithRoom = longest.filter((m) => m >= goal.durationMin).length;
      if (daysWithRoom === 0) {
        problems.push(`"${goal.title}" needs a ${goal.durationMin}-minute free slot, but no day has one.`);
      }
    }
  }
  return problems;
}
