import { DAY_NAMES } from "@/lib/schedule/freeWindows";
import { HOURS, formatHour, formatTime, gridPosition } from "@/lib/schedule/calendar";
import type { Block, Goal, Unavailable } from "@/lib/schedule/validator";

/** Height of one hour on the grid, in px. 30-minute blocks get 28px. */
const HOUR_PX = 56;
const GRID_HEIGHT = HOURS.length * HOUR_PX;

/** Sunday first, matching the validator's day numbers (0 = Sunday ... 6 = Saturday). */
const WEEK = [0, 1, 2, 3, 4, 5, 6];

/** One color per goal, in goal order (there are at most 3). */
type GoalColor = { block: string; swatch: string };
const GOAL_COLORS: GoalColor[] = [
  { block: "border-raspberry-500 bg-raspberry-100 text-raspberry-700", swatch: "bg-raspberry-500" },
  { block: "border-violet-500 bg-violet-100 text-violet-800", swatch: "bg-violet-500" },
  { block: "border-teal-600 bg-teal-100 text-teal-800", swatch: "bg-teal-600" },
];
const UNKNOWN_COLOR: GoalColor = { block: "border-zinc-400 bg-zinc-100 text-zinc-700", swatch: "bg-zinc-400" };

const UNAVAILABLE_STYLE = {
  backgroundImage:
    "repeating-linear-gradient(135deg, rgb(244 244 245) 0 6px, rgb(228 228 231) 6px 7px)",
};

type Props = { blocks: Block[]; goals: Goal[]; unavailable: Unavailable[] };

/** One week, Sunday to Saturday, with each goal block placed at its time. */
export default function WeeklyCalendar({ blocks, goals, unavailable }: Props) {
  const colorOf = new Map(goals.map((g, i) => [g.id, GOAL_COLORS[i % GOAL_COLORS.length]]));
  const titleOf = new Map(goals.map((g) => [g.id, g.title]));

  return (
    <div className="flex flex-col gap-4">
      <Legend goals={goals} colorOf={colorOf} />

      <div className="overflow-x-auto rounded-xl border border-raspberry-100 bg-white shadow-sm">
        <div className="grid min-w-[720px] grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]">
          {/* Header row */}
          <div className="border-b border-raspberry-100" />
          {WEEK.map((day) => (
            <div
              key={day}
              className="border-b border-l border-raspberry-100 py-3 text-center text-sm font-semibold text-zinc-800"
            >
              <span className="hidden sm:inline">{DAY_NAMES[day]}</span>
              <span className="sm:hidden">{DAY_NAMES[day].slice(0, 3)}</span>
            </div>
          ))}

          {/* Time grid */}
          <HourScale />
          {WEEK.map((day) => (
            <DayColumn
              key={day}
              dayName={DAY_NAMES[day]}
              blocks={blocks.filter((b) => b.day === day)}
              unavailable={unavailable.filter((u) => u.day === day)}
              colorOf={colorOf}
              titleOf={titleOf}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function Legend({ goals, colorOf }: { goals: Goal[]; colorOf: Map<string, GoalColor> }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-zinc-700">
      {goals.map((g) => (
        <li key={g.id} className="flex items-center gap-2">
          <span className={`size-3 rounded-sm ${(colorOf.get(g.id) ?? UNKNOWN_COLOR).swatch}`} aria-hidden />
          <span className="font-medium">{g.title}</span>
          <span className="text-zinc-500">
            {g.durationMin} min, {g.cadence === "daily" ? "daily" : `${g.timesPerWeek}× a week`}
          </span>
        </li>
      ))}
      <li className="flex items-center gap-2">
        <span className="size-3 rounded-sm border border-zinc-300" style={UNAVAILABLE_STYLE} aria-hidden />
        <span className="text-zinc-500">Unavailable</span>
      </li>
    </ul>
  );
}

function HourScale() {
  return (
    <div className="relative" style={{ height: GRID_HEIGHT }} aria-hidden>
      {HOURS.map((hour, i) => (
        <span
          key={hour}
          className="absolute right-2 -translate-y-1/2 text-xs text-zinc-400 first:translate-y-1"
          style={{ top: i * HOUR_PX }}
        >
          {formatHour(hour)}
        </span>
      ))}
    </div>
  );
}

function DayColumn({
  dayName,
  blocks,
  unavailable,
  colorOf,
  titleOf,
}: {
  dayName: string;
  blocks: Block[];
  unavailable: Unavailable[];
  colorOf: Map<string, GoalColor>;
  titleOf: Map<string, string>;
}) {
  const sorted = [...blocks].sort((a, b) => a.start.localeCompare(b.start));

  return (
    <div className="relative border-l border-raspberry-100" style={{ height: GRID_HEIGHT }}>
      {/* Hour lines */}
      {HOURS.slice(1).map((hour, i) => (
        <div
          key={hour}
          className="absolute inset-x-0 border-t border-zinc-100"
          style={{ top: (i + 1) * HOUR_PX }}
          aria-hidden
        />
      ))}

      {unavailable.map((u) => {
        const pos = gridPosition(u.start, u.end);
        if (!pos) return null;
        return (
          <div
            key={`${u.start}-${u.end}`}
            className="absolute inset-x-0"
            style={{ top: `${pos.top}%`, height: `${pos.height}%`, ...UNAVAILABLE_STYLE }}
            title={`Unavailable ${formatTime(u.start)}–${formatTime(u.end)}`}
            aria-hidden
          />
        );
      })}

      <ul aria-label={dayName}>
        {sorted.map((b) => (
          <TimeBlock
            key={`${b.goalId}-${b.start}`}
            block={b}
            title={titleOf.get(b.goalId) ?? b.goalId}
            color={(colorOf.get(b.goalId) ?? UNKNOWN_COLOR).block}
          />
        ))}
      </ul>
    </div>
  );
}

function TimeBlock({ block, title, color }: { block: Block; title: string; color: string }) {
  const pos = gridPosition(block.start, block.end);
  if (!pos) return null;
  const time = `${formatTime(block.start)}–${formatTime(block.end)}`;
  // Short blocks only have room for one line, so the time moves into the tooltip.
  const roomy = (pos.height / 100) * GRID_HEIGHT >= 40;

  return (
    <li
      className={`absolute inset-x-1 overflow-hidden rounded-md border-l-4 px-1.5 py-0.5 text-xs leading-tight shadow-sm ${color}`}
      style={{ top: `${pos.top}%`, height: `${pos.height}%` }}
      title={`${title}, ${time}`}
    >
      <p className="truncate font-semibold">{title}</p>
      {roomy ? (
        <p className="truncate opacity-80">{time}</p>
      ) : (
        <span className="sr-only">{time}</span>
      )}
    </li>
  );
}
