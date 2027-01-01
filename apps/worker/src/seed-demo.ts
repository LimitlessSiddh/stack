/**
 * Fills a separate demo database with three months of made-up days, for screenshots and trying things out.
 * Never touches your real data: run with DATABASE_PATH=data/demo.db (the "seed:demo" script does).
 */
import { RULES, addDays, logicalToday, weekStart, type Entry, type IdeaTag } from "@stack/core";
import {
  addFocusSession,
  addIdea,
  addMeal,
  dbPath,
  openDb,
  saveDay,
  saveProfile,
  saveRecap,
  saveSummary,
  saveThreads,
  saveWeighIn,
  saveWorkout,
  setRest,
  setSetting,
  setWater,
  updateIdea,
} from "@stack/db";
import { demoFitness } from "./fitness-demo.js";
import { factBullets, contentHash } from "@stack/core";

if (!/demo/.test(dbPath())) {
  console.error("Refusing to seed: set DATABASE_PATH to a demo file, e.g. data/demo.db");
  process.exit(1);
}
const db = openDb();
let seed = 7;
const rnd = () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)]!;
const today = logicalToday(new Date());
const start = addDays(today, -96);
setSetting(db, "start_date", start);
for (let i = 0; i < 96; i++) {
  const d = addDays(start, i);
  if (i === 47) continue; // one unlogged day
  if (i === 72) {
    setRest(db, d, "Sick", { edited: false });
    continue;
  }
  const win = i >= 90 || rnd() < 0.7;
  const ex: Entry[] = [
    {
      pillar: "ex",
      label: pick(["Gym, push day", "Gym, legs", "Walk", "Run", "Basketball"]),
      amount: pick([30, 45, 60, 75]),
    },
  ];
  let work: Entry[] = [
    { pillar: "work", label: "Tutoring", amount: pick([1.5, 2, 2.5, 3]) },
    { pillar: "work", label: "Flow", amount: pick([1.5, 2, 2.5, 3, 3.5]) },
  ];
  if (rnd() < 0.3) work.push({ pillar: "work", label: "Betting content", amount: 1 });
  let grat: Entry[] = [
    {
      pillar: "grat",
      label: pick(["Morning prayer", "Dinner with family", "Helped a friend out", "Called someone I love"]),
      amount: 0,
    },
  ];
  // four wins from 2027 on; the days before it need three
  const ment: Entry[] =
    d >= RULES.fourWinsFrom ? [{ pillar: "ment", label: pick(["Read", "Write", "Create"]), amount: 25 }] : [];
  let move = ex;
  if (!win) {
    const miss = pick(["work", "work", "ex", "grat"]);
    if (miss === "work") work = [{ pillar: "work", label: "Flow", amount: pick([1.5, 2, 3]) }];
    if (miss === "ex") move = [];
    if (miss === "grat") grat = [];
  }
  const diary = pick([
    "Locked in after the gym.",
    "Tutoring went well today.",
    "Tired but showed up.",
    "Family dinner, no screens.",
    "",
  ]);
  saveDay(db, d, { entries: [...move, ...ment, ...work, ...grat], diary }, { edited: false });
  const log = {
    date: d,
    entries: [...move, ...ment, ...work, ...grat],
    diary,
    rest: null,
    workoutOff: null,
    editedAt: null,
    summary: null,
    summaryAt: null,
    summaryHash: null,
  };
  saveSummary(db, d, factBullets(log), "auto", contentHash(log));
}
saveDay(
  db,
  today,
  {
    entries: [
      { pillar: "ex", label: "Walk", amount: 30 },
      ...(today >= RULES.fourWinsFrom ? [{ pillar: "ment" as const, label: "Read", amount: 20 }] : []),
      { pillar: "work", label: "Flow", amount: 2.5 },
      { pillar: "grat", label: "Morning prayer", amount: 0 },
    ],
    diary: "",
  },
  { edited: false },
);
const IDEAS: [number, IdeaTag, string, ("pin" | "used")?][] = [
  [92, "content", "Clip series: one bad beat a week, explain what the model saw", "used"],
  [85, "build", "Flow should show the line move since the morning scan"],
  [77, "content", '"I paper bet for 30 days" video once the record hits 100 days', "pin"],
  [70, "life", "Call grandma every Sunday, put it in the calendar", "used"],
  [64, "money", "Sell a cheap weekly props sheet once the model proves out"],
  [58, "random", "Name the loss streaks after storms so they feel less personal"],
  [44, "content", "Thread: the three bets I did not make this week and why"],
  [37, "money", "Tutoring: group session on Saturdays instead of four one-on-ones", "used"],
  [30, "build", "Flow: let me log a pick straight from the hover card"],
  [22, "content", "Series: grade my own picks on camera, wins and losses, no edits"],
  [18, "random", 'A "cold take" feed: picks the model hates most that day', "pin"],
  [11, "content", "Compare Betway prices to the market and show where I lose value"],
  [5, "build", "Flow: streak badges on players who hit four straight"],
  [2, "life", "Phone in the other room until noon, every day"],
  [1, "content", "Explain the overall-rating rule in 45 seconds"],
  [0, "build", "Ideas page: let me shuffle when my head is empty"],
];
/** Content ideas get a description, and two are being made, so the Content board has something to show. */
const DETAILS: Record<string, [string, "making"?]> = {
  "Clip series": [
    "Every Monday, take the worst beat of the week and walk through what the model saw. 60 seconds.",
  ],
  '"I paper bet': [
    "Once Stack hits 100 days, film the whole 30-day paper-bet run: the record, best and worst days.",
  ],
  "Thread: the three": [
    "Every Sunday: three bets I almost made and why I passed. Shows the discipline side.",
  ],
  "Series: grade my": ["Weekly video grading every pick on camera. Wins and losses, no edits.", "making"],
  "Compare Betway": [
    "Side-by-side of Betway prices vs the market for one slate. Where am I losing value?",
    "making",
  ],
  "Explain the overall": [
    "45-second explainer: no Overs on sub-80 players, no Unders on 80+, then the streak twist.",
  ],
};
for (const [ago, tag, text, flag] of IDEAS) {
  const extra = Object.entries(DETAILS).find(([k]) => text.startsWith(k))?.[1];
  const i = addIdea(db, addDays(today, -ago), text, tag, { details: extra?.[0] ?? "" });
  if (extra?.[1]) updateIdea(db, i.id, { stage: extra[1] });
  if (flag === "pin") updateIdea(db, i.id, { pinned: true });
  if (flag === "used") updateIdea(db, i.id, { used: true });
}
// health: four months of training and weigh-ins
const fit = demoFitness(today);
saveProfile(db, fit.profile);
for (const w of fit.weighIns) saveWeighIn(db, w.date, w.weight);
for (const { id: _id, ...w } of fit.workouts) saveWorkout(db, w);
// nutrition: last week logged every day, the week before only three days, nothing before that
const ate = addDays(weekStart(today), -7);
const eat = (date: string, scale: number) => {
  const meals: [number, string, number, number, number, number][] = [
    [780, "Protein smoothie", 620, 45, 75, 16],
    [990, "Chicken rice bowl", 900, 62, 110, 24],
    [1200, "Pasta with beef", 980, 58, 125, 30],
  ];
  for (const [at, name, ...m] of meals) {
    const [kcal, protein, carbs, fat] = m.map((v) => Math.round(v * scale)) as [
      number,
      number,
      number,
      number,
    ];
    addMeal(db, { date, at, name, kcal, protein, carbs, fat, estimate: true });
  }
  setWater(db, date, scale < 1 ? 2000 : 3000);
};
[1, 1.02, 0.7, 1, 1.05, 0.98, 1].forEach((scale, i) => eat(addDays(ate, i), scale));
[0, 2, 3].forEach((i) => eat(addDays(ate, i - 7), 0.8));
addFocusSession(db, { date: addDays(ate, 1), activity: "reading", minutes: 30 });
// finished threads: a busy yesterday (overlaps, one from days before, one past midnight, one with no time), a
// quiet day before it, and nothing read further back
const yday = addDays(today, -1);
const when = (date: string, h: number, m: number) => {
  const [y, mo, d] = date.split("-").map(Number);
  return new Date(y!, mo! - 1, d!, h, m).toISOString();
};
const THREADS: [
  title: string,
  startedAt: string | null,
  resolvedAt: string | null,
  times: string[],
  open?: true,
][] = [
  [
    "Fix the props table on phones",
    when(yday, 10, 5),
    when(yday, 11, 20),
    [when(yday, 10, 5), when(yday, 10, 18), when(yday, 11, 18)],
  ],
  [
    "Compare Betway prices to the market",
    when(yday, 10, 10),
    when(yday, 10, 40),
    [when(yday, 10, 10), when(yday, 10, 28)],
  ],
  ["Clean up old branches", when(addDays(today, -4), 18, 0), when(yday, 10, 12), []],
  [
    "Plan the Sunday video",
    when(yday, 15, 30),
    when(yday, 16, 25),
    [when(yday, 15, 30), when(yday, 15, 48), when(yday, 16, 5)],
  ],
  [
    "Speed up the morning scan",
    when(yday, 23, 40),
    when(today, 1, 20),
    [when(yday, 23, 40), when(yday, 23, 58), when(today, 0, 15), when(today, 1, 18)],
  ],
  ["Draft the tutoring message", null, null, []],
  ["Rework the pitch deck", when(yday, 13, 5), null, [when(yday, 13, 5), when(yday, 13, 24)], true],
];
saveThreads(db, {
  projectId: "chan_demo",
  days: [addDays(today, -2), yday],
  readAt: when(today, 1, 45),
  threads: THREADS.map(([title, startedAt, resolvedAt, times, open = false], i) => ({
    id: `cmsg_demo${i}`,
    title,
    project: "Demo",
    projectId: "chan_demo",
    startedAt,
    resolvedAt,
    times,
    open,
  })),
});
const lastWeek = addDays(weekStart(today), -7);
const RECAP = {
  good: "Won four days and hit the gym three times. Got the pitch deck done and Flow stopped crashing in the morning.",
  bad: "Skipped the workout Saturday and only got 2 h of work in on Sunday.",
  tips: [
    "Plan the weekend on Friday night",
    "Get a workout in before tutoring",
    "Start the timer when I sit down",
  ],
};
const SHIPPED = [
  ["Flow: morning scan runs on its own", "Flow fixes"],
  ["Pitch deck, second draft", "Pitch deck"],
  ["Flow: Board sorts by form", "Flow fixes"],
  ["Three clips from the Sunday video", "Sunday video"],
  ["Lesson plan for December", "Tutoring"],
  ["Work timer on every page", "Stack"],
  ["Resume for the spring internships", ""],
] as const;
saveRecap(
  db,
  lastWeek,
  {
    ...RECAP,
    title: "Pitch deck, Flow fixes and the Sunday video",
    themes: ["Flow fixes", "Pitch deck", "Sunday video", "Tutoring", "Stack", "Gym"],
    shipped: SHIPPED.map(([t]) => t),
    shippedIn: SHIPPED.map(([, p]) => p),
  },
  "demo",
);
// a recap from before shipped things had a project
saveRecap(
  db,
  addDays(lastWeek, -7),
  {
    ...RECAP,
    title: "Exams and the gym",
    themes: ["Exams"],
    shipped: ["Algorithms final", "Leg day PR"],
    shippedIn: [],
  },
  "demo",
);
console.log(`Seeded ${dbPath()} from ${start} to ${today}.`);
