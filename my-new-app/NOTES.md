## Notes throughout the development process
### Claude Opus 5.5
#### 1. 
`GoalSetupForm.tsx` was 349 lines initially. This is an example of where we, as the user, have to enforce modularity and reusability of our components. Without these our code is not as maintainable as it could be.

#### 2. New technologies
Since prompting gemini through the Gen AI SDK and building a calendar are both new to me. I had to ask a lot of questions before accepting the initial code given to me.

#### 3. Old goals came back after "Set new goals"
**Issue:** Pressing "Set new goals" on the schedule page cleared the saved goals from localStorage and went back to `/`, but the form still showed the old goals. They only went away after a manual refresh.

**Why:** `next.config.ts` turns on `cacheComponents`. With it, Next.js doesn't unmount a page when you leave it; it hides it with React's `<Activity>` and keeps its state (up to 3 routes). So the form never remounted and never re-read localStorage: it still held the old goals in React state. The schedule page had the same hidden bug: after regenerating, it could have shown the previous schedule.

**Solution:** Use `router.bfcacheId` (from `useRouter()` in `next/navigation`) as the React `key` of the components that read from localStorage (the form in `GoalSetupForm.tsx` and the schedule in `ScheduleView.tsx`). `bfcacheId` changes on every fresh navigation (a `<Link>` click or `router.push`), so the component remounts and reads storage again. It stays the same for the browser's back/forward buttons, so going back still restores what you were looking at.

**Lesson:** This version of Next.js keeps visited pages alive by default. Any component that reads data outside React (localStorage here) has to be reset on purpose when you navigate to it. See `node_modules/next/dist/docs/app/guides/preserving-ui-state.md`.

### 4. Odd background color
The background turned grey whenever the device was in dark mode, which made the UI feel dulled out. `globals.css` still had the starter template's dark-mode rule, which made the page background almost black. The pages put a see-through raspberry tint (`bg-raspberry-50/60`) on top of it, so it came out grey. I asked Claude to fix it: it removed the dark-mode rule so the light raspberry tint shows again, and added `color-scheme: light` so the browser's own controls (time pickers, radio buttons) stay light too. The app is light-only for now.

### 5. `FormEvent` is deprecated
**Issue:** The editor showed `FormEvent` (used to type `handleSubmit` in `GoalSetupForm.tsx`) as deprecated.

**Why:** In the current React types (`@types/react` 19), `FormEvent` is marked deprecated because there's no real "form event" in the browser. You're meant to use the specific event instead: `SubmitEvent`, `ChangeEvent` or `InputEvent`.

**Solution:** `handleSubmit` now takes `SubmitEvent<HTMLFormElement>`.

**Lesson:** The AI wrote code that compiled, but it used an API that's on its way out. Watch for strikethroughs and deprecation warnings in the editor, even when everything works.

### 6. Reusable status and error messages
The form had its error and status messages written out inline, and the two error boxes were styled slightly differently. I had the agent pull them into reusable components:
- `Alert.tsx` shows an error (`role="alert"`). It takes an optional `action`, e.g. `{ label: "Try again", onClick }`.
- `StatusMessage.tsx` shows a progress note, like "Asking Gemini…" (`role="status"`, which screen readers announce politely).

Both errors now share one look.

### 7. Splitting up `GoalSetupForm.tsx`
Following up on #1, `GoalSetupForm.tsx` went from 410 lines to about 235:
- **`GoalFields.tsx`** shows the fields for one goal (title, session length, how often, times per week). It gets the goal and reports changes through `onChange`. `onRemove` is optional, so the form decides which goals can be removed and the card doesn't need to know the minimum of 2.
- **`UnavailabilityFields.tsx`** shows the row for each day of the week, with a small `TimeRange` component for each start–end–✕ row. The `DAYS` list and the `BlockDraft` type moved here.
- **One component per file:** `GoalSetupForm.tsx` used to export `SavedGoalSetupForm` as its default, and the file name didn't match. React convention is that the default export matches the file name, so `SavedGoalSetupForm` (which loads saved data and resets the form with a `key`) now has its own file, and `page.tsx` renders it. Because of that, the `bfcacheId` fix from #3 now lives in `SavedGoalSetupForm.tsx`.

The form still owns all the state and the submit logic. The new components only display what they're given and report changes back, which is what makes them reusable.

### 8. Shared styles as components, not class strings
The first split put the shared input and label Tailwind classes in `app/components/formStyles.ts`. That file didn't belong in a `components` folder. In React, you share styling by sharing a component, so it was replaced with:
- **`Input.tsx`**, an `<input>` with the app's style built in. It passes through every normal input prop, and `className` adds to the base style, e.g. `className="w-32"`.
- **`Field.tsx`**, a label with its control underneath: `<Field label="Title"><Input … /></Field>`. Wrapping the input in the label links them without needing `id`/`htmlFor`.

The alternatives were moving the file to `lib/` (still passing class strings around) or Tailwind classes in `globals.css` (the styles live far from the components, and typos in class names don't get caught).
