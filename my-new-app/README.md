This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## About
Inspired by the 60-day challenge I have embarked on since November 1st, where I set out a few actionable goals to create more intentionality in a specific life category. In my case, to be more intentional in my career, I have set a daily goal to study system design for 30 minutes and a weekly goal of doing 2-3 mindset sessions.
## Vision
A user can set 2 or 3 actionable goals that can be either daily or weekly goals that will be done for the next 60 days. 
Have a fallback action for days where mentally you are at capacity
Have a calendar with all your goals scheduled into your week
Users can sign in to their account
Users can see a tracker of their progress
Who is it for?
This web app is for people that want to accomplish their goals while reducing their mental CPU load by simply having a laid out schedule. Additionally, there will be a higher likelihood of sticking to your goals since you will get visual feedback on your progress
## MVP 0
A user can set 2 or 3 actionable goals that can be either daily or weekly goals that will be done for the next 60 days. 
User also inputs what days and what times they are not available
Have AI generate a weekly schedule (cheaper to produce a weekly schedule
Validate that the schedule fits into the user’s constraints
### Data Model

```
type Goal = { id: string; title: string; durationMin: number;
              cadence: "daily" | "weekly"; timesPerWeek?: number;
              fallbackAction?: string };
type Unavailable = { day: 0|1|2|3|4|5|6; start: string; end: string }; // "09:00"
type Block = { goalId: string; day: number; start: string; end: string };
type Schedule = { startDate: string; weeks: 8; template: Block[] };
```



### Tech Stack
Next.js, 
TypeScript
Tailwind
Gemini
deployed on Vercel


### How does the validator work?
Checks of each of these requirements to ensure the provided schedule is valid:
Ensure the scheduled time blocks do not conflict with their unavailable times
Goal blocks don't overlap each other, not just user’s unavailable times
each block's length matches the goal's duration
every daily goal appears every day
Ensure that each daily goal is only scheduled once per day
every block points to a goal that actually exists (models do make up IDs)
weekly goals happen exactly N times per week, which means your goal needs a frequency field

### Measuring success
The share of AI schedules that pass validation on the first try
How many retries a schedule needs on average
Which rule fails most often

### What an agent got wrong



### Next steps
Visualize the user’s progress
Integrate a fallback option for users
Users have their own accounts
Ensure the user's goals are actually reasonable in terms of time available in a day or week.
Have the calendar show the schedule for the next 8 weeks
