import assert from "node:assert/strict";
import test from "node:test";
import { check } from "../dist/check.js";
import { readCases } from "../scripts/score.mjs";

const cases = readCases();

test("every rendered excerpt and revision comes from the identified supplied source", () => {
  for (const { input } of cases) {
    for (const finding of check(input).findings) {
      for (const cite of finding.citations) {
        const row = input.card.approvals.find((a) => a.id === cite.approvalId);
        const source = input.card.sources.find((s) => s.id === cite.sourceId);
        assert.ok(row);
        assert.equal(cite.approvalRevision, row.revision ?? null);
        assert.equal(cite.expectedSourceRevision, row.sourceRevision ?? null);
        assert.equal(cite.sourceRevision, source?.revision ?? null);
        assert.equal(cite.excerpt, source?.excerpt ?? null);
        assert.equal(cite.locator, source?.locator ?? null);
        if (cite.quoteSpan)
          assert.equal(source.excerpt.slice(cite.quoteSpan.start, cite.quoteSpan.end), row.quote);
      }
    }
  }
});

test("numbered physical lines and evidence positions retain the original offsets", () => {
  const first = check(cases[0].input).findings[0];
  assert.deepEqual(first.draftLines, [
    { number: 1, start: 0, end: 28, text: "We guarantee Friday and SSO." },
  ]);
  assert.deepEqual(first.citations[0].quoteSpan, { start: 24, end: 55 });
  const note = structuredClone(cases[1].input);
  note.draft = "Hi,\r\n🧵\u2028The pilot ships on Friday.";
  Object.assign(note.candidates[0], { start: 8, end: 34 });
  assert.deepEqual(check(note).findings[0].draftLines, [
    { number: 3, start: 8, end: 34, text: "The pilot ships on Friday." },
  ]);
});

test("an unanchored relative date cannot produce new date wording", () => {
  const input = structuredClone(cases[4].input);
  delete input.card.approvals[0].calendarDate;
  const finding = check(input).findings[0];
  assert.equal(finding.status, "changed/new");
  assert.equal(finding.advice.kind, "clarification");
});

test("a second source with the same ID cannot lend evidence to a claim", () => {
  const input = structuredClone(cases[1].input);
  input.card.sources.push({ ...input.card.sources[0], locator: "Other notebook" });
  const f = check(input).findings[0];
  assert.equal(f.status, "needs-review");
  assert.equal(f.citations[0].excerpt, null);
  assert.equal(f.advice.kind, "clarification");
});
