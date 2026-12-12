import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ReviewSession, readCard, remaining, markNoPromise } from "../dist/review-session.js";
import { proposalRequest, propose, sentences } from "../dist/propose.js";
import { check } from "../dist/check.js";
import { scorePilot } from "../scripts/pilot-score.mjs";
import { assignments, pilotVersion, rawAssignments, rawTimingVersion } from "../dist/pilot.js";
const load = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"));
const demo = load("examples/flagship.json");
const setup = (draft = demo.draft) => {
  const s = new ReviewSession();
  s.reset(draft, demo.card, demo.scope, demo.asOf);
  return s;
};
test("raw flagship has two untrusted atomic suggestions with exact offsets", () => {
  const proposed = proposalRequest({ ...demo, candidates: undefined });
  assert.deepEqual(
    proposed.candidates.map((c) => [c.value, c.start, c.end, c.review]),
    [
      ["Friday", 0, 19, "suggested"],
      ["SSO", 24, 27, "suggested"],
    ],
  );
  assert.equal(check(proposed).coverage.reviewedCodeUnits, 0);
  assert.ok(check(proposed).findings.every((f) => f.status === "needs-review"));
});
test("editing one sentence reopens its confirmed and dismissed interpretations and preserves unrelated marks", () => {
  const s = setup(`Hello.\n${demo.draft}\nThanks again.`);
  markNoPromise(s.sections[0]);
  markNoPromise(s.sections[2]);
  s.setDecision(s.items[0], "confirmed");
  s.setDecision(s.items[1], "dismissed");
  assert.equal(s.editDraft("Hello.\nWe guarantee Monday and SSO.\nThanks again."), 2);
  assert.ok(s.items.every((i) => i.decision === "pending"));
  for (const sec of [s.sections[0], s.sections[2]])
    assert.equal(s.draft.slice(sec.noPromise[0].start, sec.noPromise[0].end), sec.text);
});
test("offset shifts preserve unaffected reviewed text after emoji and CRLF", () => {
  const s = setup();
  s.setDecision(s.items[0], "confirmed");
  s.editDraft(`🧵 Update\r\n${demo.draft}`);
  const c = s.items[0].candidate;
  assert.equal(c.start, "🧵 Update\r\n".length);
  assert.equal(s.draft.slice(c.start, c.end), "We guarantee Friday");
  assert.equal(s.report().findings[0].status, "conditional");
});
test("removing a duplicate sentence never transfers its decision to the remaining occurrence", () => {
  const s = setup(`${demo.draft}\n${demo.draft}`);
  s.setDecision(s.items[0], "confirmed");
  s.editDraft(demo.draft);
  assert.ok(s.items.every((i) => i.decision === "pending"));
});
test("raw gaps keep glue, no-promise reviews never count as supported claims", () => {
  const s = setup(`Greetings.\n${demo.draft}`);
  for (const i of s.items) s.setDecision(i, "confirmed");
  markNoPromise(s.sections[0]);
  assert.ok(s.sections.every((sec) => remaining(sec).length === 0));
  assert.equal(s.report().coverage.reviewedCodeUnits, 22);
  assert.ok(s.report().coverage.unreviewed.some((g) => g.text === " and "));
  assert.equal(s.report().findings.length, 2);
  assert.ok(s.report().findings.every((f) => f.status !== "supported-by-card"));
});
test("dismissal leaves substantive unreviewed text; a new claim reopens a no-promise decision", () => {
  const s = setup();
  s.setDecision(s.items[0], "confirmed");
  s.setDecision(s.items[1], "dismissed");
  assert.match(remaining(s.sections[0])[0].text, /SSO/);
  markNoPromise(s.sections[0]);
  s.setDecision(s.items[1], "pending");
  assert.equal(s.sections[0].noPromise.length, 0);
  assert.throws(() => s.markSelection(24, 27), /overlap/);
});
test("no-promise selection is bound to its sentence; correction and card changes cannot carry approval", () => {
  const s = setup("Hello.\nThere is an extra item.");
  s.markSelection(0, 5);
  s.editDraft("Hellos.\nThere is an extra item.");
  assert.equal(s.sections[0].noPromise.length, 0);
  assert.throws(() => s.selectClaim(1, 12), /one sentence/);
  const { item, section } = s.selectClaim(9, 14);
  s.saveSuggestion(section, item, item.candidate);
  s.setDecision(item, "confirmed");
  s.reset(s.draft, demo.card, demo.scope, "2027-01-01");
  assert.ok(!s.items.some((i) => i.decision === "confirmed"));
});
test("importing suggestions ignores declared reviews and rejects another draft or a fabricated span atomically", () => {
  const s = setup("A spare roll awaits you.");
  const c = { ...demo.candidates[1], text: "spare roll", start: 2, end: 12, value: "spare roll" };
  assert.equal(s.importSuggestions({ ...demo, draft: s.draft, candidates: [c] }), 1);
  assert.equal(s.items[0].decision, "pending");
  assert.equal(s.report().coverage.reviewedCodeUnits, 0);
  assert.throws(() => s.importSuggestions(demo), /exact draft/);
  assert.throws(
    () => s.importSuggestions({ ...demo, draft: s.draft, candidates: [c, { ...c, end: 2 }] }),
    /span/,
  );
  assert.equal(s.items.length, 1);
});
test("reusable cards ignore bundled candidates and reject unknown versions", () => {
  assert.deepEqual(readCard(demo), { card: demo.card, scope: demo.scope });
  assert.deepEqual(readCard(demo.card).card, demo.card);
  assert.throws(() => readCard({ ...demo, schemaVersion: 2 }), /version/);
});
test("paraphrases require review after confirmation; unknown sentences remain visible", () => {
  const { card, scope } = load("benchmark/raw/card.json");
  const draft = "Print proofs come in your kit. An extra hand is yours.";
  const candidates = propose(draft, card, scope).map((c) => ({ ...c, review: "reviewed" }));
  const r = check({ schemaVersion: 1, card, scope, asOf: "2027-03-05", draft, candidates });
  assert.ok(candidates.length);
  assert.ok(r.findings.every((f) => f.status !== "supported-by-card"));
  assert.equal(sentences(draft).length, 2);
});
test("pilot scoring uses explicit flags, matched arms, eligible timing and all three codes", () => {
  const tasks = load("pilot/tasks.json"),
    gold = load("pilot/gold.json");
  const sheets = Object.entries(assignments).map(([participant, plan]) => ({
    participant,
    version: pilotVersion,
    trials: plan.map((a) => {
      const t = tasks.find((t) => t.id === a.task),
        risks = gold.find((g) => g.id === a.task).risks;
      return {
        ...a,
        elapsedMs: a.arm === "usual" ? 120 : 105,
        interrupted: false,
        marks: risks
          .slice(0, a.arm === "usual" ? 1 : 2)
          .map((r) => ({ start: t.draft.indexOf(r), end: t.draft.indexOf(r) + r.length })),
      };
    }),
  }));
  assert.equal(scorePilot(sheets).metCriterion, 3);
  assert.throws(() => scorePilot(sheets.slice(1)));
  sheets[0].trials[0].interrupted = true;
  assert.equal(scorePilot(sheets).eligible, 2);
  sheets[1].trials[0].marks = [{ start: 0, end: tasks[0].draft.length }];
  assert.equal(scorePilot(sheets).byPerson[1].assisted.falseFlags, 1);
});
test("optional 25-draft timing validates allocation without inventing human measurements", () => {
  const ids = load("benchmark/raw/drafts.json").map((r) => r.id);
  const files = ["P1", "P2", "P3"].map((p) => ({
    version: rawTimingVersion,
    participant: p,
    trials: rawAssignments(ids, p).map((a) => ({
      ...a,
      elapsedMs: 123,
      interrupted: false,
      marks: [],
    })),
  }));
  assert.equal(scorePilot(files).drafts, 25);
  assert.equal(scorePilot(files).medianHumanReviewMs, 123);
  files[0].trials.pop();
  assert.throws(() => scorePilot(files));
});

