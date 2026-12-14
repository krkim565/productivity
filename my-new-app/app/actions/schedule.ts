"use server";

import { ApiError } from "@google/genai";
import { feasibilityProblems, freeWindows } from "@/lib/schedule/freeWindows";
import { geminiAsk } from "@/lib/schedule/gemini";
import { generateSchedule, type GenerationResult } from "@/lib/schedule/generate";
import { isValidSetup } from "@/lib/storage/storage";

/**
 * Server Function the form calls. Runs only on the server, so the Gemini key
 * never reaches the browser. Never throws: always returns a result the UI can show.
 */
export async function createSchedule(setup: unknown): Promise<GenerationResult> {
  // The browser sent this, so check it rather than trust it.
  if (!isValidSetup(setup)) {
    return { ok: false, reason: "The goals or unavailable times weren't in a valid format.", attempts: [] };
  }
  const { goals, unavailable } = setup;

  // Don't spend API calls on a schedule that obviously can't fit.
  const problems = feasibilityProblems(goals, freeWindows(unavailable));
  if (problems.length > 0) {
    return { ok: false, reason: problems.join(" "), attempts: [] };
  }

  let result: GenerationResult;
  try {
    result = await generateSchedule(goals, unavailable, geminiAsk(goals));
  } catch (e) {
    console.error("[schedule] Gemini call failed:", e);
    return { ok: false, reason: friendlyError(e), attempts: [] };
  }

  // One line per generation, for the success metrics.
  console.log(
    "[schedule]",
    JSON.stringify({
      ok: result.ok,
      attempts: result.attempts.length,
      firstTry: result.ok && result.attempts.length === 1,
      perAttempt: result.attempts,
    }),
  );
  return result;
}

function friendlyError(e: unknown): string {
  if (e instanceof Error && e.message.includes("GEMINI_API_KEY")) {
    return "The server isn't set up with a Gemini API key.";
  }
  if (e instanceof ApiError) {
    if (e.status === 429) return "Gemini is rate-limiting requests right now. Wait a minute and try again.";
    if (e.status === 401 || e.status === 403) return "Gemini rejected the API key.";
    if (e.status >= 500) return "Gemini is having problems right now. Try again shortly.";
  }
  if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) {
    return "Gemini took too long to respond. Try again.";
  }
  return "Something went wrong while generating your schedule. Try again.";
}
