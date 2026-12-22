/* global document, innerWidth */
import assert from "node:assert/strict";

export const phone = true;

export default async function journeyPhone({ page, step, shot, api, url }) {
  const { weeks } = await api("/api/journey");
  const health = page.getByRole("region", { name: "Health" });
  const food = health.getByRole("article", { name: "Nutrition" });
  const open = async (no) => {
    await page.getByRole("button", { name: new RegExp(`^Week ${no}\\b`) }).tap();
    await health.scrollIntoViewIfNeeded();
  };
  const back = () => page.getByRole("button", { name: "Journey" }).first().tap();
  const last = weeks.length - 1;

  await page.goto(url);
  await page.getByRole("navigation", { name: "Pages" }).getByRole("button", { name: "Journey" }).tap();
  for (const [name, no, text] of [
    ["full", last, /of 7 days on target/],
    ["partial", last - 1, "0 of 3 days on target"],
    ["none", last - 2, "No meals logged this week"],
  ])
    await step(`a week with ${name} meals shows health and fits the screen`, async () => {
      await open(no);
      await food.getByText(text).waitFor();
      for (const part of ["Body", "Focus"]) await health.getByRole("article", { name: part }).waitFor();
      const [wide, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      assert.ok(wide <= screen, `page is ${wide}px wide on a ${screen}px screen`);
      await shot(`health-${name}`);
      await back();
      await health.waitFor({ state: "hidden" });
    });
}
