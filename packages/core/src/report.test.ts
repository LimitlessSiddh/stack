import { describe, expect, it } from "vitest";
import { setsText, workoutReports } from "./report.js";
import type { Workout } from "./fitness.js";

const bw = [{ date: "2026-12-01", weight: 148 }];
const dec7: Workout = {
  id: 1,
  date: "2026-12-07",
  name: "Shoulders + Arms",
  minutes: 60,
  notes: "",
  exercises: [
    { exercise: "c:smith incline press", muscle: "chest", sets: Array(4).fill({ weight: 90, reps: 8 }) },
    {
      exercise: "leg-press",
      sets: [
        { weight: 180, reps: 10 },
        { weight: 180, reps: 10 },
        { weight: 270, reps: 10 },
        { weight: 270, reps: 10 },
      ],
    },
    { exercise: "lateral", sets: Array(3).fill({ weight: 15, reps: 12 }) },
    { exercise: "c:rear delt fly", muscle: "shoulders", sets: Array(3).fill({ weight: 15, reps: 6 }) },
    { exercise: "c:cable curl", muscle: "arms", sets: Array(3).fill({ weight: 70, reps: 10 }) },
    { exercise: "c:reverse curl", muscle: "arms", sets: Array(3).fill({ weight: 40, reps: 10 }) },
  ],
};

describe("workout report", () => {
  it("matches the real Dec 7 workout", () => {
    const [r] = workoutReports([dec7], bw, "2026-12-07");
    expect(r).toMatchObject({ sets: 20, xp: 193, levelUps: 4 });
    expect(r!.lines.map((l) => l.xp)).toEqual([40, 33, 30, 30, 30, 30]);
    expect(r!.lines[1]!.sets).toBe("2 × 10 · 180 lb, 2 × 10 · 270 lb");
    expect(r!.levels.map((l) => [l.muscle, l.from, l.to, l.toNext])).toEqual([
      ["shoulders", 0, 5, 27],
      ["arms", 0, 5, 27],
      ["chest", 0, 4, 20],
      ["legs", 0, 3, 6],
    ]);
  });
  it("counts only what that workout added", () => {
    const later = { ...dec7, id: 2, date: "2026-12-09" };
    const [r] = workoutReports([later, dec7], bw, "2026-12-09");
    const sh = r!.levels.find((l) => l.muscle === "shoulders")!;
    expect(sh.from).toBe(5);
    expect(sh.xp).toBe(60);
    expect(workoutReports([dec7], bw, "2026-12-08")).toEqual([]);
  });
  it("writes sets in plain words", () => {
    expect(setsText([{ weight: 0, reps: 12 }], "lb")).toBe("1 × 12");
    expect(setsText([{ weight: 100, reps: 5 }], "kg")).toBe("1 × 5 · 45.5 kg");
  });
});
