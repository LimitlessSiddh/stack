import assert from "node:assert/strict";

export default async function journey({ page, step, shot, api, url }) {
  await page.goto(`${url}/#journey`);
  const weeks = page.getByRole("navigation", { name: "Weeks" }).getByRole("button");
  const shipped = page.getByRole("region", { name: "Shipped" });
  const saved = (await api("/api/journey")).weeks;

  await step("opens on the newest week with a recap", async () => {
    await page.getByRole("heading", { level: 1, name: saved.find((w) => w.recap).recap.title }).waitFor();
    for (const name of ["What I did good", "What I did bad", "Next week"])
      await page.getByRole("heading", { name }).waitFor();
  });
  await step("every shipped thing sits on its project's card", async () => {
    const card = (name) => shipped.getByRole("article").filter({ has: page.getByRole("heading", { name }) });
    assert.equal(await shipped.getByRole("article").count(), 6);
    assert.equal(await card("Flow fixes").getByRole("listitem").count(), 2);
    await card("More").getByText("Resume for the spring internships").waitFor();
    await shipped.getByText("Also worked on: Gym").waitFor();
    assert.equal(await shipped.getByRole("listitem").count(), 7);
  });
  await step("the recap lines up with the top section's edges", async () => {
    const box = (l) => l.boundingBox();
    const [left, right, low] = [
      await box(page.getByRole("navigation", { name: "Weeks" })),
      await box(page.getByRole("complementary", { name: "Objectives" })),
      await box(shipped),
    ];
    assert.ok(Math.abs(left.x - low.x) < 1);
    assert.ok(Math.abs(right.x + right.width - low.x - low.width) < 1);
  });
  await shot("cards");
  const health = page.getByRole("region", { name: "Health" });
  const part = (name) => health.getByRole("article", { name });
  await step("health shows a fully logged week, with the Health page's numbers", async () => {
    const week = saved.find((w) => w.recap).week;
    const food = (await api(`/api/nutrition?day=${week}`)).week;
    assert.equal(food.logged, 7);
    await part("Nutrition").getByText(`${food.onTarget} of 7 days on target`).waitFor();
    await part("Nutrition").getByText(food.avg.kcal.toLocaleString("en-US"), { exact: true }).first().waitFor();
    assert.equal(await part("Body").getByRole("listitem").count(), 5);
    await part("Focus").getByText("30 min of training").waitFor();
    const [cards, under] = [await shipped.boundingBox(), await health.boundingBox()];
    assert.ok(under.y >= cards.y + cards.height, "health sits under shipped");
    await health.scrollIntoViewIfNeeded();
    await shot("health-full");
  });
  await step("a day's column opens its card on hover", async () => {
    await part("Nutrition").getByRole("img", { name: /^Calories each day/ }).locator("> *").first().hover();
    await part("Nutrition").getByText(/kcal$/).first().waitFor();
    await page.mouse.move(0, 0);
  });
  await step("a recap saved before projects still shows what shipped", async () => {
    await weeks.nth(2).click();
    await shipped.getByRole("article").getByText("Algorithms final").waitFor();
    assert.equal(await shipped.getByRole("article").count(), 1);
    await shot("old-recap");
  });
  await step("health shows a week with only some days logged", async () => {
    await part("Nutrition").getByText("0 of 3 days on target").waitFor();
    await shot("health-partial");
  });
  await step("health shows a clean blank for a week with no meals", async () => {
    await weeks.nth(3).click();
    await part("Nutrition").getByText("No meals logged this week").waitFor();
    await part("Nutrition").getByText(/^Tracking started/).waitFor();
    assert.equal(await part("Body").getByRole("listitem").count(), 5);
    await shot("health-none");
  });
  await step("this week says the recap is coming", async () => {
    await weeks.first().click();
    await page.getByText("No recap for this week yet.").waitFor();
  });
  await step("this week's health matches the Health page today", async () => {
    const now = await api("/api/fitness");
    await part("Body").getByText(String(now.stats.level), { exact: true }).first().waitFor();
    await part("Focus").getByText(String(now.focus.level), { exact: true }).first().waitFor();
    for (const m of now.stats.muscles.filter((x) => x.level != null)) {
      const row = part("Body").getByRole("listitem").filter({ hasText: new RegExp(`^${m.muscle}`, "i") });
      await row.getByText(String(m.level), { exact: true }).waitFor();
    }
  });
}
