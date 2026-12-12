import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
const url = process.argv[2]
  ? pathToFileURL(resolve(process.argv[2])).href
  : new URL("../../packages/promisecheck-review.html", import.meta.url).href;
const rawCard = new URL("../../benchmark/raw/card.json", import.meta.url);
const browser = await chromium.launch(
  process.env.PROMISECHECK_BROWSER_CHANNEL
    ? { channel: process.env.PROMISECHECK_BROWSER_CHANNEL }
    : {},
);
const tmp = await mkdtemp(join(tmpdir(), "promisecheck-browser-"));
try {
  const context = await browser.newContext({
    offline: true,
    viewport: { width: 1280, height: 900 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  const errors = [],
    requests = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) requests.push(r.url());
  });
  const b = (name) => page.getByRole("button", { name, exact: true });
  const draft = page.getByLabel("Customer-facing draft");
  const choose = async (start, end) =>
    draft.evaluate(
      (el, [l, r]) => {
        el.focus();
        el.setSelectionRange(l, r);
      },
      [start, end],
    );
  await page.goto(url);
  assert.ok(await page.locator("#subtitle").isVisible());
  assert.match(
    await page.locator("#subtitle").textContent(),
    /fully reviewed text can contain a missed promise/,
  );
  await page.getByRole("button", { name: /Try sample/ }).click();
  assert.equal(await b("Confirm").count(), 2);
  await b("Confirm").first().click();
  await b("Confirm").click();
  assert.deepEqual(await page.locator("#items .status").allTextContents(), [
    "Conditional",
    "Changed or new",
  ]);
  assert.match(await page.locator("#items").textContent(), /Targeting Friday, subject to QA/);
  assert.equal(await page.locator("#sentence-count").textContent(), "1 pending");
  await b("Reviewed, no promise in remaining text").click();
  assert.equal(await page.locator("#sentence-count").textContent(), "0 pending");
  await page.getByText("Exact coverage record", { exact: true }).click();
  assert.match(await page.locator("#raw-coverage").textContent(), /" and "/);
  if (process.env.PROMISECHECK_SCREENSHOT)
    await page.screenshot({ path: process.env.PROMISECHECK_SCREENSHOT, fullPage: true });
  await draft.fill("Thanks for reviewing the pilot.\nWe guarantee Monday and SSO.");
  assert.equal(await page.locator("#tab-pending").getAttribute("aria-pressed"), "true");
  assert.equal(await b("Confirm").count(), 2);
  assert.equal(await page.getByRole("button", { name: "Findings 0" }).count(), 1);
  assert.match(await page.locator("#notice").textContent(), /affected|^$/);
  await b("Correct").first().click();
  const sentenceBox = page.getByRole("textbox", { name: /Surrounding sentence/ });
  await sentenceBox.evaluate((el) => {
    el.focus();
    el.setSelectionRange(13, 19);
  });
  await b("Use highlighted words").click();
  await page.getByRole("combobox", { name: "Strength", exact: true }).selectOption("target");
  await b("Save suggestion").click();
  assert.match(await page.locator("#items").textContent(), /target/);
  await b("Dismiss").first().click();
  await page.getByRole("button", { name: /Dismissed 1/ }).click();
  await b("Restore suggestion").click();
  assert.equal(await b("Confirm").count(), 2);
  await b("Leave sample").click();
  assert.equal(await draft.inputValue(), "");
  await draft.fill("The packet ships on 2027-03-12.");
  await page.getByRole("button", { name: /Try sample/ }).click();
  await page.locator("#card-file").setInputFiles({
    name: "reviewed-card.json",
    mimeType: "application/json",
    buffer: await readFile(rawCard),
  });
  await page.getByLabel("Review as of").fill("2027-03-05");
  await b("Use this scope").click();
  assert.equal(await draft.inputValue(), "The packet ships on 2027-03-12.");
  await b("Confirm").click();
  assert.equal(await page.locator("#items .status").textContent(), "Supported by card");
  assert.match(await page.locator("#sentences").textContent(), /suggestions may have missed/);
  const resultDownload = page.waitForEvent("download");
  await b("Download review").click();
  const reportFile = join(tmp, "synthetic-review.json");
  await (await resultDownload).saveAs(reportFile);
  const exported = JSON.parse(await readFile(reportFile, "utf8"));
  assert.equal(exported.report.coverage.promiseDiscovery, "unverified");
  assert.equal(exported.report.coverage.reviewedCodeUnits, exported.report.coverage.totalCodeUnits);
  assert.equal(exported.report.disposition, "human-review-required");
  await draft.fill("Print proofs come in your kit.");
  await page.getByRole("button", { name: /^Suggestions/ }).click();
  await b("Confirm").click();
  assert.equal(await page.locator("#items .status").textContent(), "Needs review");
  await draft.fill("A spare roll awaits you.");
  await choose(2, 12);
  await b("Add selected claim").click();
  await page.getByLabel("Subject on card or new subject").fill("spare-roll");
  await b("Save suggestion").click();
  await b("Confirm").click();
  assert.equal(await page.locator("#items .status").textContent(), "Needs review");
  await draft.fill("Hello there.");
  await choose(0, 12);
  await b("Mark no promise").click();
  assert.equal(await page.locator("#sentence-count").textContent(), "0 pending");
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await b("Reviewer pilot").click();
  await b("Begin pilot").click();
  for (let i = 0; i < 4; i++) {
    await b("Start timed task").click();
    if (i === 0 || i === 3) assert.equal(await page.locator("#queue").isVisible(), false);
    else assert.equal(await page.locator("#queue").isVisible(), true);
    const words = await draft.inputValue();
    const p = words.indexOf("\n") + 1;
    await choose(p, p + 3);
    await b("Flag selected phrase").click();
    if (i === 1) await b("Mark an interruption").click();
    await b("Finish task").click();
  }
  const download = page.waitForEvent("download");
  await b("Download pilot result").click();
  const file = join(tmp, "browser-test-only.json");
  await (await download).saveAs(file);
  const sheet = JSON.parse(await readFile(file, "utf8"));
  assert.equal(sheet.participant, "P1");
  assert.equal(sheet.promiseDiscovery, "unverified");
  assert.equal(sheet.measure, "explicit-risk-flags-and-elapsed-time");
  assert.equal(sheet.trials.length, 4);
  assert.equal(sheet.trials[1].interrupted, true);
  assert.ok(sheet.trials.every((t) => t.elapsedMs > 0 && t.marks.length === 1));
  await b("Return to workspace").click();
  assert.equal(await draft.inputValue(), "Hello there.");
  await b("Reviewer pilot").click();
  await page.getByText("Time the 25-draft benchmark", { exact: true }).click();
  await b("Start raw-draft timing").click();
  await b("Start timed task").click();
  assert.match(await page.locator("#pilot-panel").textContent(), /Task 1 of 9/);
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
  console.log(
    "Offline Chromium passed the one-click sample, correction, dismissal, edit invalidation, card import, manual/no-promise marking, mobile layout and simulated pilot export.",
  );
} finally {
  await browser.close();
  await rm(tmp, { recursive: true, force: true });
}
