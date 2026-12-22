/* global document, innerWidth */
import assert from "node:assert/strict";
import { openDay } from "./credits.mjs";

export const phone = true;

export default async function creditsPhone({ page, step, shot, api, url }) {
  const day = await openDay({ api, url });

  await step("cashing in takes only the workout off", async () => {
    await page.goto(url);
    await page.getByRole("button", { name: "Cash in" }).tap();
    await page.getByRole("button", { name: "Recovery" }).tap();
    await page.getByRole("button", { name: "Exercise: Off today" }).waitFor();
    await page.getByText("1 to go.").waitFor();
    assert.equal((await api(`/api/days/${day.today}`)).result, "live");
    const [wide, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(wide <= screen, `page is ${wide}px wide on a ${screen}px screen`);
    await shot("off");
  });
  await step("the day screen says the workout is off", async () => {
    await page.getByRole("button", { name: "Exercise: Off today" }).tap();
    await page.getByRole("region", { name: "Exercise" }).getByText("Off today").waitFor();
    await shot("day");
  });
  await day.restore();
}
