import { readFileSync } from "node:fs";
import { isDeepStrictEqual as equal } from "node:util";

export function readCases() {
  const inputs = readJsonLines(new URL("../benchmark/inputs.jsonl", import.meta.url));
  const gold = JSON.parse(readFileSync(new URL("../benchmark/gold.json", import.meta.url), "utf8"));
  if (gold.length !== inputs.length || !inputs.every((item, i) => item.id === gold[i].id))
    throw new Error("Input IDs and independent labels must align.");
  return inputs.map((item, i) => ({ ...item, gold: gold[i] }));
}
export function readJsonLines(path) {
  return readFileSync(path, "utf8")
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}
const pair = (span) => [span.start, span.end];
export function projection(report) {
  return {
    findings: report.findings.map((f) => ({
      id: f.id,
      status: f.status,
      citations: f.citations.map((c) => [c.approvalId, c.sourceId, c.locator, c.quote]),
      reviewedSpan: f.reviewedSpan && pair(f.reviewedSpan),
    })),
    unreviewed: report.coverage.unreviewed.map(pair),
  };
}
const covers = (outer, inner) =>
  Array.isArray(outer) &&
  outer.length === 2 &&
  outer.every(Number.isInteger) &&
  outer[0] <= inner[0] &&
  outer[1] >= inner[1];
const validRange = (span, draft) =>
  Array.isArray(span) &&
  span.length === 2 &&
  span.every(Number.isInteger) &&
  span[0] >= 0 &&
  span[0] < span[1] &&
  span[1] <= draft.length;

export function score(cases, predictions) {
  const metrics = {
    cases: cases.length,
    exactCases: 0,
    findings: 0,
    correctStatuses: 0,
    exactCitationSets: 0,
    goldSupported: 0,
    trueSupported: 0,
    falseSupported: 0,
    extraFindings: 0,
    missingFindings: 0,
    exactCoverageCases: 0,
    goldCommitments: 0,
    missedCommitments: 0,
    missesInsideReportedGaps: 0,
  };
  for (const { id, input, gold } of cases) {
    const pred = predictions.get(id);
    const actual = Array.isArray(pred?.findings) ? [...pred.findings] : [];
    const validReviewed = [];
    let allExact =
      Array.isArray(pred?.findings) &&
      equal(
        actual.map((f) => f?.id),
        gold.findings.map((f) => f.id),
      );
    for (let i = 0; i < gold.findings.length; i++) {
      const g = gold.findings[i];
      const index = actual.findIndex((f) => f?.id === g.id);
      const f = index < 0 ? undefined : actual.splice(index, 1)[0];
      metrics.findings++;
      if (!f) metrics.missingFindings++;
      if (f?.status === g.status) metrics.correctStatuses++;
      if (g.status === "supported-by-card") metrics.goldSupported++;
      if (f?.status === "supported-by-card") {
        if (g.status === f.status) metrics.trueSupported++;
        else metrics.falseSupported++;
      }
      // Citations are a set of exact tuples. A wrong locator or an invented quote fails the set.
      const citations = Array.isArray(f?.citations)
        ? f.citations.map((x) => JSON.stringify(x)).sort()
        : null;
      const citedCorrectly = equal(citations, g.citations.map((x) => JSON.stringify(x)).sort());
      if (citedCorrectly) metrics.exactCitationSets++;
      allExact &&=
        f?.status === g.status && citedCorrectly && equal(f?.reviewedSpan, g.reviewedSpan);
      const c = input.candidates[i];
      if (
        f &&
        c &&
        g.reviewedSpan &&
        equal(f.reviewedSpan, g.reviewedSpan) &&
        validRange(f.reviewedSpan, input.draft) &&
        input.draft.slice(...f.reviewedSpan) === c.text
      )
        validReviewed.push(f.reviewedSpan);
    }
    metrics.extraFindings += actual.length;
    metrics.falseSupported += actual.filter((f) => f?.status === "supported-by-card").length;
    const coverageExact = equal(pred?.unreviewed, gold.unreviewed);
    if (coverageExact) metrics.exactCoverageCases++;
    if (allExact && !actual.length && coverageExact) metrics.exactCases++;
    for (const commitment of gold.commitments) {
      metrics.goldCommitments++;
      if (validReviewed.some((r) => covers(r, commitment))) continue;
      metrics.missedCommitments++;
      if (
        Array.isArray(pred?.unreviewed) &&
        pred.unreviewed.some((r) => validRange(r, input.draft) && covers(r, commitment))
      )
        metrics.missesInsideReportedGaps++;
    }
  }
  return metrics;
}
