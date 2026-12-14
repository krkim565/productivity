import SavedGoalSetupForm from "./components/SavedGoalSetupForm";

// Schedule generation (a Server Function on this page) can take several Gemini
// calls plus retries. lib/schedule/gemini.ts caps itself at 240s, under this.
export const maxDuration = 300;

export default function Home() {
  return (
    <div className="flex-1 bg-raspberry-50/60 text-zinc-900">
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-6 py-16">
        <header className="flex flex-col gap-2">
          <span className="text-sm font-semibold uppercase tracking-wider text-raspberry-600">
            60-day challenge
          </span>
          <h1 className="text-3xl font-bold tracking-tight">Set up your goals</h1>
          <p className="text-zinc-600">
            Tell us what you want to work on and when you&apos;re busy. We&apos;ll lay out your week so you
            don&apos;t have to think about it.
          </p>
        </header>
        <SavedGoalSetupForm />
      </main>
    </div>
  );
}
