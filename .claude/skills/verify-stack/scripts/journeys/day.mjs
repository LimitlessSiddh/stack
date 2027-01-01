import assert from "node:assert/strict";

export default async function day({ page, step, shot, api, url }) {
  const panel = page.locator("aside.panel");
  const { today } = await api("/api/overview");
  const load = () => api(`/api/days/${today}`);
  const work = (d) => d.log.entries.filter((e) => e.pillar === "work").reduce((n, e) => n + e.amount, 0);
  /** Saves happen as you type, so poll the API instead of sleeping. */
  const until = async (ok) => {
    for (let i = 0; i < 40; i++) {
      const d = await load();
      if (ok(d)) return d;
      await page.waitForTimeout(200);
    }
    assert.fail(`never saved: ${JSON.stringify((await load()).log)}`);
  };
  const result = page.getByRole("button", { name: /^Today (won|\d of 4)$/ });

  await step("today starts 3 of 4, short on work", async () => {
    await page.goto(url);
    await panel.getByText("1 to go: 1.5 h financial").waitFor();
    assert.equal(await result.innerText(), "Today 3 of 4");
  });
  await step("logging work to 4 hours wins the day", async () => {
    const more = panel.getByRole("button", { name: "More" }).nth(2);
    while (work(await load()) < 4) {
      const was = work(await load());
      await more.click();
      await until((d) => work(d) > was);
    }
    await page.getByRole("button", { name: "Today won" }).waitFor();
    await shot("won");
    assert.equal((await load()).result, "won");
  });
  await step("the win survives a reload and counts in the record", async () => {
    await page.reload();
    await page.getByRole("button", { name: "Today won" }).waitFor();
    assert.equal((await api("/api/overview")).stats.streak, 10);
  });
  await step("without Mental the day is open again, and 20 minutes of reading wins it back", async () => {
    await panel.getByRole("button", { name: "Remove" }).nth(1).click();
    await until((d) => !d.log.entries.some((e) => e.pillar === "ment") && d.result === "live");
    await panel.getByText("1 to go: 20 min mental").waitFor();
    await panel.getByRole("button", { name: "Read", exact: true }).click();
    await until((d) => d.result === "won");
    await shot("mental");
  });
  await step("taking the work back reopens the day", async () => {
    const less = panel.getByRole("button", { name: "Less" }).nth(2);
    while (work(await load()) > 2.5) {
      const was = work(await load());
      await less.click();
      await until((d) => work(d) < was);
    }
    await page.getByRole("button", { name: "Today 3 of 4" }).waitFor();
    assert.equal((await load()).result, "live");
  });
}
