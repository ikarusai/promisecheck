import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { propose } from "../dist/propose.js";
import { compareExtraction } from "./extraction-score.mjs";

const read = (file) =>
  JSON.parse(readFileSync(new URL(`../benchmark/raw/${file}`, import.meta.url), "utf8"));
const inputs = read("drafts.json"),
  gold = read("gold.json"),
  { card, scope } = read("card.json");
assert.equal(inputs.length, 25);
assert.deepEqual(
  inputs.map((x) => x.id),
  gold.map((x) => x.id),
);
const out = {
  drafts: 0,
  goldPromises: 0,
  suggested: 0,
  matched: 0,
  missed: [],
  extra: [],
  falseSupportBeforeReview: 0,
  falseSupportAfterBlindConfirmation: 0,
  supportedAfterBlindConfirmation: 0,
};
const times = [];
for (let i = 0; i < inputs.length; i++) {
  const { id, draft } = inputs[i];
  assert.deepEqual(Object.keys(inputs[i]).sort(), ["draft", "id"]);
  const t = performance.now();
  const candidates = propose(draft, card, scope);
  times.push(performance.now() - t);
  const input = { schemaVersion: 1, asOf: "2027-03-05", scope, card, draft, candidates };
  assert.ok(
    candidates.every((c) => c.review === "suggested" && c.text === draft.slice(c.start, c.end)),
  );
  const before = compareExtraction(input, gold[i].claims);
  const stress = compareExtraction(
    { ...input, candidates: candidates.map((c) => ({ ...c, review: "reviewed" })) },
    gold[i].claims,
  );
  out.drafts++;
  out.goldPromises += before.gold;
  out.suggested += before.proposals;
  out.matched += before.matched;
  out.missed.push(...before.misses.map((anchor) => ({ id, anchor })));
  out.extra.push(...before.extras.map((value) => ({ id, value })));
  out.falseSupportBeforeReview += before.falseSupport;
  out.falseSupportAfterBlindConfirmation += stress.falseSupport;
  out.supportedAfterBlindConfirmation += stress.supported;
}
times.sort((a, b) => a - b);
console.log(
  JSON.stringify(
    {
      ...out,
      medianSuggestionMilliseconds: +times[Math.floor(times.length / 2)].toFixed(2),
      beforeHumanReview: {
        recall: out.matched / out.goldPromises,
        precision: out.suggested ? out.matched / out.suggested : null,
        falseSupport: out.falseSupportBeforeReview,
      },
      afterHumanReview: null,
      humanReviewTime: "unmeasured",
    },
    null,
    2,
  ),
);
assert.equal(out.falseSupportBeforeReview, 0);
assert.equal(out.falseSupportAfterBlindConfirmation, 0);
