/**
 * Schedule validator.
 *
 * Gemini proposes ONE weekly template (a list of blocks); code repeats it for
 * the length of the challenge. The AI handles fuzzy preferences ("mornings
 * before work", "spread my sessions out"). This file enforces the hard rules
 * the AI can't be trusted with.
 *
 * Conventions:
 *   - day: 0 = Sunday ... 6 = Saturday (matches JS Date#getDay)
 *   - times: "HH:MM", 24-hour, same day (blocks don't cross midnight)
 *   - a block ending at 09:00 and another starting at 09:00 do NOT overlap
 */

export type Day = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type Goal =
  | { id: string; title: string; durationMin: number; cadence: "daily"; fallbackAction?: string }
  | {
      id: string;
      title: string;
      durationMin: number;
      cadence: "weekly";
      timesPerWeek: number;
      fallbackAction?: string;
    };

export type Unavailable = { day: Day; start: string; end: string };

/** One scheduled session in the weekly template. Shape of Gemini's JSON output. */
export type Block = { goalId: string; day: number; start: string; end: string };

export type Rule =
  | "INVALID_BLOCK" // bad day, bad time format, or end <= start
  | "UNKNOWN_GOAL" // block points at a goalId that doesn't exist
  | "WRONG_DURATION" // block length != goal.durationMin
  | "UNAVAILABLE_CONFLICT" // block overlaps a time the user is unavailable
  | "OVERLAP" // two blocks overlap each other
  | "DAILY_COUNT" // daily goal not scheduled exactly once on a day
  | "WEEKLY_COUNT"; // weekly goal not scheduled exactly timesPerWeek times

export type ValidationError = {
  rule: Rule;
  message: string;
  goalId?: string;
  day?: number;
  blocks?: Block[];
};

export type ValidationResult = { valid: boolean; errors: ValidationError[] };

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** "09:30" -> 570. Returns null if the string isn't a valid HH:MM time. */
export function toMinutes(time: string): number | null {
  const m = TIME_RE.exec(time);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function rangesOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && bStart < aEnd;
}

function label(block: Block): string {
  const day = DAY_NAMES[block.day] ?? `day ${block.day}`;
  return `${block.goalId} on ${day} ${block.start}-${block.end}`;
}

export function validateSchedule(
  blocks: Block[],
  goals: Goal[],
  unavailable: Unavailable[],
): ValidationResult {
  const errors: ValidationError[] = [];
  const goalsById = new Map(goals.map((g) => [g.id, g]));

  // 1. Block shape. Anything malformed is reported once and skipped by later rules,
  //    so one bad block doesn't cascade into a pile of confusing errors.
  type Parsed = { block: Block; start: number; end: number };
  const parsed: Parsed[] = [];

  for (const block of blocks) {
    const start = toMinutes(block.start);
    const end = toMinutes(block.end);
    const dayOk = Number.isInteger(block.day) && block.day >= 0 && block.day <= 6;

    if (!dayOk || start === null || end === null || end <= start) {
      errors.push({
        rule: "INVALID_BLOCK",
        message: `Invalid block: ${label(block)} (day must be 0-6, times HH:MM, end after start).`,
        goalId: block.goalId,
        blocks: [block],
      });
      continue;
    }

    // 2. Unknown goal (the model invented or misspelled an id).
    const goal = goalsById.get(block.goalId);
    if (!goal) {
      errors.push({
        rule: "UNKNOWN_GOAL",
        message: `Block references unknown goal "${block.goalId}": ${label(block)}.`,
        goalId: block.goalId,
        day: block.day,
        blocks: [block],
      });
      continue;
    }

    // 3. Duration must match the goal.
    if (end - start !== goal.durationMin) {
      errors.push({
        rule: "WRONG_DURATION",
        message: `"${goal.title}" should be ${goal.durationMin} min but ${label(block)} is ${end - start} min.`,
        goalId: goal.id,
        day: block.day,
        blocks: [block],
      });
    }

    parsed.push({ block, start, end });
  }

  // 4. Conflicts with the user's unavailable times.
  for (const p of parsed) {
    for (const u of unavailable) {
      if (u.day !== p.block.day) continue;
      const uStart = toMinutes(u.start);
      const uEnd = toMinutes(u.end);
      if (uStart === null || uEnd === null) continue;
      if (rangesOverlap(p.start, p.end, uStart, uEnd)) {
        errors.push({
          rule: "UNAVAILABLE_CONFLICT",
          message: `${label(p.block)} conflicts with unavailable time ${u.start}-${u.end}.`,
          goalId: p.block.goalId,
          day: p.block.day,
          blocks: [p.block],
        });
      }
    }
  }

  // 5. Blocks overlapping each other (checked per day, sorted by start time).
  for (let day = 0; day <= 6; day++) {
    const sameDay = parsed.filter((p) => p.block.day === day).sort((a, b) => a.start - b.start);
    for (let i = 0; i < sameDay.length; i++) {
      for (let j = i + 1; j < sameDay.length && sameDay[j].start < sameDay[i].end; j++) {
        errors.push({
          rule: "OVERLAP",
          message: `${label(sameDay[i].block)} overlaps ${label(sameDay[j].block)}.`,
          day,
          blocks: [sameDay[i].block, sameDay[j].block],
        });
      }
    }
  }

  // 6 & 7. Cadence: daily goals exactly once every day, weekly goals exactly N times.
  //        Counts use every well-formed block for the goal, even if it failed another
  //        rule (e.g. wrong length), so it still counts as "scheduled". Malformed
  //        blocks are not counted; INVALID_BLOCK already reported them.
  for (const goal of goals) {
    const mine = parsed.filter((p) => p.block.goalId === goal.id);

    if (goal.cadence === "daily") {
      for (let day = 0; day <= 6; day++) {
        const count = mine.filter((p) => p.block.day === day).length;
        if (count !== 1) {
          errors.push({
            rule: "DAILY_COUNT",
            message: `Daily goal "${goal.title}" is scheduled ${count}x on ${DAY_NAMES[day]} (expected 1).`,
            goalId: goal.id,
            day,
          });
        }
      }
    } else if (mine.length !== goal.timesPerWeek) {
      errors.push({
        rule: "WEEKLY_COUNT",
        message: `Weekly goal "${goal.title}" is scheduled ${mine.length}x (expected ${goal.timesPerWeek}).`,
        goalId: goal.id,
      });
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Error counts per rule. Log this for every generation attempt to answer
 * "which rule does the AI break most often?" and "what % pass on the first try?"
 */
export function countByRule(errors: ValidationError[]): Partial<Record<Rule, number>> {
  const counts: Partial<Record<Rule, number>> = {};
  for (const e of errors) counts[e.rule] = (counts[e.rule] ?? 0) + 1;
  return counts;
}