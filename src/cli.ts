import { stdin, stdout, stderr } from "node:process";
import { check } from "./check.js";
import type { Report } from "./check.js";
import { MAX_BYTES } from "./schema.js";
import { proposalRequest } from "./propose.js";

// JSON quoting keeps line breaks and terminal control bytes inert in the text view.
function quote(value: unknown): string {
  return JSON.stringify(value).replace(
    /[\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}
function render(report: Report): string {
  const rows = [
    "PromiseCheck • human review required",
    `Card ${quote(report.card.id)} / ${quote(report.card.revision)} as of ${quote(report.asOf)}`,
  ];
  for (const f of report.findings) {
    rows.push("", `${quote(f.id)}  ${f.status}`);
    for (const line of f.draftLines) rows.push(`  Draft L${line.number}  ${quote(line.text)}`);
    if (!f.draftLines.length) rows.push("  Draft line unavailable for the claimed offsets.");
    rows.push(`  Claimed [${f.claimedSpan.start},${f.claimedSpan.end}) ${quote(f.candidateText)}`);
    if (f.literalText !== f.candidateText) rows.push(`  Actual slice  ${quote(f.literalText)}`);
    if (!f.citations.length) rows.push("  Evidence  No reviewed approval cited.");
    for (const cite of f.citations) {
      rows.push(
        `  Evidence  ${quote(cite.locator)} · source ${quote(cite.sourceId)} / ${quote(cite.sourceRevision)} · approval ${quote(cite.approvalId)} / ${quote(cite.approvalRevision)}`,
      );
      if (cite.calendarDate) rows.push(`  Reviewed calendar day  ${quote(cite.calendarDate)}`);
      rows.push(`  Source excerpt  ${quote(cite.excerpt)}`, `  Exact quote  ${quote(cite.quote)}`);
    }
    rows.push(
      `  Reason  ${quote(f.reason)}`,
      (f.advice.kind === "wording" ? "  Wording for review  " : "  Clarification  ") +
        quote(f.advice.text),
    );
  }
  const c = report.coverage;
  rows.push(
    "",
    `Review coverage  ${c.reviewedCandidates}/${c.suppliedCandidates} candidate spans, ${c.reviewedCodeUnits}/${c.totalCodeUnits} UTF-16 units.`,
  );
  rows.push(c.meaning);
  for (const gap of c.unreviewed)
    rows.push(`  Unreviewed [${gap.start},${gap.end}) ${quote(gap.text)}`);
  for (const note of report.unknowns) rows.push(`  Unknown  ${quote(note)}`);
  return rows.join("\n");
}
async function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === "--help") {
    stdout.write(
      "Usage: node check.mjs [--json | --suggest] < request.json\n--suggest emits an unreviewed request from the raw draft and card. Exit 2 indicates invalid input.\n",
    );
    return;
  }
  if (args.length > 1 || (args[0] && !["--json", "--suggest"].includes(args[0])))
    throw new Error("Expected --json, --suggest or no argument. Read JSON from stdin.");
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of stdin) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error("Input exceeds 512 KiB.");
    chunks.push(chunk);
  }
  let data: unknown;
  try {
    data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new Error("Input is not valid JSON.");
  }
  if (args[0] === "--suggest") {
    stdout.write(`${JSON.stringify(proposalRequest(data), null, 2)}\n`);
    return;
  }
  const report = check(data);
  stdout.write(`${args[0] === "--json" ? JSON.stringify(report, null, 2) : render(report)}\n`);
}
main().catch((error: Error) => {
  stderr.write(`PromiseCheck: ${quote(error.message)}\n`);
  process.exitCode = 2;
});
