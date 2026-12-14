/**
 * Pure helpers for the weekly calendar view: start-date math and where a
 * block sits on the time grid. No React here, so they're easy to test.
 *
 * Dates are "YYYY-MM-DD" strings in the user's local time zone.
 */

import { DAY_END, DAY_START } from "./freeWindows";
import { toMinutes } from "./validator";

/** How many weeks the weekly template repeats. */
export const WEEKS = 8;

const GRID_START = toMinutes(DAY_START)!;
const GRID_END = toMinutes(DAY_END)!;

/** Whole hours shown down the side of the calendar, e.g. [6, 7, ..., 21]. */
export const HOURS = Array.from(
  { length: (GRID_END - GRID_START) / 60 },
  (_, i) => GRID_START / 60 + i,
);

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDateKey(value: unknown): value is string {
  return typeof value === "string" && DATE_RE.test(value) && !Number.isNaN(parseDateKey(value).getTime());
}

/** Local calendar date -> "YYYY-MM-DD". */
export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** "YYYY-MM-DD" -> local midnight on that date. */
export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** The challenge starts on a Sunday: today if today is Sunday, otherwise the next one. */
export function firstSunday(from: Date): string {
  const date = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  date.setDate(date.getDate() + ((7 - date.getDay()) % 7));
  return toDateKey(date);
}

/** "2026-12-20" -> "Sunday, Dec 20, 2026". */
export function formatStartDate(key: string): string {
  return parseDateKey(key).toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/** "6 AM", "12 PM", "9 PM". */
export function formatHour(hour: number): string {
  const suffix = hour < 12 ? "AM" : "PM";
  return `${hour % 12 === 0 ? 12 : hour % 12} ${suffix}`;
}

/** "07:30" -> "7:30 AM". */
export function formatTime(time: string): string {
  const [h, m] = time.split(":").map(Number);
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/**
 * Where a start-end range sits on the grid, as percentages of the grid's height.
 * Ranges are clipped to the visible hours; returns null if nothing is visible.
 */
export function gridPosition(start: string, end: string): { top: number; height: number } | null {
  const s = toMinutes(start);
  const e = toMinutes(end);
  if (s === null || e === null) return null;
  const from = Math.max(s, GRID_START);
  const to = Math.min(e, GRID_END);
  if (to <= from) return null;
  const span = GRID_END - GRID_START;
  return { top: ((from - GRID_START) / span) * 100, height: ((to - from) / span) * 100 };
}
