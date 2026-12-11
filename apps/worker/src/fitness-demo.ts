/**
 * Made-up training for demos and screenshots: about four months of push / pull / legs, steady progress,
 * a small bulk, and leg day skipped for the last few weeks. Never written to your real database.
 */
import { addDays, type FitnessProfile, type WeighIn, type Workout, type WorkoutExercise } from "@stack/core";

export function demoFitness(today: string): {
  profile: FitnessProfile;
  workouts: Workout[];
  weighIns: WeighIn[];
} {
  let seed = 11;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const DAYS = 124;
  const start = addDays(today, -DAYS);
  const round5 = (v: number) => Math.round(v / 5) * 5;
  // [exercise, start working weight, end working weight, reps]
  const plans: Record<string, [string, number, number, number][]> = {
    Push: [
      ["bench", 105, 185, 6],
      ["ohp", 65, 110, 6],
      ["incline", 85, 145, 8],
      ["pushdown", 35, 70, 10],
      ["lateral", 15, 25, 12],
    ],
    Pull: [
      ["deadlift", 155, 285, 5],
      ["pull-up", 0, 25, 6],
      ["row", 85, 155, 8],
      ["curl", 40, 75, 8],
    ],
    Legs: [
      ["squat", 125, 235, 5],
      ["rdl", 95, 185, 8],
      ["leg-press", 200, 400, 10],
      ["calf", 90, 140, 12],
    ],
  };
  const order = ["Push", "Pull", "Legs"];
  const workouts: Workout[] = [];
  const weighIns: WeighIn[] = [];
  let k = 0;
  let id = 1;
  for (let i = 0; i <= DAYS; i++) {
    const d = addDays(start, i);
    const t = i / DAYS;
    // bodyweight: 164 -> about 175, a little noise
    if (i % 3 === 0 || i === DAYS)
      weighIns.push({ date: d, weight: Math.round((164 + t * 11 + (rnd() - 0.5) * 1.6) * 10) / 10 });
    const dow = new Date(`${d}T12:00:00`).getDay();
    if (![1, 2, 4, 6].includes(dow) || (rnd() < 0.08 && i < DAYS - 3)) continue;
    let name = order[k % 3]!;
    k++;
    // skipped leg day for the last 3+ weeks
    if (name === "Legs" && i > DAYS - 24) name = k % 2 ? "Push" : "Pull";
    const exercises: WorkoutExercise[] = plans[name]!.map(([ex, a, b, reps]) => {
      const w = round5(a + (b - a) * Math.pow(t, 0.8) + (rnd() - 0.5) * 6);
      const sets = [0, 1, 2].map((s) => ({
        weight: Math.max(0, w),
        reps: Math.max(3, reps - (s === 2 ? Math.floor(rnd() * 2) : 0)),
      }));
      return { exercise: ex, sets };
    });
    workouts.push({ id: id++, date: d, name, minutes: 50 + Math.round(rnd() * 25), notes: "", exercises });
  }
  // a fresh bench PR this week
  const last = [...workouts].reverse().find((w) => w.name === "Push");
  if (last) last.exercises[0]!.sets[0] = { weight: 195, reps: 5 };
  return {
    profile: {
      height: 70,
      frame: "m",
      unit: "lb",
      goalWeight: 180,
      goalKind: null,
      goalSince: null,
      weeklyTarget: 4,
    },
    workouts,
    weighIns,
  };
}
