import { inputClass, labelClass } from "./formStyles";

/** A goal as the form edits it: number fields stay strings until submit. */
export type GoalDraft = {
  key: number;
  title: string;
  durationMin: string;
  cadence: "daily" | "weekly";
  timesPerWeek: string;
};

/** The fields for one goal: title, session length, and how often. */
export default function GoalFields({
  goal,
  index,
  onChange,
  onRemove,
}: {
  goal: GoalDraft;
  /** 0-based position, shown as "Goal 1", "Goal 2", ... */
  index: number;
  onChange: (patch: Partial<GoalDraft>) => void;
  /** Omit to hide the Remove button (for required goals). */
  onRemove?: () => void;
}) {
  return (
    <fieldset className="flex flex-col gap-4 rounded-xl border border-raspberry-100 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <legend className="contents">
          <span className="text-sm font-semibold uppercase tracking-wide text-raspberry-600">Goal {index + 1}</span>
        </legend>
        {onRemove && (
          <button type="button" onClick={onRemove} className="text-sm text-zinc-500 hover:text-raspberry-600">
            Remove
          </button>
        )}
      </div>

      <label className={labelClass}>
        Title
        <input
          required
          value={goal.title}
          onChange={(e) => onChange({ title: e.target.value })}
          placeholder="e.g. Study system design"
          className={inputClass}
        />
      </label>

      <label className={labelClass}>
        How long does each session take? (minutes)
        <input
          required
          type="number"
          min={5}
          max={240}
          step={5}
          value={goal.durationMin}
          onChange={(e) => onChange({ durationMin: e.target.value })}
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
                onChange={() => onChange({ cadence })}
                className="size-4 accent-raspberry-600"
              />
              {cadence}
            </label>
          ))}
        </div>
      </div>

      {goal.cadence === "weekly" && (
        <label className={labelClass}>
          How many times per week?
          <input
            required
            type="number"
            min={1}
            max={6}
            value={goal.timesPerWeek}
            onChange={(e) => onChange({ timesPerWeek: e.target.value })}
            className={`${inputClass} max-w-40`}
          />
        </label>
      )}
    </fieldset>
  );
}
