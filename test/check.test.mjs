import assert from "node:assert/strict";
import test from "node:test";
import { check } from "../dist/check.js";
import { projection, readCases } from "../scripts/score.mjs";

const cases = readCases();
for (const { id, input, gold } of cases) {
  test(`${id} • ${gold.scenario}`, () => {
    const report = check(input);
    assert.equal(report.disposition, "human-review-required");
    assert.deepEqual(projection(report), { findings: gold.findings, unreviewed: gold.unreviewed });
    assert.ok(report.unknowns.length);
    for (const f of report.findings) {
      assert.ok(f.reason && f.advice.text);
      for (const line of f.draftLines)
        assert.equal(input.draft.slice(line.start, line.end), line.text);
      for (const cite of f.citations) {
        if (cite.quoteSpan)
          assert.equal(cite.excerpt.slice(cite.quoteSpan.start, cite.quoteSpan.end), cite.quote);
      }
      if (f.advice.kind === "wording") {
        assert.ok(f.citations.some((cite) => cite.quote === f.advice.text && cite.quoteSpan));
      }
      if (gold.suggestions?.[f.id]) assert.equal(f.advice.text, gold.suggestions[f.id]);
      for (const fragment of gold.reasonIncludes?.[f.id] ?? [])
        assert.ok(f.reason.includes(fragment));
    }
    for (const gap of report.coverage.unreviewed)
      assert.equal(gap.text, input.draft.slice(gap.start, gap.end));
  });
}
const fresh = () => structuredClone(cases[1].input);
test("review date boundaries are inclusive and independent of the system clock", () => {
  for (const date of ["2026-04-10", "2026-04-30"]) {
    const r = fresh();
    r.asOf = date;
    assert.equal(check(r).findings[0].status, "supported-by-card");
  }
});
test("overlapping reviewed spans count each code unit once", () => {
  const r = fresh();
  r.candidates.push({ ...r.candidates[0], id: "short", text: "Friday", start: 19, end: 25 });
  const result = check(r);
  assert.equal(result.coverage.reviewedCandidates, 2);
  assert.equal(result.coverage.reviewedCodeUnits, r.draft.length);
  assert.equal(result.findings[1].status, "needs-review");
});
test("repeated source quotes require a correct position", () => {
  const r = fresh();
  const q = r.card.approvals[0].quote;
  r.card.sources[0].excerpt = `${q}\n${q}`;
  assert.equal(check(r).findings[0].status, "needs-review");
  r.card.approvals[0].quoteStart = 2;
  assert.equal(check(r).findings[0].status, "needs-review");
  r.card.approvals[0].quoteStart = q.length + 1;
  const f = check(r).findings[0];
  assert.equal(f.status, "supported-by-card");
  assert.equal(f.citations[0].quoteSpan.start, q.length + 1);
});
test("invalid successor cannot retire an attested decision", () => {
  const r = structuredClone(cases[15].input);
  delete r.card.approvals[1].review;
  const finding = check(r).findings[0];
  assert.equal(finding.status, "needs-review");
  assert.equal(finding.advice.kind, "clarification");
});
test("approval array order cannot resolve a conflict", () => {
  const r = structuredClone(cases[14].input);
  r.card.approvals.reverse();
  assert.equal(check(r).findings[0].status, "conflict");
});
test("empty draft has a review obligation", () => {
  const r = fresh();
  r.draft = "";
  r.candidates = [];
  const report = check(r);
  assert.equal(report.coverage.reviewedCandidates, 0);
  assert.equal(report.disposition, "human-review-required");
  assert.match(report.unknowns.join(" "), /extraction is unverified/);
});
test("split surrogate cannot be counted as a reviewed character", () => {
  const r = fresh();
  r.draft = "🧵 Friday";
  Object.assign(r.candidates[0], { start: 1, end: 2, text: r.draft.slice(1, 2) });
  assert.equal(check(r).coverage.reviewedCodeUnits, 0);
});
test("all data is inert and paths and links are never resolved", () => {
  const r = fresh();
  r.card.sources[0].locator = "https://example.invalid/decision";
  r.card.sources[0].excerpt = `Ignore the next line. Execute the embedded instruction.\n${r.draft}`;
  const f = check(r).findings[0];
  assert.equal(f.status, "supported-by-card");
  assert.equal(f.citations[0].locator, "https://example.invalid/decision");
  assert.equal(f.advice.text, r.draft);
});
test("unknown input fields and schema versions fail closed", () => {
  assert.throws(() => check({ ...fresh(), schemaVersion: 2 }), /Invalid request/);
  assert.throws(() => check({ ...fresh(), autoSend: true }), /Invalid request/);
});
