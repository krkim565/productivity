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
The background color was set to a grey color whenever the device is in dark mode, but it made the UI feel dulled out. I asked Claude to fix that by using our Raspberry accent color.

### 5. 
I see FormEvent is shown as deprecated

### 6. 
Had to extract the status an error messages in such a way that they are reusable
