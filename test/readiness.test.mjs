import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { ReviewSession, markNoPromise } from "../dist/review-session.js";
import { assignments, pilotVersion } from "../dist/pilot.js";
import { completedReview, evaluateBlind } from "../scripts/blind-benchmark.mjs";
import { compareExtraction } from "../scripts/extraction-score.mjs";
import { pilotReport } from "../scripts/pilot-report.mjs";
import { scorePilot } from "../scripts/pilot-score.mjs";
const bytes = (p) => readFileSync(new URL(`../${p}`, import.meta.url));
const load = (p) => JSON.parse(bytes(p));

test("pilot v1 tasks, recording, allocation, labels and scoring are frozen", () => {
  const manifest = load("pilot/protocol-v1.json");
  assert.equal(manifest.version, pilotVersion);
  assert.equal(
    createHash("sha256").update(bytes("packages/promisecheck-review.html")).digest("hex"),
    manifest.participantScreenSha256,
  );
  for (const [path, digest] of Object.entries(manifest.sha256)) {
    assert.equal(createHash("sha256").update(bytes(path)).digest("hex"), digest, path);
  }
  assert.deepEqual(
    Object.values(assignments).map((rows) => rows[0].arm),
    ["usual", "assisted", "assisted"],
  );
});
test("pilot report retains actual per-task phrases and elapsed time even for interrupted reviews", () => {
  const tasks = load("pilot/tasks.json");
  const fixtures = Object.entries(assignments).map(([participant, rows]) => ({
    version: pilotVersion,
    participant,
    trials: rows.map((r, i) => ({
      ...r,
      elapsedMs: 101 + i,
      interrupted: i === 2,
      marks: [{ start: 0, end: 4 }],
    })),
  }));
  const scored = scorePilot(fixtures),
    report = pilotReport(fixtures);
  assert.equal(report.eligible, 0);
  for (const [i, p] of report.byPerson.entries()) {
    assert.deepEqual(p.usual, scored.byPerson[i].usual);
    assert.deepEqual(p.assisted, scored.byPerson[i].assisted);
    assert.equal(p.trials[2].elapsedMs, 103);
    assert.equal(p.trials[2].interrupted, true);
    const trial = p.trials[2];
    assert.equal(trial.flags[0].text, tasks.find((t) => t.id === trial.task).draft.slice(0, 4));
    assert.equal(p.usual.elapsedMs + p.assisted.elapsedMs, 410);
  }
});
test("blind report separates raw extraction, simulated confirmation and absent human results", () => {
  const r = evaluateBlind();
  assert.equal(r.beforeHumanReview.all.drafts, 24);
  assert.equal(Object.keys(r.beforeHumanReview.byDomain).length, 2);
  assert.equal(r.beforeHumanReview.all.supported, 0);
  assert.ok(r.simulatedConfirmation.supported > 0);
  assert.equal(r.simulatedConfirmation.falseSupport, 0);
  assert.equal(r.afterHumanReview, null);
  assert.throws(() => evaluateBlind([{}]), /every blind draft/);
});
test("study exports bind human decisions to the exact draft, evidence, date and completed queue", () => {
  const meta = load("benchmark/blind/cards/venue.json");
  const row = load("benchmark/blind/drafts.json")[0];
  const s = new ReviewSession();
  s.reset(row.draft, meta.card, meta.scope, meta.asOf);
  assert.throws(() => completedReview(s.exportReview(), row), /pending/);
  for (const i of s.items) s.setDecision(i, "confirmed");
  for (const section of s.sections) markNoPromise(section);
  const data = JSON.parse(JSON.stringify(s.exportReview()));
  data.report.findings = []; // An edited saved report cannot overwrite recomputed evidence.
  const input = completedReview(data, row);
  assert.equal(compareExtraction(input, load("benchmark/blind/gold.json")[0].claims).supported, 1);
  const bad = structuredClone(data);
  bad.request.asOf = "2099-01-01";
  assert.throws(() => completedReview(bad, row), /asOf/);
  data.request.candidates = [];
  assert.throws(() => completedReview(data, row), /sentence queue/);
  data.reviewedNoPromise = [{ start: 0, end: row.draft.length, text: row.draft }];
  assert.equal(completedReview(data, row).candidates.length, 0);
});
test("duplicate and misplaced values cannot inflate detection or hide false support", () => {
  const meta = load("benchmark/blind/cards/venue.json"),
    row = load("benchmark/blind/drafts.json")[0];
  const s = new ReviewSession();
  s.reset(row.draft, meta.card, meta.scope, meta.asOf);
  for (const i of s.items) s.setDecision(i, "confirmed");
  const input = s.request();
  assert.equal(compareExtraction(input, []).falseSupport, 1);
  input.candidates.push({ ...input.candidates[0], id: "another" });
  const r = compareExtraction(input, load("benchmark/blind/gold.json")[0].claims);
  assert.equal(r.matched, 1);
  assert.equal(r.extras.length, 1);
  assert.equal(r.falseSupport, 1);
});

test("complete synthetic exports exercise the human scoring path without recording study outcomes", () => {
  const exports = load("benchmark/blind/drafts.json").map((row) => {
    const meta = load(`benchmark/blind/cards/${row.domain}.json`),
      s = new ReviewSession();
    s.reset(row.draft, meta.card, meta.scope, meta.asOf);
    for (const item of s.items) s.setDecision(item, "confirmed");
    for (const section of s.sections) markNoPromise(section);
    return JSON.parse(JSON.stringify(s.exportReview()));
  });
  const r = evaluateBlind(exports);
  assert.equal(r.afterHumanReview.all.drafts, 24);
  assert.deepEqual(r.afterHumanReview.all, r.simulatedConfirmation);
});
