import assert from "node:assert/strict";

export default async function health({ page, step, shot, api, url }) {
  const box = page.getByRole("textbox", { name: "Today's weight" });
  const save = async (lb) => {
    await box.fill(String(lb));
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.getByText(`Weighed in today · ${lb} lb`).waitFor();
    assert.match(JSON.stringify(await api("/api/fitness")), new RegExp(`"weight":${lb}[,}]`));
  };

  await page.goto(`${url}/#health`);
  const was = Number((await page.getByText(/Weighed in today · /).innerText()).match(/([\d.]+) lb/)[1]);
  await step("today's weight saves and shows", async () => {
    await save(was + 1);
    await shot("weight");
  });
  await step("putting it back saves too", () => save(was));
  await step("the progress chart changes lift", async () => {
    const tab = page.getByRole("tab", { name: "Bench press" });
    await tab.click();
    await page.getByRole("img", { name: "Progress chart" }).waitFor();
    assert.equal(await tab.getAttribute("aria-selected"), "true");
    await shot("bench");
  });
}