test("changing adjacent qualification reopens a still-literal reviewed sentence", () => {
  const s = setup(demo.draft);
  s.setDecision(s.items[0], "confirmed");
  assert.equal(s.editDraft(`Rejected wording:\n${demo.draft}`), 1);
  assert.ok(s.items.every((i) => i.decision === "pending"));
});
test("a single suggested value cannot conceal the next coordinated clause", () => {
  const s = setup("We ship Friday and each attendee keeps the display.");
  assert.equal(s.items.length, 1);
  s.setDecision(s.items[0], "confirmed");
  assert.match(remaining(s.sections[0])[0].text, /each attendee keeps the display/);
});
test("canceling an unsaved manual selection leaves the prior coverage decision intact", () => {
  const s = setup("Hello again.");
  markNoPromise(s.sections[0]);
  const { section, item } = s.selectClaim(0, 5);
  assert.equal(s.items.length, 0);
  assert.equal(remaining(section).length, 0);
  s.saveSuggestion(section, item, item.candidate);
  assert.equal(s.items.length, 1);
  assert.equal(section.noPromise.length, 0);
});

test("both conditions have a genuine on-card control in each matched pilot task", () => {
  for (const { id, schemaVersion, draft, scope, card, asOf } of load("pilot/tasks.json")) {
    const candidates = propose(draft, card, scope).map((c) => ({ ...c, review: "reviewed" }));
    const findings = check({ schemaVersion, draft, scope, card, asOf, candidates }).findings;
    assert.equal(findings.filter((f) => f.status === "supported-by-card").length, 1, id);
  }
});

