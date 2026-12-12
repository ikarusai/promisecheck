import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

const input = readFileSync(new URL("../examples/flagship.json", import.meta.url), "utf8");
const run = (args, data) =>
  spawnSync(process.execPath, ["dist/check.mjs", ...args], { input: data, encoding: "utf8" });
test("CLI reports both independent issues, evidence and withheld coverage", () => {
  const result = run(["--json"], input);
  assert.equal(result.status, 0);
  assert.equal(result.stderr, "");
  const report = JSON.parse(result.stdout);
  assert.deepEqual(
    report.findings.map((f) => f.status),
    ["conditional", "changed/new"],
  );
  assert.equal(report.findings[0].citations[0].locator, "Decision book §1");
  assert.deepEqual(
    report.coverage.unreviewed.map((g) => g.text),
    [" and ", "."],
  );
  assert.match(run([], input).stdout, /Wording for review.*Targeting Friday, subject to QA/);
});
test("CLI does not echo malformed drafts and rejects unexpected flags and oversized input", () => {
  for (const [args, data] of [
    [[], "sensitive-marker"],
    [["--send"], input],
    [[], " ".repeat(512 * 1024 + 1)],
  ]) {
    const result = run(args, data);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.doesNotMatch(result.stderr, /sensitive-marker/);
  }
});
