import type { Metadata } from "next";
import ScheduleView from "../components/ScheduleView";

export const metadata: Metadata = {
  title: "Your weekly schedule · 60-Day Goals",
};

export default function SchedulePage() {
  return (
    <div className="flex-1 bg-raspberry-50/60 text-zinc-900">
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-6 py-16">
        <ScheduleView />
      </main>
    </div>
  );
}
