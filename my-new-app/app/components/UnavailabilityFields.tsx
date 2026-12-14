import type { Day } from "@/lib/schedule/validator";
import { inputClass } from "./formStyles";

/** One unavailable time range as the form edits it. */
export type BlockDraft = { key: number; day: Day; start: string; end: string };

// Shown Monday first; values follow the validator (0 = Sunday ... 6 = Saturday).
export const DAYS: { value: Day; label: string }[] = [
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
  { value: 0, label: "Sunday" },
];

/** A row per day of the week, each with the user's unavailable time ranges for that day. */
export default function UnavailabilityFields({
  blocks,
  onAdd,
  onChange,
  onRemove,
}: {
  blocks: BlockDraft[];
  onAdd: (day: Day) => void;
  onChange: (key: number, patch: Partial<BlockDraft>) => void;
  onRemove: (key: number) => void;
}) {
  return (
    <div className="divide-y divide-raspberry-100 rounded-xl border border-raspberry-100 bg-white shadow-sm">
      {DAYS.map(({ value: day, label }) => (
        <div key={day} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
          <span className="w-28 shrink-0 pt-2 text-sm font-medium text-zinc-800">{label}</span>
          <div className="flex flex-1 flex-col gap-2">
            {blocks
              .filter((b) => b.day === day)
              .map((b) => (
                <TimeRange
                  key={b.key}
                  dayLabel={label}
                  block={b}
                  onChange={(patch) => onChange(b.key, patch)}
                  onRemove={() => onRemove(b.key)}
                />
              ))}
            <button
              type="button"
              onClick={() => onAdd(day)}
              className="self-start pt-2 text-sm font-medium text-raspberry-600 hover:text-raspberry-700"
            >
              + Block off time
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

function TimeRange({
  dayLabel,
  block,
  onChange,
  onRemove,
}: {
  dayLabel: string;
  block: BlockDraft;
  onChange: (patch: Partial<BlockDraft>) => void;
  onRemove: () => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <input
        type="time"
        required
        aria-label={`${dayLabel} unavailable from`}
        value={block.start}
        onChange={(e) => onChange({ start: e.target.value })}
        className={`${inputClass} w-32`}
      />
      <span className="text-zinc-500">to</span>
      <input
        type="time"
        required
        aria-label={`${dayLabel} unavailable until`}
        value={block.end}
        onChange={(e) => onChange({ end: e.target.value })}
        className={`${inputClass} w-32`}
      />
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${dayLabel} ${block.start}–${block.end}`}
        className="rounded-md px-2 py-1 text-zinc-400 hover:bg-raspberry-50 hover:text-raspberry-600"
      >
        ✕
      </button>
    </div>
  );
}
