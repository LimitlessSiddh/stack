import assert from "node:assert/strict";

/** Leaves today with only Spiritual, so the workout is open and a credit is worth cashing. */
export async function openDay({ api, url }) {
  const { today } = await api("/api/overview");
  const { entries, diary } = (await api(`/api/days/${today}`)).log;
  const put = async (list) => {
    const r = await fetch(`${url}/api/days/${today}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ entries: list, diary }),
    });
    assert.ok(r.ok, `couldn't set the day: ${r.status}`);
  };
  await put(entries.filter((e) => e.pillar === "grat"));
  return {
    today,
    put,
    grat: entries.filter((e) => e.pillar === "grat"),
    restore: async () => {
      await fetch(`${url}/api/days/${today}/workout-off`, { method: "DELETE" });
      await put(entries);
    },
  };
}

export default async function credits({ page, step, shot, api, url }) {
  const day = await openDay({ api, url });
  const load = () => api(`/api/days/${day.today}`);
  const stat = page.getByLabel("Rest credits", { exact: true });
  const panel = page.locator("aside.panel");

  await step("cashing in takes only the workout off", async () => {
    await page.goto(url);
    await page.getByRole("button", { name: "Today 1 of 4" }).waitFor();
    await stat.getByRole("button", { name: "Cash in" }).click();
    await shot("why");
    await page.getByRole("dialog", { name: "Cash in a rest credit" }).getByText("Recovery").click();
    await stat.getByText("Workout off today", { exact: true }).waitFor();
    await panel.getByText("Off today").waitFor();
    await panel.getByText("2 to go: 20 min mental and 4 h financial").waitFor();
    const d = await load();
    assert.equal(d.result, "live");
    assert.equal(d.log.workoutOff, "Recovery");
    assert.equal(d.log.rest, null);
    await shot("off");
  });
  await step("the other three then win the day", async () => {
    await day.put([
      ...day.grat,
      { pillar: "ment", label: "Read", amount: 20 },
      { pillar: "work", label: "Flow", amount: 4 },
    ]);
    await page.reload();
    await page.getByRole("button", { name: "Today won" }).waitFor();
    assert.equal((await load()).result, "won");
    await shot("won");
  });
  await step("undo gives the credit back and reopens the day", async () => {
    await stat.getByRole("button", { name: "Undo" }).click();
    await page.getByRole("button", { name: "Today 3 of 4" }).waitFor();
    assert.equal((await load()).result, "live");
    assert.equal((await load()).log.workoutOff, null);
  });
  await day.restore();
}
