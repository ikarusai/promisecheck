import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { assignments, pilotVersion, rawTimingVersion, rawAssignments } from "../dist/pilot.js";
const read = (name) =>
  JSON.parse(readFileSync(new URL(`../pilot/${name}`, import.meta.url), "utf8"));
const tasks = read("tasks.json"),
  gold = read("gold.json");
export function scorePilot(files) {
  if (files.length !== 3 || new Set(files.map((r) => r.participant)).size !== 3)
    throw new Error("Supply three distinct completed pilot results, P1 through P3.");
  if (files.every((file) => file.version === rawTimingVersion)) {
    const inputs = JSON.parse(
      readFileSync(new URL("../benchmark/raw/drafts.json", import.meta.url), "utf8"),
    );
    const rows = [];
    for (const file of files) {
      if (!Object.hasOwn(assignments, file.participant)) throw new Error("Invalid participant.");
      const plan = rawAssignments(
        inputs.map((x) => x.id),
        file.participant,
      );
      if (!Array.isArray(file.trials) || file.trials.length !== plan.length)
        throw new Error("Incomplete raw timing set.");
      for (const [i, t] of file.trials.entries()) {
        if (
          t.task !== plan[i].task ||
          t.arm !== "assisted" ||
          !Number.isSafeInteger(t.elapsedMs) ||
          t.elapsedMs <= 0 ||
          typeof t.interrupted !== "boolean"
        )
          throw new Error("Invalid raw timing entry.");
        rows.push({
          id: t.task,
          participant: file.participant,
          elapsedMs: t.elapsedMs,
          interrupted: t.interrupted,
        });
      }
    }
    const valid = rows
      .filter((t) => !t.interrupted)
      .map((t) => t.elapsedMs)
      .sort((a, b) => a - b);
    const mid = Math.floor(valid.length / 2);
    return {
      drafts: rows.length,
      uninterrupted: valid.length,
      medianHumanReviewMs: valid.length
        ? valid.length % 2
          ? valid[mid]
          : (valid[mid - 1] + valid[mid]) / 2
        : null,
      rows,
    };
  }
  const byPerson = files
    .map((file) => {
      const plan = Object.hasOwn(assignments, file.participant)
        ? assignments[file.participant]
        : null;
      if (
        file.version !== pilotVersion ||
        !plan ||
        !Array.isArray(file.trials) ||
        file.trials.length !== plan.length
      )
        throw new Error("Unknown or incomplete pilot result.");
      const tally = () => ({
        caught: 0,
        available: 0,
        falseFlags: 0,
        elapsedMs: 0,
        interrupted: false,
      });
      const usual = tally(),
        assisted = tally();
      for (const [i, t] of file.trials.entries()) {
        if (
          t.task !== plan[i].task ||
          t.arm !== plan[i].arm ||
          !Number.isSafeInteger(t.elapsedMs) ||
          t.elapsedMs <= 0 ||
          typeof t.interrupted !== "boolean" ||
          !Array.isArray(t.marks)
        )
          throw new Error("Trial order, condition or time is invalid.");
        const draft = tasks.find((s) => s.id === t.task).draft;
        const risks = gold
          .find((g) => g.id === t.task)
          .risks.map((anchor) => ({
            anchor,
            start: draft.indexOf(anchor),
            end: draft.indexOf(anchor) + anchor.length,
          }));
        const matches = new Set();
        const arm = t.arm === "usual" ? usual : assisted;
        for (const mark of t.marks) {
          if (
            !Number.isSafeInteger(mark.start) ||
            !Number.isSafeInteger(mark.end) ||
            mark.start < 0 ||
            mark.start >= mark.end ||
            mark.end > draft.length
          )
            throw new Error("Invalid flag span.");
          const hit = risks.filter((g) => mark.start <= g.start && mark.end >= g.end);
          if (hit.length === 1 && !matches.has(hit[0].anchor)) matches.add(hit[0].anchor);
          else arm.falseFlags++;
        }
        arm.caught += matches.size;
        arm.available += risks.length;
        arm.elapsedMs += t.elapsedMs;
        arm.interrupted ||= t.interrupted;
      }
      return {
        participant: file.participant,
        usual,
        assisted,
        moreCaughtWithoutLonger:
          usual.interrupted || assisted.interrupted
            ? null
            : assisted.caught > usual.caught && assisted.elapsedMs <= usual.elapsedMs,
      };
    })
    .sort((a, b) => a.participant.localeCompare(b.participant));
  return {
    byPerson,
    metCriterion: byPerson.filter((p) => p.moreCaughtWithoutLonger === true).length,
    eligible: byPerson.filter((p) => p.moreCaughtWithoutLonger !== null).length,
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(
      JSON.stringify(
        scorePilot(process.argv.slice(2).map((p) => JSON.parse(readFileSync(p, "utf8")))),
        null,
        2,
      ),
    );
  } catch (e) {
    console.error(e.message);
    process.exitCode = 2;
  }
}
