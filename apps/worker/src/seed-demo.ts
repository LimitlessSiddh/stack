/**
 * Fills a separate demo database with three months of made-up days, for screenshots and trying things out.
 * Never touches your real data: run with DATABASE_PATH=data/demo.db (the "seed:demo" script does).
 */
import { addDays, logicalToday, type Entry } from "@stack/core";
import { dbPath, openDb, saveDay, saveSummary, setRest, setSetting } from "@stack/db";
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
  saveDay(db, d, { entries: [...move, ...work, ...grat], diary }, { edited: false });
  const log = {
    date: d,
    entries: [...move, ...work, ...grat],
    diary,
    rest: null,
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
      { pillar: "work", label: "Flow", amount: 2.5 },
      { pillar: "grat", label: "Morning prayer", amount: 0 },
    ],
    diary: "",
  },
  { edited: false },
);
console.log(`Seeded ${dbPath()} from ${start} to ${today}.`);
