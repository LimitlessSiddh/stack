import assert from "node:assert/strict";

export default async function schedule({ page, step, shot, api, url }) {
  const { today } = await api("/api/overview");
  const tomorrow = new Date(Date.parse(today) + 86_400_000).toISOString().slice(0, 10);
  const region = page.getByRole("region", { name: "Schedule" });
  const block = (title) => region.getByRole("button", { name: new RegExp(`^${title}, .*Enter to edit`) });
  const saved = async () => JSON.stringify(await api(`/api/plan/${tomorrow}`));

  await step("a new block lands on tomorrow's schedule", async () => {
    await page.goto(`${url}/#today`);
    await page.getByRole("tab", { name: "Tomorrow" }).click();
    await region.getByRole("button", { name: /^New block/ }).click();
    await region.getByRole("textbox", { name: "Title" }).fill("Verify block");
    await region.getByRole("button", { name: "Add block" }).click();
    await block("Verify block").waitFor();
    await shot("added");
    assert.match(await saved(), /Verify block/);
  });
  await step("arrow keys move it and the new time is saved", async () => {
    const savedWas = await saved();
    const was = await block("Verify block").getAttribute("aria-label");
    await block("Verify block").focus();
    await page.keyboard.press("ArrowDown");
    await region.getByRole("button", { name: was, exact: true }).waitFor({ state: "detached" });
    await block("Verify block").waitFor();
    for (let i = 0; i < 25 && (await saved()) === savedWas; i++) await page.waitForTimeout(200);
    assert.notEqual(await saved(), savedWas);
  });
  await step("it is still there after a reload", async () => {
    await page.reload();
    await page.getByRole("tab", { name: "Tomorrow" }).click();
    await block("Verify block").waitFor();
  });
  await step("Delete removes it", async () => {
    await block("Verify block").focus();
    await page.keyboard.press("Delete");
    await block("Verify block").waitFor({ state: "detached" });
    for (let i = 0; i < 25 && /Verify block/.test(await saved()); i++) await page.waitForTimeout(200);
    assert.doesNotMatch(await saved(), /Verify block/);
  });
}
