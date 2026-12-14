"use client";

import { useRef, useState, useSyncExternalStore, useTransition, type FormEvent } from "react";
import { createSchedule } from "@/app/actions/schedule";
import { MAX_ATTEMPTS } from "@/lib/schedule/generate";
import type { Day, Goal } from "@/lib/schedule/validator";
import {
  appendLog,
  clearSetup,
  loadSchedule,
  loadSetup,
  saveSchedule,
  saveSetup,
  type GoalSetup,
  type SavedSchedule,
} from "@/lib/storage";

const MIN_GOALS = 2;
const MAX_GOALS = 3;

// Shown Monday first; values follow the validator (0 = Sunday ... 6 = Saturday).
const DAYS: { value: Day; label: string }[] = [
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
  { value: 0, label: "Sunday" },
];

type GoalDraft = {
  key: number;
  title: string;
  durationMin: string;
  cadence: "daily" | "weekly";
  timesPerWeek: string;
};

type BlockDraft = { key: number; day: Day; start: string; end: string };

function emptyGoal(key: number): GoalDraft {
  return { key, title: "", durationMin: "30", cadence: "daily", timesPerWeek: "3" };
}

/** Turn a saved setup back into form drafts. Keys are assigned 0, 1, 2, ... */
function toDrafts(setup: GoalSetup | null): { goals: GoalDraft[]; blocks: BlockDraft[] } {
  if (!setup) return { goals: [emptyGoal(0), emptyGoal(1)], blocks: [] };
  let key = 0;
  const goals = setup.goals.map((g) => ({
    key: key++,
    title: g.title,
    durationMin: String(g.durationMin),
    cadence: g.cadence,
    timesPerWeek: g.cadence === "weekly" ? String(g.timesPerWeek) : "3",
  }));
  while (goals.length < MIN_GOALS) goals.push(emptyGoal(key++));
  const blocks = setup.unavailable.map((u) => ({ key: key++, ...u }));
  return { goals, blocks };
}

