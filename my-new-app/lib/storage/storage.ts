/**
 * Browser-only persistence for MVP 0 (no database yet).
 *
 * Three localStorage keys: the user's setup, the schedule generated for it,
 * and a metrics log of every generation. Stored data carries a version
 * number: if a saved shape ever changes, bump STORAGE_VERSION so old data
 * fails to parse and the app starts fresh instead of crashing on it.
 */

import { firstSunday, isDateKey } from "../schedule/calendar";
import type { Attempt } from "../schedule/generate";
import type { Block, Goal, Unavailable } from "../schedule/validator";

export type GoalSetup = { goals: Goal[]; unavailable: Unavailable[] };

export const STORAGE_KEY = "goal-setup";
export const SCHEDULE_KEY = "schedule";
export const LOG_KEY = "generation-log";
export const STORAGE_VERSION = 1;
/** Keep the metrics log from growing forever. */
const MAX_LOG_ENTRIES = 200;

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

/** Shape check for a setup from anywhere untrusted (localStorage, or the browser calling the server). */
export function isValidSetup(setup: unknown): setup is GoalSetup {
  if (typeof setup !== "object" || setup === null) return false;
  const { goals, unavailable } = setup as Partial<GoalSetup>;
  if (!Array.isArray(goals) || goals.length < 1 || goals.length > 3 || !goals.every(isGoal)) return false;
  if (new Set(goals.map((g) => g.id)).size !== goals.length) return false;
  return Array.isArray(unavailable) && unavailable.every(isUnavailable);
}

function readJson(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Parse a raw localStorage value. Returns null for missing, corrupt, or outdated data. */
export function parseSetup(raw: string | null): GoalSetup | null {
  const data = readJson(raw);
  if (typeof data !== "object" || data === null) return null;
  const { version, setup } = data as Partial<Stored>;
  if (version !== STORAGE_VERSION || !isValidSetup(setup)) return null;
  return { goals: setup.goals, unavailable: setup.unavailable };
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

/** Clears the setup and its schedule. The metrics log is kept. */
export function clearSetup(): void {
  clearSchedule();
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // nothing to clear if storage is unavailable
  }
}

// ---------------------------------------------------------------------------
// Generated schedule

export type SavedSchedule = {
  blocks: Block[];
  attempts: Attempt[];
  generatedAt: string;
  /** "YYYY-MM-DD", always a Sunday: the first day of the 8 weeks. */
  startDate: string;
};

/** The schedule is saved together with the setup it was made for. */
type StoredSchedule = { version: typeof STORAGE_VERSION; forSetup: GoalSetup; schedule: SavedSchedule };

/** Same setup, field for field. Used to detect a stale schedule. */
function sameSetup(a: GoalSetup, b: GoalSetup): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Returns the saved schedule only if it was generated for exactly this setup. */
export function parseSchedule(raw: string | null, setup: GoalSetup): SavedSchedule | null {
  const data = readJson(raw) as Partial<StoredSchedule> | null;
  if (!data || data.version !== STORAGE_VERSION || !isValidSetup(data.forSetup)) return null;
  if (!sameSetup(data.forSetup, setup)) return null;
  const s = data.schedule;
  if (!s || !Array.isArray(s.blocks) || !Array.isArray(s.attempts) || typeof s.generatedAt !== "string") return null;
  // Schedules saved before startDate existed: start on the first Sunday after generation.
  const startDate = isDateKey(s.startDate) ? s.startDate : firstSunday(new Date(s.generatedAt));
  return { ...s, startDate };
}

export function loadSchedule(setup: GoalSetup): SavedSchedule | null {
  try {
    return parseSchedule(window.localStorage.getItem(SCHEDULE_KEY), setup);
  } catch {
    return null;
  }
}

export function saveSchedule(setup: GoalSetup, schedule: SavedSchedule): boolean {
  try {
    const stored: StoredSchedule = { version: STORAGE_VERSION, forSetup: setup, schedule };
    window.localStorage.setItem(SCHEDULE_KEY, JSON.stringify(stored));
    return true;
  } catch {
    return false;
  }
}

export function clearSchedule(): void {
  try {
    window.localStorage.removeItem(SCHEDULE_KEY);
  } catch {
    // ignore
  }
}

// ---------------------------------------------------------------------------
// Metrics log: one entry per generation, for first-try pass rate, average
// attempts, and which rule fails most.

export type LogEntry = { at: string; ok: boolean; attempts: Attempt[] };

export function loadLog(): LogEntry[] {
  try {
    const data = readJson(window.localStorage.getItem(LOG_KEY));
    return Array.isArray(data) ? (data as LogEntry[]) : [];
  } catch {
    return [];
  }
}

export function appendLog(entry: LogEntry): void {
  try {
    const log = [...loadLog(), entry].slice(-MAX_LOG_ENTRIES);
    window.localStorage.setItem(LOG_KEY, JSON.stringify(log));
  } catch {
    // metrics are best-effort
  }
}
