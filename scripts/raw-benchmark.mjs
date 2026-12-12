import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { propose } from "../dist/propose.js";
import { check } from "../dist/check.js";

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
  out.falseSupportBeforeReview += check(input).findings.filter(
    (f) => f.status === "supported-by-card",
  ).length;
  const stress = check({
    ...input,
    candidates: candidates.map((c) => ({ ...c, review: "reviewed" })),
  });
  const claims = gold[i].claims.map((c) => {
    const start = draft.indexOf(c.anchor);
    assert.ok(start >= 0 && draft.lastIndexOf(c.anchor) === start);
    return { ...c, start, end: start + c.anchor.length, matched: false };
  });
  out.drafts++;
  out.goldPromises += claims.length;
  out.suggested += candidates.length;
  for (const [j, c] of candidates.entries()) {
    assert.equal(c.review, "suggested");
    assert.equal(draft.slice(c.start, c.end), c.text);
    // The located literal value must include the independently annotated anchor.
    // Merely suggesting its sentence cannot earn credit for every promise in it.
    const offset = c.text.indexOf(c.value);
    assert.ok(offset >= 0, "Suggested value is outside its claim");
    const valueStart = c.start + offset;
    const options = claims.filter(
      (g) => g.type === c.type && valueStart <= g.start && valueStart + c.value.length >= g.end,
    );
    const g = options.length === 1 && !options[0].matched ? options[0] : undefined;
    if (g) {
      g.matched = true;
      out.matched++;
    } else out.extra.push({ id, value: c.value });
    if (stress.findings[j].status === "supported-by-card") {
      out.supportedAfterBlindConfirmation++;
      if (!g?.support) out.falseSupportAfterBlindConfirmation++;
    }
  }
  for (const g of claims.filter((c) => !c.matched)) out.missed.push({ id, anchor: g.anchor });
}
times.sort((a, b) => a - b);
console.log(
  JSON.stringify(
    {
      ...out,
      medianSuggestionMilliseconds: +times[Math.floor(times.length / 2)].toFixed(2),
      humanReviewTime: "unmeasured",
    },
    null,
    2,
  ),
);
assert.equal(out.falseSupportBeforeReview, 0);
assert.equal(out.falseSupportAfterBlindConfirmation, 0);
