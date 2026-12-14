import "server-only";

import { ApiError, GoogleGenAI, ThinkingLevel } from "@google/genai";
import type { Goal } from "./validator";
import { responseSchema, SYSTEM_INSTRUCTION, type Ask } from "./generate";

/** Override the first choice with GEMINI_MODEL in .env.local. */
export const DEFAULT_MODEL = "gemini-3.8-flash";
/** Tried in order when a model is overloaded or too slow. */
const FALLBACK_MODELS = ["gemini-3.5-flash"];

/** Longest we wait on a single Gemini call. Normal calls took ~30-40s in testing. */
const CALL_TIMEOUT_MS = 90_000;
/**
 * Budget for a whole generation (all validation attempts, retries, fallbacks).
 * Kept under the page's maxDuration so we fail with a clear message instead of
 * the platform killing the request.
 */
export const GENERATION_BUDGET_MS = 240_000;

/** Overloaded, rate-limited, or too slow: worth trying another model. */
function isCapacityProblem(e: unknown): boolean {
  if (e instanceof ApiError) return e.status === 429 || e.status === 503 || e.status === 504;
  return e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
}

/** Builds the `ask` function the generate loop uses, backed by Gemini. */
export function geminiAsk(goals: Goal[]): Ask {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set");

  const ai = new GoogleGenAI({ apiKey });
  const models = [process.env.GEMINI_MODEL || DEFAULT_MODEL, ...FALLBACK_MODELS];
  const deadline = Date.now() + GENERATION_BUDGET_MS;
  // Once a model fails for capacity, stick with the next one for the rest of this generation.
  let modelIndex = 0;

  return async (conversation) => {
    while (true) {
      const remaining = deadline - Date.now();
      if (remaining < 5_000) {
        throw Object.assign(new Error("Generation time budget used up"), { name: "TimeoutError" });
      }
      try {
        const response = await ai.models.generateContent({
          model: models[modelIndex],
          contents: conversation.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
          config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            responseMimeType: "application/json",
            responseJsonSchema: responseSchema(goals),
            temperature: 0.2, // low: we want rule-following, not creativity
            // Default thinking made one call take ~40s; this task is mostly arithmetic on
            // windows we've already computed, and the validator catches mistakes anyway.
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            abortSignal: AbortSignal.timeout(Math.min(CALL_TIMEOUT_MS, remaining)),
            // Brief backoff retries for transient errors (429, 5xx) on the same model.
            httpOptions: { retryOptions: { attempts: 3, initialDelay: 1, maxDelay: 8 } },
          },
        });
        return response.text ?? "";
      } catch (e) {
        if (isCapacityProblem(e) && modelIndex < models.length - 1) {
          console.warn(`[schedule] ${models[modelIndex]} unavailable, falling back to ${models[modelIndex + 1]}`);
          modelIndex++;
          continue;
        }
        throw e;
      }
    }
  };
}
