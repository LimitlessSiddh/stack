/* global document, innerWidth */
import assert from "node:assert/strict";
import { overlaps } from "./threads.mjs";

export const phone = true;

export default async function threadsPhone({ page, step, shot, url }) {
  const lane = page.getByRole("group", { name: "Threads", exact: true });

  await step("a past day opens on its threads and fits the screen", async () => {
    await page.goto(`${url}/#today`);
    await page.getByRole("button", { name: "Previous day" }).tap();
    await lane.getByRole("button", { name: "Fix the props table on phones" }).waitFor();
    const [wide, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(wide <= screen, `page is ${wide}px wide on a ${screen}px screen`);
    assert.deepEqual(await overlaps(page), []);
    await shot("day");
  });
  await step("a tap opens the thread in a sheet", async () => {
    await lane.getByRole("button", { name: "Fix the props table on phones" }).tap();
    const sheet = page.getByRole("dialog", { name: "Finished thread" });
    await sheet.getByRole("link", { name: "Open in Claude" }).waitFor();
    await shot("sheet");
    await sheet.getByRole("button", { name: "Close" }).tap();
    await sheet.waitFor({ state: "detached" });
  });
}
