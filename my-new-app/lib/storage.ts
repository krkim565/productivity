/**
 * Browser-only persistence for MVP 0 (no database yet).
 *
 * Everything lives under one localStorage key, wrapped with a version number.
 * If the saved shape ever changes, bump STORAGE_VERSION: old data then fails
 * to parse and the app starts fresh instead of crashing on it.
 */

import type { Goal, Unavailable } from "./schedule/validator";

export type GoalSetup = { goals: Goal[]; unavailable: Unavailable[] };

export const STORAGE_KEY = "goal-setup";
export const STORAGE_VERSION = 1;

type Stored = { version: typeof STORAGE_VERSION; setup: GoalSetup };

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function isGoal(g: unknown): g is Goal {
  if (typeof g !== "object" || g === null) return false;
  const o = g as Record<string, unknown>;
  if (typeof o.id !== "string" || typeof o.title !== "string") return false;
  if (typeof o.durationMin !== "number" || o.durationMin <= 0) return false;
  if (o.cadence === "daily") return true;
  return o.cadence === "weekly" && typeof o.timesPerWeek === "number" && o.timesPerWeek > 0;
}

function isUnavailable(u: unknown): u is Unavailable {
  if (typeof u !== "object" || u === null) return false;
  const o = u as Record<string, unknown>;
  return (
    Number.isInteger(o.day) &&
    (o.day as number) >= 0 &&
    (o.day as number) <= 6 &&
    typeof o.start === "string" &&
    typeof o.end === "string" &&
    TIME_RE.test(o.start) &&
    TIME_RE.test(o.end)
  );
}

/** Parse a raw localStorage value. Returns null for missing, corrupt, or outdated data. */
export function parseSetup(raw: string | null): GoalSetup | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof data !== "object" || data === null) return null;
  const { version, setup } = data as Partial<Stored>;
  if (version !== STORAGE_VERSION || typeof setup !== "object" || setup === null) return null;
  const { goals, unavailable } = setup;
  if (!Array.isArray(goals) || goals.length < 1 || goals.length > 3 || !goals.every(isGoal)) return null;
  if (!Array.isArray(unavailable) || !unavailable.every(isUnavailable)) return null;
  return { goals, unavailable };
}

export function loadSetup(): GoalSetup | null {
  try {
    return parseSetup(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return null; // storage blocked (e.g. some private-browsing modes)
  }
}

/** Returns false if the browser refused to save (storage full or blocked). */
export function saveSetup(setup: GoalSetup): boolean {
  try {
    const stored: Stored = { version: STORAGE_VERSION, setup };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    return true;
  } catch {
    return false;
  }
}

export function clearSetup(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // nothing to clear if storage is unavailable
  }
}
