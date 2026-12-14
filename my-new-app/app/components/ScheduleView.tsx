"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useIsClient } from "@/app/hooks/useIsClient";
import { WEEKS, formatStartDate } from "@/lib/schedule/calendar";
import { clearSetup, loadSchedule, loadSetup } from "@/lib/storage/storage";
import WeeklyCalendar from "./WeeklyCalendar";

/**
 * Next.js keeps visited pages alive (cacheComponents), so remount on every fresh navigation
 * here; otherwise a regenerated schedule could show the previous one.
 */
export default function ScheduleView() {
  const { bfcacheId } = useRouter();
  return <SavedScheduleView key={bfcacheId} />;
}

/** Reads the saved setup and schedule from this device and shows them as a weekly calendar. */
function SavedScheduleView() {
  const isClient = useIsClient();
  const router = useRouter();
  if (!isClient) {
    return <p className="text-sm text-zinc-500">Loading your schedule…</p>;
  }

  const setup = loadSetup();
  const schedule = setup ? loadSchedule(setup) : null;

  if (!setup || !schedule) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-xl border border-raspberry-100 bg-white p-6 shadow-sm">
        <h1 className="text-2xl font-bold tracking-tight">No schedule yet</h1>
        <p className="text-zinc-600">Set up your goals and we&apos;ll generate a weekly schedule for you.</p>
        <Link
          href="/"
          className="rounded-full bg-raspberry-600 px-6 py-3 font-semibold text-white shadow-sm hover:bg-raspberry-700"
        >
          Set up your goals
        </Link>
      </div>
    );
  }

  const tries = schedule.attempts.length;

  return (
    <>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold uppercase tracking-wider text-raspberry-600">
            60-day challenge
          </span>
          <h1 className="text-3xl font-bold tracking-tight">Your weekly schedule</h1>
          <p className="inline-flex w-fit rounded-full bg-raspberry-100 px-3 py-1 text-sm font-medium text-raspberry-700">
            Repeats for {WEEKS} weeks starting {formatStartDate(schedule.startDate)}
          </p>
        </div>
        <div className="flex items-center gap-4">
          <Link href="/" className="text-sm font-semibold text-raspberry-600 hover:text-raspberry-700">
            ← Edit goals
          </Link>
          <button
            type="button"
            onClick={() => {
              if (!window.confirm("Clear your current goals, unavailability and schedule, and start fresh?")) return;
              clearSetup();
              router.push("/");
            }}
            className="rounded-full bg-raspberry-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-raspberry-700 focus:outline-none focus:ring-2 focus:ring-raspberry-300 focus:ring-offset-2"
          >
            Set new goals
          </button>
        </div>
      </header>

      <WeeklyCalendar blocks={schedule.blocks} goals={setup.goals} unavailable={setup.unavailable} />

      <p className="text-sm text-zinc-500">
        Passed every check {tries === 1 ? "on the first try" : `after ${tries} tries`}. Saved on this device.
      </p>
    </>
  );
}
