import { describe, expect, it } from "vitest";
import { openDb, setSetting } from "@stack/db";
import { buildApp } from "./app.js";

// Friday Dec 18 2026, 4:42 PM
function setup(now = new Date(2026, 11, 18, 16, 42)) {
  const db = openDb(":memory:");
  setSetting(db, "start_date", "2026-12-07");
  return buildApp({ db, now: () => now });
}
const meal = (date: string, kcal: number, protein: number, extra: object = {}) => ({
  date,
  name: "Chicken rice bowl",
  kcal,
  protein,
  carbs: 80,
  fat: 20,
  ...extra,
});

describe("nutrition api", () => {
  it("starts empty with the default targets", async () => {
    const body = (await setup().inject("/api/nutrition")).json();
    expect(body.today).toBe("2026-12-18");
    expect(body.targets).toEqual({ kcal: 2500, protein: 160, carbs: 310, fat: 70, water: 3000 });
    expect(body.day).toMatchObject({ date: "2026-12-18", verdict: "empty", meals: [] });
    expect(body.week.days).toHaveLength(7);
  });

  it("logs a meal at the current time today and grades the day", async () => {
    const app = setup();
    const r = await app.inject({ method: "POST", url: "/api/nutrition/meals", payload: meal("2026-12-18", 780, 52, { estimate: true }) });
    expect(r.statusCode).toBe(200);
    const body = r.json();
    expect(body.day.meals).toEqual([expect.objectContaining({ at: 16 * 60 + 42, kcal: 780, estimate: true })]);
    expect(body.day.totals).toMatchObject({ kcal: 780, protein: 52 });
    expect(body.day.verdict).toBe("open");
    expect(body.saved[0]).toMatchObject({ name: "Chicken rice bowl", kcal: 780 });
  });

  it("logs after midnight as part of the same day until the 4 AM lock", async () => {
    const app = setup(new Date(2026, 11, 19, 1, 30));
    const body = (await app.inject({ method: "POST", url: "/api/nutrition/meals", payload: meal("2026-12-18", 300, 20) })).json();
    expect(body.today).toBe("2026-12-18");
    expect(body.day.meals[0].at).toBe(24 * 60 + 90);
  });

  it("scores past days and the week, and never touches the day's W or L", async () => {
    const app = setup();
    await app.inject({ method: "POST", url: "/api/nutrition/meals", payload: meal("2026-12-16", 2500, 170, { at: 720 }) });
    await app.inject({ method: "POST", url: "/api/nutrition/meals", payload: meal("2026-12-17", 2100, 170, { at: 720 }) });
    const body = (await app.inject("/api/nutrition?day=2026-12-16")).json();
    expect(body.day.verdict).toBe("on");
    expect(body.week).toMatchObject({ logged: 2, onTarget: 1, streak: 0, best: 1 });
    const day = (await app.inject("/api/days/2026-12-16")).json();
    expect(day.log).toBeNull();
  });

  it("edits and deletes a meal", async () => {
    const app = setup();
    const { id } = (await app.inject({ method: "POST", url: "/api/nutrition/meals", payload: meal("2026-12-18", 500, 30) })).json();
    const e = await app.inject({ method: "PUT", url: `/api/nutrition/meals/${id}`, payload: meal("2026-12-18", 650, 45, { at: 600, name: "Bowl" }) });
    expect(e.json().day.meals[0]).toMatchObject({ name: "Bowl", kcal: 650, at: 600 });
    const d = await app.inject({ method: "DELETE", url: `/api/nutrition/meals/${id}` });
    expect(d.json().day.meals).toEqual([]);
    expect((await app.inject({ method: "DELETE", url: `/api/nutrition/meals/${id}` })).statusCode).toBe(404);
  });

  it("refuses future days and broken meals", async () => {
    const app = setup();
    const future = await app.inject({ method: "POST", url: "/api/nutrition/meals", payload: meal("2026-12-19", 500, 30) });
    expect(future.statusCode).toBe(400);
    const big = await app.inject({ method: "POST", url: "/api/nutrition/meals", payload: meal("2026-12-18", 9000, 30) });
    expect(big.json().error).toMatch(/Calories/);
    const blank = await app.inject({ method: "POST", url: "/api/nutrition/meals", payload: meal("2026-12-18", 500, 30, { name: " " }) });
    expect(blank.statusCode).toBe(400);
  });

  it("sets water for a day, and clearing it to zero removes it", async () => {
    const app = setup();
    const w = await app.inject({ method: "PUT", url: "/api/nutrition/water/2026-12-18", payload: { ml: 1500 } });
    expect(w.json().day.totals.water).toBe(1500);
    const z = await app.inject({ method: "PUT", url: "/api/nutrition/water/2026-12-18", payload: { ml: 0 } });
    expect(z.json().day.totals.water).toBe(0);
    const bad = await app.inject({ method: "PUT", url: "/api/nutrition/water/2026-12-18", payload: { ml: 50000 } });
    expect(bad.statusCode).toBe(400);
  });

  it("changes targets, and the grades follow them", async () => {
    const app = setup();
    await app.inject({ method: "POST", url: "/api/nutrition/meals", payload: meal("2026-12-17", 2000, 130, { at: 720 }) });
    const t = await app.inject({
      method: "PUT",
      url: "/api/nutrition/targets?day=2026-12-17",
      payload: { kcal: 2000, protein: 130, carbs: 250, fat: 60, water: 2500 },
    });
    expect(t.json().day.verdict).toBe("on");
    const bad = await app.inject({ method: "PUT", url: "/api/nutrition/targets", payload: { kcal: 0, protein: 130, carbs: 250, fat: 60, water: 2500 } });
    expect(bad.statusCode).toBe(400);
  });
});
