/* global document */
import assert from "node:assert/strict";

/** Labels that sit on top of each other, by their boxes on screen. */
export const overlaps = (page) =>
  page.evaluate(() => {
    const boxes = [...document.querySelectorAll('[aria-label="Threads"] button')].map((b) => ({
      name: b.textContent,
      ...b.getBoundingClientRect().toJSON(),
    }));
    return boxes.flatMap((a, i) =>
      boxes
        .slice(i + 1)
        .filter(
          (b) => a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5 && a.left < b.right && b.left < a.right,
        )
        .map((b) => `${a.name} / ${b.name}`),
    );
  });

export default async function threads({ page, step, shot, api, url }) {
  const { today, record } = await api("/api/overview");
  const day = (back) => new Date(Date.parse(today) - back * 86_400_000).toISOString().slice(0, 10);
  const lane = page.getByRole("group", { name: "Threads", exact: true });
  const thread = (title) => lane.getByRole("button", { name: title });
  const previous = page.getByRole("button", { name: "Previous day" });

  await step("yesterday shows every thread, none overlapping", async () => {
    await page.goto(`${url}/#today`);
    await previous.click();
    await thread("Fix the props table on phones").waitFor();
    const { threads: saved } = await api(`/api/threads/${day(1)}`);
    assert.equal(await lane.getByRole("button").count(), saved.length);
    assert.deepEqual(await overlaps(page), []);
    await shot("day");
  });
  await step("one that ran past midnight stays on the day it belongs to", async () => {
    assert.match(await thread("Speed up the morning scan").textContent(), /11:40 PM/);
  });
  await step("an unknown time says so", async () => {
    assert.match(await thread("Draft the tutoring message").textContent(), /Time unknown/);
  });
  await step("one that's still open says so and offers to continue", async () => {
    const open = lane.getByRole("region", { name: "Pick back up" });
    assert.match(await open.getByRole("button").textContent(), /Rework the pitch deck.*1:05 PM/);
    await thread("Rework the pitch deck").click();
    await page.getByRole("link", { name: "Continue in Claude" }).waitFor();
  });
  await step("a thread opens with its times and a link back", async () => {
    await thread("Fix the props table on phones").click();
    const link = page.getByRole("link", { name: "Open in Claude" });
    await link.waitFor();
    assert.match(await link.getAttribute("href"), /^https:\/\/claude\.ai\/code\/project\//);
    await shot("open");
  });
  await step("a finished day can't be edited", async () => {
    await page.getByRole("button", { name: "Close" }).click();
    await page.keyboard.press("n");
    assert.equal(await page.getByRole("textbox", { name: "Title" }).count(), 0);
    assert.equal(await page.getByRole("button", { name: /^New block/ }).count(), 0);
  });
  await step("an empty day and an unread day say different things", async () => {
    await previous.click();
    await page.getByText(/No threads$/).waitFor();
    await previous.click();
    await page.getByText("Threads weren't read for this day").waitFor();
  });
  await step("threads leave the record alone", async () => {
    assert.deepEqual((await api("/api/overview")).record, record);
  });
}
