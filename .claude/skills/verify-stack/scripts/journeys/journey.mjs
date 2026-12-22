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
  await step("a recap saved before projects still shows what shipped", async () => {
    await weeks.nth(2).click();
    await shipped.getByRole("article").getByText("Algorithms final").waitFor();
    assert.equal(await shipped.getByRole("article").count(), 1);
    await shot("old-recap");
  });
  await step("this week says the recap is coming", async () => {
    await weeks.first().click();
    await page.getByText("No recap for this week yet.").waitFor();
  });
}
