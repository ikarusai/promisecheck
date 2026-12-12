import { check } from "../dist/check.js";
import { projection, readCases, readJsonLines, score } from "./score.mjs";
const cases = readCases();
const file = process.argv[2];
const predictions = file
  ? new Map(readJsonLines(file).map((r) => [r.id, r.prediction]))
  : new Map(cases.map((r) => [r.id, projection(check(r.input))]));
if (predictions.size !== cases.length || cases.some((r) => !predictions.has(r.id)))
  throw new Error("Expected one prediction for every blind fixture.");
const metrics = score(cases, predictions);
console.log(JSON.stringify(metrics, null, 2));
if (
  !file &&
  (metrics.exactCases !== cases.length ||
    metrics.falseSupported ||
    metrics.missedCommitments !== metrics.missesInsideReportedGaps)
)
  process.exitCode = 1;