test("a full suggestion file can be imported twice, including candidates with unknown scope", () => {
  const draft = Array.from({ length: 128 }, (_, i) => `Item ${i}.`).join("\n");
  const session = setup(draft);
  const candidates = sentences(draft).map((s, i) => ({
    ...s,
    id: `c${i}`,
    review: "reviewed",
    type: "delivery",
    value: s.text,
  }));
  const input = { ...demo, draft, candidates };
  assert.equal(session.importSuggestions(input), 128);
  session.setDecision(session.items[0], "confirmed");
  assert.equal(session.importSuggestions(input), 0);
  assert.equal(session.items[0].decision, "confirmed");
});

test("the six previous raw misses are now distinct, untrusted suggestions", () => {
  const { card, scope } = load("benchmark/raw/card.json");
  const drafts = load("benchmark/raw/drafts.json"),
    gold = load("benchmark/raw/gold.json");
  for (const [id, anchor] of Object.entries({
    D14: "Embossing",
    D15: "spare roll",
    D18: "two review rounds",
    D21: "first frost",
    D24: "second reviewer",
    D25: "dust jacket",
  })) {
    const draft = drafts.find((d) => d.id === id).draft;
    const type = gold.find((g) => g.id === id).claims.find((c) => c.anchor === anchor).type;
    const c = propose(draft, card, scope).find((c) => c.value === anchor && c.type === type);
    assert.ok(c, id);
    assert.equal(c.review, "suggested");
    assert.equal(c.text, draft.slice(c.start, c.end));
  }
});
test("100 percent reviewed text never verifies promise discovery in an export", () => {
  const s = setup("An editor and a proof binder are yours.");
  s.sections[0].items = [];
  const { section, item } = s.selectClaim(0, s.draft.length);
  s.saveSuggestion(section, item, { ...item.candidate, value: "editor" });
  s.setDecision(item, "confirmed");
  const e = s.exportReview();
  assert.equal(e.report.coverage.unreviewed.length, 0);
  assert.equal(e.report.coverage.promiseDiscovery, "unverified");
  assert.equal(e.report.disposition, "human-review-required");
  assert.match(e.report.coverage.meaning, /missed promise/);
  assert.deepEqual(e.report, check(e.request));
});

test("a withdrawn quoted date leaves a following live commitment eligible", () => {
  const value = propose(
    "Old quote: “We guarantee Tuesday”, but we will ship Friday.",
    demo.card,
    demo.scope,
  );
  assert.deepEqual(
    value.map((v) => v.value),
    ["Friday"],
  );
});
