/* global document, innerWidth */
import assert from "node:assert/strict";

export const phone = true;

export default async function phoneApp({ page, step, shot, api, url }) {
  const { today } = await api("/api/overview");
  const before = (await api(`/api/days/${today}`)).log;
  const work = async () =>
    (await api(`/api/days/${today}`)).log.entries.filter((e) => e.pillar === "work").map((e) => e.label);

  await step("the phone layout loads and fits the screen", async () => {
    await page.goto(url);
    await page.getByRole("button", { name: "Log to today" }).waitFor();
    const [wide, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(wide <= screen, `page is ${wide}px wide on a ${screen}px screen`);
    await shot("overview");
  });
  await step("every tab opens", async () => {
    for (const name of ["Today", "Health", "Ideas", "Journey", "Overview"]) {
      const tab = page.getByRole("navigation", { name: "Pages" }).getByRole("button", { name });
      await tab.tap();
      await page.locator('nav [aria-current="page"]', { hasText: name }).waitFor();
    }
  });
  await step("the add sheet logs work to today", async () => {
    await page.getByRole("button", { name: "Log to today" }).tap();
    const sheet = page.getByRole("dialog", { name: "Add financial" });
    await sheet.getByRole("textbox", { name: "Name" }).fill("Verify work");
    await sheet.getByRole("button", { name: "30 min", exact: true }).tap();
    await shot("sheet");
    await sheet.getByRole("button", { name: /^Add 30/ }).tap();
    await page.getByRole("button", { name: "Financial: 3 h of 4 h" }).waitFor();
    assert.ok((await work()).includes("Verify work"));
  });
  await step("turned on its side, the phone layout stays and fits", async () => {
    const upright = page.viewportSize();
    await page.setViewportSize({ width: 926, height: 428 });
    for (const name of ["Today", "Health", "Ideas", "Journey", "Overview"]) {
      await page.getByRole("navigation", { name: "Pages" }).getByRole("button", { name }).tap();
      await page.locator('nav.m-tabbar [aria-current="page"]', { hasText: name }).waitFor();
      const [wide, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      assert.ok(wide <= screen, `${name} is ${wide}px wide on a ${screen}px screen`);
    }
    await shot("landscape");
    const manifest = await (await fetch(`${url}/manifest.webmanifest`)).json();
    assert.notEqual(manifest.orientation, "portrait", "the Home Screen app is locked upright");
    await page.setViewportSize(upright);
  });
  // cleanup, so the next journey starts from the demo day
  const { entries, diary } = before;
  const put = await fetch(`${url}/api/days/${today}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ entries, diary }),
  });
  assert.ok(put.ok, `couldn't restore the day: ${put.status}`);
}
