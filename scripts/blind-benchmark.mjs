import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { check } from "../dist/check.js";
import { propose, sentences } from "../dist/propose.js";
import { remaining } from "../dist/review-session.js";
import { literal } from "../dist/spans.js";
import { compareExtraction, totals } from "./extraction-score.mjs";

const read = (path) =>
  JSON.parse(readFileSync(new URL(`../benchmark/blind/${path}`, import.meta.url), "utf8"));
const drafts = read("drafts.json");
const metadata = new Map(
  [...new Set(drafts.map((d) => d.domain))].map((domain) => [domain, read(`cards/${domain}.json`)]),
);
const baselineSha = "e053d1a1f676b972c9a690f9b90b0ce04471c23a9a04511f0a08e9a04a8c1f30";
const blindInput = ({ draft, domain }) => ({ ...metadata.get(domain), draft });

function captureBaseline(helper) {
  assert.equal(
    createHash("sha256").update(readFileSync(helper)).digest("hex"),
    baselineSha,
    "Expected the original packaged helper",
  );
  return {
    helperSha256: baselineSha,
    rows: drafts.map((row) => {
      const run = spawnSync(process.execPath, [helper, "--suggest"], {
        input: JSON.stringify(blindInput(row)),
        encoding: "utf8",
      });
      assert.equal(run.status, 0);
      return { id: row.id, candidates: JSON.parse(run.stdout).candidates };
    }),
  };
}
function summarized(rows) {
  return {
    all: totals(rows),
    byDomain: Object.fromEntries(
      [...metadata.keys()].map((domain) => [
        domain,
        totals(rows.filter((r) => r.domain === domain)),
      ]),
    ),
    errors: rows
      .filter((r) => r.misses.length || r.extras.length)
      .map(({ id, misses, extras }) => ({ id, misses, extras })),
  };
}
export function completedReview(file, row) {
  const input = blindInput(row);
  assert.equal(file.format, "promisecheck-review-v1", "Use the screen's downloaded review");
  const request = file.request;
  for (const key of Object.keys(input))
    assert.ok(isDeepStrictEqual(request[key], input[key]), `Wrong study ${key}`);
  const report = check(request);
  assert.ok(
    report.findings.every((f) => f.reviewedSpan),
    "Resolve every pending suggestion before export",
  );
  assert.ok(Array.isArray(file.reviewedNoPromise), "Missing no-promise record");
  const sections = sentences(input.draft).map((s) => ({ ...s, items: [], noPromise: [] }));
  const sectionFor = (r) => sections.find((s) => r.start >= s.start && r.end <= s.end);
  for (const candidate of request.candidates) {
    const section = sectionFor(candidate);
    assert.ok(section, "A claim crossed sentence boundaries");
    section.items.push({ candidate, decision: "confirmed" });
  }
  for (const r of file.reviewedNoPromise) {
    const section = sectionFor(r);
    assert.ok(
      section && literal(input.draft, r) && Number.isInteger(r.start) && Number.isInteger(r.end),
      "Invalid no-promise selection",
    );
    assert.ok(
      section.items.every((i) => i.candidate.end <= r.start || i.candidate.start >= r.end),
      "Overlapping claim and no-promise mark",
    );
    section.noPromise.push(r);
  }
  assert.ok(
    sections.every((s) => remaining(s).length === 0),
    "Finish the sentence queue before exporting a study review",
  );
  return request;
}
export function evaluateBlind(reviewFiles = []) {
  const gold = read("gold.json"),
    baseline = read("baseline.json");
  assert.equal(baseline.helperSha256, baselineSha);
  assert.deepEqual(
    gold.map((r) => r.id),
    drafts.map((r) => r.id),
  );
  assert.deepEqual(
    baseline.rows.map((r) => r.id),
    drafts.map((r) => r.id),
  );
  const human = new Map(reviewFiles.map((f) => [f.request?.draft, f]));
  assert.ok(
    !reviewFiles.length || (reviewFiles.length === drafts.length && human.size === drafts.length),
    "Supply one completed review for every blind draft",
  );
  const old = [],
    before = [],
    stress = [],
    after = [];
  for (const [i, row] of drafts.entries()) {
    assert.deepEqual(Object.keys(row).sort(), ["domain", "draft", "id"]);
    const input = blindInput(row);
    const candidates = propose(row.draft, input.card, input.scope);
    const previous = baseline.rows[i].candidates;
    assert.ok([...candidates, ...previous].every((c) => c.review === "suggested"));
    const score = (request) => ({
      id: row.id,
      domain: row.domain,
      ...compareExtraction(request, gold[i].claims),
    });
    old.push(score({ ...input, candidates: previous }));
    before.push(score({ ...input, candidates }));
    stress.push(
      score({ ...input, candidates: candidates.map((c) => ({ ...c, review: "reviewed" })) }),
    );
    if (human.size) {
      assert.ok(human.has(row.draft), "Missing or mismatched blind draft");
      after.push(score(completedReview(human.get(row.draft), row)));
    }
  }
  return {
    priorProposer: summarized(old),
    beforeHumanReview: summarized(before),
    simulatedConfirmation: totals(stress),
    afterHumanReview: after.length ? summarized(after) : null,
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [mode, ...paths] = process.argv.slice(2);
    if (mode === "--capture-baseline" && paths.length === 1)
      console.log(JSON.stringify(captureBaseline(paths[0]), null, 2));
    else if (mode === undefined || (mode === "--reviews" && paths.length)) {
      const result = evaluateBlind(paths.map((p) => JSON.parse(readFileSync(p, "utf8"))));
      console.log(JSON.stringify(result, null, 2));
      assert.equal(result.beforeHumanReview.all.falseSupport, 0);
      assert.equal(result.simulatedConfirmation.falseSupport, 0);
    } else
      throw new Error(
        "Use --reviews with completed screen exports, or --capture-baseline with the pinned helper.",
      );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
