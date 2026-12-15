import { describe, expect, it } from "vitest";
import { openDb, setSetting } from "@stack/db";
import { buildApp } from "./app.js";

function setup(now = new Date(2026, 11, 14, 9, 0)) {
  const db = openDb(":memory:");
  setSetting(db, "start_date", "2026-12-07");
  let clock = now;
  const app = buildApp({ db, now: () => clock });
  return { app, db, setClock: (d: Date) => (clock = d) };
}
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m);
const work = async (app: ReturnType<typeof setup>["app"], date: string) =>
  ((await app.inject(`/api/days/${date}`)).json().log?.entries ?? []).filter(
    (e: { pillar: string }) => e.pillar === "work",
  );

describe("work timer api", () => {
  it("starts, survives a restart, and logs to the Work pillar on stop", async () => {
    const { app, db, setClock } = setup();
    const s = await app.inject({ method: "POST", url: "/api/timer/start", payload: { label: " Flow " } });
    expect(s.json().timer).toMatchObject({ label: "Flow" });
    // a fresh server on the same database still sees it
    const again = buildApp({ db, now: () => at(14, 10) });
    expect((await again.inject("/api/timer")).json().timer.label).toBe("Flow");
    setClock(at(14, 10, 23));
    const r = await app.inject({ method: "POST", url: "/api/timer/stop" });
    expect(r.json()).toMatchObject({ timer: null, logged: [{ date: "2026-12-14", minutes: 83 }] });
    expect(await work(app, "2026-12-14")).toEqual([{ pillar: "work", label: "Flow", amount: 83 / 60 }]);
  });

  it("adds onto a hand-logged entry with the same name and keeps the diary", async () => {
    const { app, setClock } = setup();
    await app.inject({
      method: "PUT",
      url: "/api/days/2026-12-14",
      payload: { entries: [{ pillar: "work", label: "Tutoring", amount: 2 }], diary: "hi" },
    });
    await app.inject({ method: "POST", url: "/api/timer/start", payload: { label: "Tutoring" } });
    setClock(at(14, 11));
    await app.inject({ method: "POST", url: "/api/timer/stop" });
    const d = (await app.inject("/api/days/2026-12-14")).json();
    expect(d.log.entries).toEqual([{ pillar: "work", label: "Tutoring", amount: 4 }]);
    expect(d.log.diary).toBe("hi");
  });

  it("splits at the 4 AM lock without marking the old day edited", async () => {
    const { app, setClock } = setup(at(15, 3));
    await app.inject({ method: "POST", url: "/api/timer/start", payload: { label: "Stack" } });
    setClock(at(15, 5));
    const r = await app.inject({ method: "POST", url: "/api/timer/stop" });
    expect(r.json().logged).toEqual([
      { date: "2026-12-14", minutes: 60 },
      { date: "2026-12-15", minutes: 60 },
    ]);
    const old = (await app.inject("/api/days/2026-12-14")).json();
    expect(old.log.editedAt).toBeNull();
    expect(await work(app, "2026-12-15")).toHaveLength(1);
  });

  it("caps a forgotten timer at 12 hours", async () => {
    const { app, setClock } = setup(at(14, 8));
    await app.inject({ method: "POST", url: "/api/timer/start", payload: { label: "Flow" } });
    setClock(at(15, 12));
    const r = await app.inject({ method: "POST", url: "/api/timer/stop" });
    expect(r.json()).toMatchObject({ capped: true, logged: [{ date: "2026-12-14", minutes: 720 }] });
  });

  it("refuses a second timer, a blank name, and a stop with nothing running", async () => {
    const { app } = setup();
    expect(
      (await app.inject({ method: "POST", url: "/api/timer/start", payload: { label: "" } })).statusCode,
    ).toBe(400);
    await app.inject({ method: "POST", url: "/api/timer/start", payload: { label: "Flow" } });
    expect(
      (await app.inject({ method: "POST", url: "/api/timer/start", payload: { label: "X" } })).statusCode,
    ).toBe(409);
    await app.inject({ method: "DELETE", url: "/api/timer" });
    expect((await app.inject("/api/timer")).json().timer).toBeNull();
    expect((await app.inject({ method: "POST", url: "/api/timer/stop" })).statusCode).toBe(409);
    expect(await work(app, "2026-12-14")).toEqual([]);
  });
});
