import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { scorePilot } from "./pilot-score.mjs";
const tasks = JSON.parse(readFileSync(new URL("../pilot/tasks.json", import.meta.url), "utf8"));

// Attach what each participant actually flagged to the frozen scoring function's results.
export function pilotReport(files) {
  const result = scorePilot(files);
  if (!result.byPerson) return result;
  for (const person of result.byPerson) {
    const source = files.find((f) => f.participant === person.participant);
    person.trials = source.trials.map(({ task, arm, elapsedMs, interrupted, marks }) => {
      const draft = tasks.find((t) => t.id === task).draft;
      return {
        task,
        arm,
        elapsedMs,
        interrupted,
        flags: marks.map(({ start, end }) => ({ start, end, text: draft.slice(start, end) })),
      };
    });
  }
  return {
    ...result,
    measure: "explicit-risk-flags-and-elapsed-time",
    promiseDiscovery: "unverified",
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(
      JSON.stringify(
        pilotReport(process.argv.slice(2).map((p) => JSON.parse(readFileSync(p, "utf8")))),
        null,
        2,
      ),
    );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
