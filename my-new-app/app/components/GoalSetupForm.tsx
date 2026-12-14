"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type SubmitEvent } from "react";
import { createSchedule } from "@/app/actions/schedule";
import { firstSunday } from "@/lib/schedule/calendar";
import { MAX_ATTEMPTS } from "@/lib/schedule/generate";
import type { Day, Goal } from "@/lib/schedule/validator";
import Alert from "./Alert";
import GoalFields, { type GoalDraft } from "./GoalFields";
import StatusMessage from "./StatusMessage";
import UnavailabilityFields, { DAYS, type BlockDraft } from "./UnavailabilityFields";
import {
  appendLog,
  loadSchedule,
  saveSchedule,
  saveSetup,
  type GoalSetup,
  type SavedSchedule,
} from "@/lib/storage/storage";

const MIN_GOALS = 2;
const MAX_GOALS = 3;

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

/** The goal and unavailability form. Submitting saves the setup and asks Gemini for a schedule. */
export default function GoalSetupForm({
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
  const router = useRouter();

  function updateGoal(key: number, patch: Partial<GoalDraft>) {
    setGoals((gs) => gs.map((g) => (g.key === key ? { ...g, ...patch } : g)));
  }

  function addBlock(day: Day) {
    setBlocks((bs) => [...bs, { key: newKey(), day, start: "09:00", end: "17:00" }]);
  }

  function updateBlock(key: number, patch: Partial<BlockDraft>) {
    setBlocks((bs) => bs.map((b) => (b.key === key ? { ...b, ...patch } : b)));
  }

  function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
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
        const now = new Date();
        const generated: SavedSchedule = {
          blocks: res.blocks,
          attempts: res.attempts,
          generatedAt: now.toISOString(),
          startDate: firstSunday(now),
        };
        // The schedule page reads from this device's storage, so only go there if saving worked.
        if (saveSchedule(setup, generated)) {
          setSchedule(generated);
          router.push("/schedule");
        } else {
          setGenerateError("Your schedule was generated, but your browser blocked saving it, so it can't be shown.");
        }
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
          <GoalFields
            key={goal.key}
            goal={goal}
            index={i}
            onChange={(patch) => updateGoal(goal.key, patch)}
            onRemove={i >= MIN_GOALS ? () => setGoals((gs) => gs.filter((g) => g.key !== goal.key)) : undefined}
          />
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

        <UnavailabilityFields
          blocks={blocks}
          onAdd={addBlock}
          onChange={updateBlock}
          onRemove={(key) => setBlocks((bs) => bs.filter((b) => b.key !== key))}
        />
      </section>

      {error && <Alert>{error}</Alert>}

      <div className="flex items-center gap-4">
        <button
          type="submit"
          disabled={isGenerating}
          className="rounded-full bg-raspberry-600 px-6 py-3 font-semibold text-white shadow-sm hover:bg-raspberry-700 focus:outline-none focus:ring-2 focus:ring-raspberry-300 focus:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
        >
          {isGenerating ? "Generating your schedule…" : schedule ? "Regenerate schedule" : "Generate my schedule"}
        </button>
        {schedule && !isGenerating && (
          <Link href="/schedule" className="text-sm font-semibold text-raspberry-600 hover:text-raspberry-700">
            View your schedule →
          </Link>
        )}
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
        <StatusMessage>
          Asking Gemini for a schedule and checking it against your constraints. If it breaks a rule, we
          send it back to fix (up to {MAX_ATTEMPTS} tries). This usually takes under a minute, but can take a
          couple of minutes when Gemini is busy.
        </StatusMessage>
      )}

      {generateError && !isGenerating && (
        <Alert action={{ label: "Try again", onClick: () => formRef.current?.requestSubmit() }}>
          {generateError}
        </Alert>
      )}
    </form>
  );
}