// true in the browser, false during the server render. Lets us read
// localStorage only after hydration, so server and client HTML match.
const noopSubscribe = () => () => {};
function useIsClient() {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

/**
 * Renders the form, restoring whatever was saved on this device.
 * The form remounts once after hydration (empty -> saved data) and again on "Start over".
 */
export default function SavedGoalSetupForm({ onSubmit }: { onSubmit?: (setup: GoalSetup) => void }) {
  const isClient = useIsClient();
  const [resets, setResets] = useState(0);
  const saved = isClient ? loadSetup() : null;

  return (
    <GoalSetupForm
      key={`${isClient}-${resets}`}
      initial={saved}
      onSubmit={onSubmit}
      onReset={() => {
        clearSetup();
        setResets((n) => n + 1);
      }}
    />
  );
}

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-zinc-900 placeholder:text-zinc-400 " +
  "focus:border-raspberry-500 focus:outline-none focus:ring-2 focus:ring-raspberry-200";

function GoalSetupForm({
  initial,
  onSubmit,
  onReset,
}: {
  initial: GoalSetup | null;
  onSubmit?: (setup: GoalSetup) => void;
  onReset: () => void;
}) {
  const [drafts] = useState(() => toDrafts(initial));
  // New goals/blocks get keys after the ones toDrafts handed out.
  const nextKey = useRef(drafts.goals.length + drafts.blocks.length);
  const newKey = () => nextKey.current++;

  const [goals, setGoals] = useState<GoalDraft[]>(drafts.goals);
  const [blocks, setBlocks] = useState<BlockDraft[]>(drafts.blocks);
  const [error, setError] = useState<string | null>(null);
  // The last setup the user submitted, and the schedule generated for it (if any).
  const [saved, setSaved] = useState<GoalSetup | null>(initial);
  const [schedule, setSchedule] = useState<SavedSchedule | null>(() => (initial ? loadSchedule(initial) : null));
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [isGenerating, startGenerating] = useTransition();

  const formRef = useRef<HTMLFormElement>(null);

  function updateGoal(key: number, patch: Partial<GoalDraft>) {
    setGoals((gs) => gs.map((g) => (g.key === key ? { ...g, ...patch } : g)));
  }

  function addBlock(day: Day) {
    setBlocks((bs) => [...bs, { key: newKey(), day, start: "09:00", end: "17:00" }]);
  }

  function updateBlock(key: number, patch: Partial<BlockDraft>) {
    setBlocks((bs) => bs.map((b) => (b.key === key ? { ...b, ...patch } : b)));
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();

    // Native `required`/`min`/`max` cover the goal fields; this covers what they can't.
    const backwards = blocks.find((b) => b.end <= b.start);
    if (backwards) {
      const day = DAYS.find((d) => d.value === backwards.day)!.label;
      setError(`${day}: the block ${backwards.start}–${backwards.end} must end after it starts.`);
      return;
    }

    const setup: GoalSetup = {
      goals: goals.map((g, i): Goal => {
        const base = { id: `goal-${i + 1}`, title: g.title.trim(), durationMin: Number(g.durationMin) };
        return g.cadence === "daily"
          ? { ...base, cadence: "daily" }
          : { ...base, cadence: "weekly", timesPerWeek: Number(g.timesPerWeek) };
      }),
      unavailable: blocks.map(({ day, start, end }) => ({ day, start, end })),
    };

    if (!saveSetup(setup)) {
      setError("Your browser blocked saving, so this won't be here after a refresh.");
    } else {
      setError(null);
    }
    setSaved(setup);
    setSchedule(null);
    setGenerateError(null);
    onSubmit?.(setup);

    startGenerating(async () => {
      const res = await createSchedule(setup);
      // Only real model attempts count toward the metrics (not "doesn't fit" pre-checks).
      if (res.attempts.length > 0) {
        appendLog({ at: new Date().toISOString(), ok: res.ok, attempts: res.attempts });
      }
      if (res.ok) {
        const generated: SavedSchedule = {
          blocks: res.blocks,
          attempts: res.attempts,
          generatedAt: new Date().toISOString(),
        };
        saveSchedule(setup, generated);
        setSchedule(generated);
      } else {
        setGenerateError(res.reason);
      }
    });
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="flex flex-col gap-10">
      {/* Goals */}
      <section className="flex flex-col gap-5">
        <div>
          <h2 className="text-xl font-semibold text-zinc-900">Your goals</h2>
          <p className="text-sm text-zinc-600">
            Pick {MIN_GOALS} goals, or {MAX_GOALS} at most, to work on for the next 60 days.
          </p>
        </div>

        {goals.map((goal, i) => (
          <fieldset
            key={goal.key}
            className="flex flex-col gap-4 rounded-xl border border-raspberry-100 bg-white p-5 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <legend className="contents">
                <span className="text-sm font-semibold uppercase tracking-wide text-raspberry-600">
                  Goal {i + 1}
                </span>
              </legend>
              {i >= MIN_GOALS && (
                <button
                  type="button"
                  onClick={() => setGoals((gs) => gs.filter((g) => g.key !== goal.key))}
                  className="text-sm text-zinc-500 hover:text-raspberry-600"
                >
                  Remove
                </button>
              )}
            </div>

            <label className="flex flex-col gap-1 text-sm font-medium text-zinc-700">
              Title
              <input
                required
                value={goal.title}
                onChange={(e) => updateGoal(goal.key, { title: e.target.value })}
                placeholder="e.g. Study system design"
                className={inputClass}
              />
            </label>

            <label className="flex flex-col gap-1 text-sm font-medium text-zinc-700">
              How long does each session take? (minutes)
              <input
                required
                type="number"
                min={5}
                max={240}
                step={5}
                value={goal.durationMin}
                onChange={(e) => updateGoal(goal.key, { durationMin: e.target.value })}
                className={`${inputClass} max-w-40`}
              />
            </label>

            <div className="flex flex-col gap-2 text-sm font-medium text-zinc-700">
              How often?
              <div className="flex gap-6">
                {(["daily", "weekly"] as const).map((cadence) => (
                  <label key={cadence} className="flex items-center gap-2 font-normal capitalize">
                    <input
                      type="radio"
                      name={`cadence-${goal.key}`}
                      value={cadence}
                      checked={goal.cadence === cadence}
                      onChange={() => updateGoal(goal.key, { cadence })}
                      className="size-4 accent-raspberry-600"
                    />
                    {cadence}
                  </label>
                ))}
              </div>
            </div>

            {goal.cadence === "weekly" && (
              <label className="flex flex-col gap-1 text-sm font-medium text-zinc-700">
                How many times per week?
                <input
                  required
                  type="number"
                  min={1}
                  max={6}
                  value={goal.timesPerWeek}
                  onChange={(e) => updateGoal(goal.key, { timesPerWeek: e.target.value })}
                  className={`${inputClass} max-w-40`}
                />
              </label>
            )}
          </fieldset>
        ))}

        {goals.length < MAX_GOALS && (
          <button
            type="button"
            onClick={() => setGoals((gs) => [...gs, emptyGoal(newKey())])}
            className="self-start rounded-lg border border-dashed border-raspberry-300 px-4 py-2 text-sm font-medium text-raspberry-600 hover:bg-raspberry-50"
          >
            + Add a third goal
          </button>
        )}
      </section>

      {/* Unavailability */}
      <section className="flex flex-col gap-5">
        <div>
          <h2 className="text-xl font-semibold text-zinc-900">When are you unavailable?</h2>
          <p className="text-sm text-zinc-600">
            Block off work, commutes, or anything else. Leave a day empty if you&apos;re free all day.
          </p>
        </div>

        <div className="divide-y divide-raspberry-100 rounded-xl border border-raspberry-100 bg-white shadow-sm">
          {DAYS.map(({ value: day, label }) => {
            const dayBlocks = blocks.filter((b) => b.day === day);
            return (
              <div key={day} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
                <span className="w-28 shrink-0 pt-2 text-sm font-medium text-zinc-800">{label}</span>
                <div className="flex flex-1 flex-col gap-2">
                  {dayBlocks.map((b) => (
                    <div key={b.key} className="flex items-center gap-2">
                      <input
                        type="time"
                        required
                        aria-label={`${label} unavailable from`}
                        value={b.start}
                        onChange={(e) => updateBlock(b.key, { start: e.target.value })}
                        className={`${inputClass} w-32`}
                      />
                      <span className="text-zinc-500">to</span>
                      <input
                        type="time"
                        required
                        aria-label={`${label} unavailable until`}
                        value={b.end}
                        onChange={(e) => updateBlock(b.key, { end: e.target.value })}
                        className={`${inputClass} w-32`}
                      />
                      <button
                        type="button"
                        onClick={() => setBlocks((bs) => bs.filter((x) => x.key !== b.key))}
                        aria-label={`Remove ${label} ${b.start}–${b.end}`}
                        className="rounded-md px-2 py-1 text-zinc-400 hover:bg-raspberry-50 hover:text-raspberry-600"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => addBlock(day)}
                    className="self-start pt-2 text-sm font-medium text-raspberry-600 hover:text-raspberry-700"
                  >
                    + Block off time
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {error && (
        <p role="alert" className="rounded-lg bg-raspberry-50 px-4 py-3 text-sm text-raspberry-700">
          {error}
        </p>
      )}

      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={isGenerating}
          className="rounded-full bg-raspberry-600 px-6 py-3 font-semibold text-white shadow-sm hover:bg-raspberry-700 focus:outline-none focus:ring-2 focus:ring-raspberry-300 focus:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
        >
          {isGenerating ? "Generating your schedule…" : schedule ? "Regenerate schedule" : "Generate my schedule"}
        </button>
        {saved && !isGenerating && (
          <button
            type="button"
            onClick={() => {
              if (window.confirm("Clear your saved goals, unavailability and schedule from this device?")) onReset();
            }}
            className="text-sm font-medium text-zinc-500 hover:text-raspberry-600"
          >
            Start over
          </button>
        )}
      </div>

      {isGenerating && (
        <p role="status" className="text-sm text-zinc-600">
          Asking Gemini for a schedule and checking it against your constraints. If it breaks a rule, we
          send it back to fix (up to {MAX_ATTEMPTS} tries). This usually takes under a minute, but can take a
          couple of minutes when Gemini is busy.
        </p>
      )}

      {generateError && !isGenerating && (
        <div role="alert" className="flex flex-col items-start gap-3 rounded-lg bg-raspberry-50 px-4 py-3">
          <p className="text-sm text-raspberry-700">{generateError}</p>
          <button
            type="button"
            onClick={() => formRef.current?.requestSubmit()}
            className="text-sm font-semibold text-raspberry-600 hover:text-raspberry-700"
          >
            Try again
          </button>
        </div>
      )}

      {schedule && saved && !isGenerating && <ScheduleList schedule={schedule} goals={saved.goals} />}
    </form>
  );
}

function ScheduleList({ schedule, goals }: { schedule: SavedSchedule; goals: Goal[] }) {
  const titles = new Map(goals.map((g) => [g.id, g.title]));
  const tries = schedule.attempts.length;

  return (
    <section className="flex flex-col gap-4">
      <div>
        <h2 className="text-xl font-semibold text-zinc-900">Your weekly schedule</h2>
        <p className="text-sm text-zinc-600">
          Repeats every week for the 60 days. Passed every check{" "}
          {tries === 1 ? "on the first try" : `after ${tries} tries`}. Saved on this device.
        </p>
      </div>
      <ol className="divide-y divide-raspberry-100 rounded-xl border border-raspberry-100 bg-white shadow-sm">
        {DAYS.map(({ value: day, label }) => {
          const dayBlocks = schedule.blocks
            .filter((b) => b.day === day)
            .sort((a, b) => a.start.localeCompare(b.start));
          return (
            <li key={day} className="flex flex-col gap-2 p-4 sm:flex-row">
              <span className="w-28 shrink-0 text-sm font-medium text-zinc-800">{label}</span>
              {dayBlocks.length === 0 ? (
                <span className="text-sm text-zinc-400">Nothing scheduled</span>
              ) : (
                <ul className="flex flex-col gap-1">
                  {dayBlocks.map((b) => (
                    <li key={`${b.goalId}-${b.start}`} className="text-sm text-zinc-700">
                      <span className="font-mono text-raspberry-600">
                        {b.start}–{b.end}
                      </span>{" "}
                      {titles.get(b.goalId) ?? b.goalId}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
