/**
 * Generate-and-validate loop. The model proposes a weekly template; the
 * validator decides. On failure the validator's errors go back to the model
 * as feedback, up to MAX_ATTEMPTS total.
 *
 * The model call is passed in (`ask`), so tests can use a fake model.
 */

import { DAY_END, DAY_NAMES, DAY_START, freeWindows, type Window } from "./freeWindows";
import { countByRule, validateSchedule, type Block, type Goal, type Rule, type Unavailable } from "./validator";

export const MAX_ATTEMPTS = 3;

export type Message = { role: "user" | "model"; text: string };
/** Sends the conversation so far, returns the model's raw text reply. */
export type Ask = (conversation: Message[]) => Promise<string>;

export type Attempt = {
  attempt: number;
  valid: boolean;
  /** true if the reply wasn't usable JSON in the expected shape */
  badJson: boolean;
  errorCounts: Partial<Record<Rule, number>>;
};

export type GenerationResult =
  | { ok: true; blocks: Block[]; attempts: Attempt[] }
  | { ok: false; reason: string; attempts: Attempt[] };

export const SYSTEM_INSTRUCTION = `You plan weekly schedules for people doing a 60-day goal challenge.
You produce ONE weekly template that will repeat every week.

Days are numbers: 0 = Sunday, 1 = Monday, ..., 6 = Saturday.
Times are 24-hour "HH:MM" strings on the same day.

Hard rules. A schedule that breaks any of them is rejected:
1. Only use the goal ids you are given.
2. Every block lasts exactly the goal's duration (end - start = durationMin).
3. Blocks must sit entirely inside the free windows you are given. Never overlap unavailable time.
4. Blocks must not overlap each other on the same day. Back-to-back is fine (one ends 09:00, next starts 09:00).
5. A "daily" goal appears exactly once on every one of the 7 days.
6. A "weekly" goal appears exactly timesPerWeek times in the week.

Preferences (only when all hard rules are met):
- Keep a daily goal at a consistent time across days where possible.
- Spread weekly sessions across the week instead of bunching them on consecutive days.
- Prefer leaving a little breathing room between blocks.

Reply with JSON only: {"blocks": [{"goalId": string, "day": number, "start": "HH:MM", "end": "HH:MM"}]}`;

/** JSON schema Gemini must follow. goalId is an enum so the model can't invent ids. */
export function responseSchema(goals: Goal[]) {
  return {
    type: "object",
    properties: {
      blocks: {
        type: "array",
        items: {
          type: "object",
          properties: {
            goalId: { type: "string", enum: goals.map((g) => g.id) },
            day: { type: "integer", minimum: 0, maximum: 6 },
            start: { type: "string", pattern: "^([01][0-9]|2[0-3]):[0-5][0-9]$" },
            end: { type: "string", pattern: "^([01][0-9]|2[0-3]):[0-5][0-9]$" },
          },
          required: ["goalId", "day", "start", "end"],
        },
      },
    },
    required: ["blocks"],
  };
}

function describeWindows(windows: Window[][]): string {
  return [1, 2, 3, 4, 5, 6, 0]
    .map((d) => {
      const ws = windows[d];
      const list = ws.length ? ws.map((w) => `${w.start}-${w.end}`).join(", ") : "no free time";
      return `- ${DAY_NAMES[d]} (day ${d}): ${list}`;
    })
    .join("\n");
}

export function buildPrompt(goals: Goal[], unavailable: Unavailable[]): string {
  const goalLines = goals.map((g) =>
    g.cadence === "daily"
      ? `- id "${g.id}": "${g.title}", ${g.durationMin} min, daily (once on each of the 7 days)`
      : `- id "${g.id}": "${g.title}", ${g.durationMin} min, weekly, exactly ${g.timesPerWeek} times per week`,
  );
  return `Goals:
${goalLines.join("\n")}

Free windows (already excludes the user's unavailable time; only schedule between ${DAY_START} and ${DAY_END}):
${describeWindows(freeWindows(unavailable))}

Produce the weekly template.`;
}

/** Pull blocks out of the model's reply. Returns null if it isn't the expected shape. */
export function parseBlocks(text: string): Block[] | null {
  let data: unknown;
  try {
    // Tolerate a ```json fence even though we ask for raw JSON.
    data = JSON.parse(text.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, ""));
  } catch {
    return null;
  }
  const blocks = (data as { blocks?: unknown })?.blocks;
  if (!Array.isArray(blocks)) return null;
  const ok = blocks.every(
    (b) =>
      typeof b === "object" &&
      b !== null &&
      typeof b.goalId === "string" &&
      typeof b.day === "number" &&
      typeof b.start === "string" &&
      typeof b.end === "string",
  );
  return ok ? blocks.map(({ goalId, day, start, end }) => ({ goalId, day, start, end })) : null;
}

export async function generateSchedule(
  goals: Goal[],
  unavailable: Unavailable[],
  ask: Ask,
  maxAttempts = MAX_ATTEMPTS,
): Promise<GenerationResult> {
  const conversation: Message[] = [{ role: "user", text: buildPrompt(goals, unavailable) }];
  const attempts: Attempt[] = [];

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const reply = await ask(conversation);
    conversation.push({ role: "model", text: reply });

    const blocks = parseBlocks(reply);
    if (!blocks) {
      attempts.push({ attempt, valid: false, badJson: true, errorCounts: {} });
      conversation.push({
        role: "user",
        text: 'That reply was not valid JSON of the form {"blocks": [...]}. Reply with the JSON only.',
      });
      continue;
    }

    const { valid, errors } = validateSchedule(blocks, goals, unavailable);
    attempts.push({ attempt, valid, badJson: false, errorCounts: countByRule(errors) });
    if (valid) return { ok: true, blocks, attempts };

    conversation.push({
      role: "user",
      text:
        `That schedule broke these rules:\n${errors.map((e) => `- ${e.message}`).join("\n")}\n\n` +
        `Fix every problem and reply with the complete corrected schedule as JSON.`,
    });
  }

  return {
    ok: false,
    reason: `Couldn't produce a schedule that fits all your constraints after ${maxAttempts} attempts.`,
    attempts,
  };
}
