# 60-Day Goal Scheduler
Live Demo: https://productivity-frvic11la-shaping-with-kim.vercel.app/
Video demo: 





https://github.com/user-attachments/assets/d41ebd34-e77b-4d2a-a4f5-32e3343601f6





Set 2–3 goals, tell the app when you're busy, and Gemini lays out a weekly schedule that repeats for the next 8 weeks.

## About
This app comes from the 60-day challenge I started on November 1st: a few actionable goals to bring more intentionality to one area of life. For my career, that meant studying system design for 30 minutes every day and doing 2–3 mindset sessions every week.

**Who is it for?** People who want to reach their goals without spending mental energy deciding when to work on them. A laid-out schedule removes that decision, and (once progress tracking exists) visual feedback makes it more likely you stick with it.

## Running the app

Requires Node.js and a [Gemini API key](https://aistudio.google.com/apikey).

```bash
cd my-new-app
npm install
```

Create `my-new-app/.env.local`:

```bash
GEMINI_API_KEY=your-key-here
# Optional: override the default model (gemini-3.8-flash; falls back to gemini-3.5-flash)
# GEMINI_MODEL=gemini-3.8-flash
```

Then:

```bash
npm run dev     # http://localhost:3000
npm test        # run the Vitest suite
npm run lint
```

Data is saved in the browser's localStorage, so there is no database or account to set up.

## How it works
1. On `/`, the user enters 2–3 goals (title, duration, daily or N times a week) and the times they're unavailable each day.
2. The app works out the free windows for each day (between 6am and 10pm, minus unavailable time) and checks the goals can fit at all.
3. A server action sends the goals and free windows to Gemini, which returns **one weekly template** as JSON. Its response schema restricts `goalId` to the real goal ids.
4. The validator checks the template. If it fails, the errors are sent back to Gemini as feedback and it tries again, up to 3 attempts.
5. A valid schedule is saved and shown on `/schedule` as a weekly calendar that repeats for 8 weeks, starting on a Sunday.

The AI handles the fuzzy preferences (consistent times, spreading sessions out). Code enforces the hard rules, because one cannot rely on AI being correct 100% of the time.

### Tech stack
Next.js, TypeScript, Tailwind CSS, Gemini (via the `@google/genai` SDK), Vitest. Deployed on Vercel.

### Data model

```ts
type Goal =
  | { id: string; title: string; durationMin: number; cadence: "daily"; fallbackAction?: string }
  | { id: string; title: string; durationMin: number; cadence: "weekly"; timesPerWeek: number; fallbackAction?: string };
type Unavailable = { day: 0|1|2|3|4|5|6; start: string; end: string }; // "09:00"
type Block = { goalId: string; day: number; start: string; end: string };
```

## How the validator works
[`lib/schedule/validator.ts`](lib/schedule/validator.ts) checks every rule below and returns all errors it finds, each tagged with its rule so failures can be counted.

| Rule | What it checks |
| --- | --- |
| `INVALID_BLOCK` | Day is 0–6, times are valid `HH:MM`, and the end is after the start |
| `UNKNOWN_GOAL` | Every block points to a goal that exists (models do make up ids) |
| `WRONG_DURATION` | Each block's length matches its goal's duration |
| `UNAVAILABLE_CONFLICT` | No block overlaps the user's unavailable times |
| `OVERLAP` | Goal blocks don't overlap each other (back-to-back is fine) |
| `DAILY_COUNT` | Each daily goal appears exactly once on every day |
| `WEEKLY_COUNT` | Each weekly goal appears exactly `timesPerWeek` times |

A malformed block is reported once and skipped by the later rules, so one bad block doesn't set off a pile of confusing errors.

## Measuring success
Every generation is logged (to localStorage and the server console) with the number of attempts, whether it passed on the first try, and the error count per rule. The metrics tracked:

- The share of AI schedules that pass validation on the first try
- How many retries a schedule needs on average
- Which rule fails most often

**Results so far (5 generations):** all 5 schedules passed validation on the first try, so there were 0 retries and 0 validation errors. Five runs is a small sample. More runs, and harder inputs (tighter free time, more goals), are needed to see if a rule is broken.

## What the AI agent got wrong
I built this with an AI coding agent. These are the places where I had to step in. More detail is in [NOTES.md](NOTES.md).

**1. Old goals came back after "Set new goals".** Pressing "Set new goals" on the schedule page cleared the saved goals and went back to `/`, but the form still showed the old ones until a manual refresh.
- *Why:* `next.config.ts` turns on `cacheComponents`. With it, Next.js doesn't unmount a page when you leave it. It hides the page with React's `<Activity>` and keeps its state. The form never remounted, so it never re-read localStorage. The schedule page had the same hidden bug.
- *Fix:* Use `router.bfcacheId` as the React `key` of the components that read localStorage (`SavedGoalSetupForm.tsx` and `ScheduleView.tsx`). It changes on every fresh navigation, so they remount. It stays the same for back/forward, so going back still restores the page.
- *Lesson:* This version of Next.js keeps visited pages alive by default. Any component that reads data from outside React has to be reset on purpose when you navigate to it.

**2. One oversized component.** The first version of `GoalSetupForm.tsx` was 349 lines. The agent doesn't enforce modularity on its own. I had to ask for the form to be split into smaller, reusable pieces to keep the code maintainable.

**3. A grey background in dark mode.** When the device was in dark mode, the whole app had a dull grey background instead of the light raspberry tint.
- *Why:* `globals.css` still had the starter template's dark-mode rule, which turns the page background almost black. The pages put a see-through raspberry tint (`bg-raspberry-50/60`) on top of it, so they came out grey. The agent saw the grey in its own screenshots, but it only mentioned it and left it alone because the problem was already there before its change.
- *Fix:* Remove the dark-mode rule so the app always uses its light colors, and add `color-scheme: light` so the browser's own controls (time pickers, radio buttons) stay light too.
- *Lesson:* An agent may leave a visible problem alone if it didn't cause it. Look at the screenshots and results yourself, and ask for the fix.

**4. A deprecated type.** The agent typed the form's submit handler with React's `FormEvent`, which the editor showed as deprecated (crossed out).
- *Why:* In the current React types (`@types/react` 19), `FormEvent` is deprecated because browsers have no real "form event". You're meant to use the specific event: `SubmitEvent`, `ChangeEvent` or `InputEvent`.
- *Fix:* `handleSubmit` in `GoalSetupForm.tsx` now takes `SubmitEvent<HTMLFormElement>`.
- *Lesson:* The code compiled and worked, but it used an API that's on its way out. Watch for strikethroughs and deprecation warnings in the editor, even when everything works.

## Built with AI
This app was built with AI coding tools (Claude Code with Claude Opus 5.5). Gemini and the Gen AI SDK, and building a calendar, were all new to me, so I asked questions about the generated code before accepting it. I read the Gemini prompt before testing schedule generation for the first time. I also reviewed it for component size and modularity and tested the app by hand, which is how I caught the stale-goals bug above.

## Next steps
- Visualize the user's progress
- Add a fallback action for days when you're at mental capacity
- User accounts (data currently lives only in one browser)
- Check that the goals are realistic for the time available in a day or week, beyond the current check that each goal fits in a free window
- Let the calendar step through each of the 8 weeks, instead of one repeating week
- Gemini schedules between 6am and 10pm by default. Let the user change that window.
- Let the user describe more scheduling preferences (night owl or morning person)
- Add some visuals while the user waits for Gemini to return schedule
- Improve the Unavailability form so that the user can select to repeat certain intervals
- Developer maintainability:
  - Improve directory structure
