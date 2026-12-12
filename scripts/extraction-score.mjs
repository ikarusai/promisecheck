import assert from "node:assert/strict";
import { check } from "../dist/check.js";
import { literal } from "../dist/spans.js";

// Each gold promise may be credited once. A sentence-sized span alone earns no credit.
export function compareExtraction(input, gold) {
  const report = check(input);
  const claims = gold.map((claim) => {
    const start = input.draft.indexOf(claim.anchor);
    assert.ok(
      start >= 0 && start === input.draft.lastIndexOf(claim.anchor),
      "Ambiguous gold anchor",
    );
    return { ...claim, start, end: start + claim.anchor.length };
  });
  const hits = new Set(),
    extras = [];
  let falseSupport = 0,
    supported = 0;
  for (const [index, c] of input.candidates.entries()) {
    const pos = c.value ? c.text.indexOf(c.value) : -1;
    const valueStart = c.start + pos;
    const options =
      pos < 0 || !literal(input.draft, c)
        ? []
        : claims.filter(
            (g) =>
              g.type === c.type && valueStart <= g.start && valueStart + c.value.length >= g.end,
          );
    const matched = options.length === 1 && !hits.has(options[0]) ? options[0] : undefined;
    if (matched) hits.add(matched);
    else extras.push(c.value ?? c.text);
    if (report.findings[index].status === "supported-by-card") {
      supported++;
      if (!matched?.support) falseSupport++;
    }
  }
  return {
    gold: claims.length,
    proposals: input.candidates.length,
    matched: hits.size,
    supported,
    falseSupport,
    misses: claims.filter((g) => !hits.has(g)).map((g) => g.anchor),
    extras,
  };
}
export function totals(rows) {
  const sum = (key) => rows.reduce((n, r) => n + r[key], 0);
  const matched = sum("matched"),
    gold = sum("gold"),
    proposals = sum("proposals");
  return {
    drafts: rows.length,
    gold,
    proposals,
    matched,
    missed: gold - matched,
    extra: proposals - matched,
    recall: gold ? matched / gold : null,
    precision: proposals ? matched / proposals : null,
    supported: sum("supported"),
    falseSupport: sum("falseSupport"),
  };
}
