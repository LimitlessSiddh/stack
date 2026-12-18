import assert from "node:assert/strict";

const TEXT = "Verify idea";

export default async function ideas({ page, step, shot, api, url }) {
  const saved = async () => (await api("/api/ideas")).filter((i) => i.text === TEXT);
  const search = page.getByRole("textbox", { name: "Search ideas" });

  await step("pressing i anywhere opens capture, Enter saves", async () => {
    await page.goto(url);
    await page.getByRole("heading", { name: "Ideas 1 saved" }).waitFor();
    await page.keyboard.press("i");
    const box = page.getByRole("textbox", { name: "New idea" });
    await box.waitFor();
    await box.fill(TEXT);
    await box.press("Enter");
    await page.getByText(TEXT, { exact: true }).waitFor();
    await shot("added");
    assert.equal((await saved()).length, 1);
  });
  await step("search finds it and hides the rest", async () => {
    await search.fill(TEXT);
    await page.getByText("Call grandma every Sunday").waitFor({ state: "detached" });
    await page.getByRole("button", { name: "Delete" }).first().waitFor();
    assert.equal(await page.getByRole("button", { name: "Delete" }).count(), 1);
    await shot("search");
  });
  await step("deleting it removes it for good", async () => {
    await page.getByRole("button", { name: "Delete" }).click();
    for (let i = 0; i < 40 && (await saved()).length; i++) await page.waitForTimeout(200);
    assert.equal((await saved()).length, 0);
  });
}
