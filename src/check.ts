import {
  calendarDay,
  citation,
  fingerprint,
  recordIssue,
  resolveRows,
  snapshotIssue,
} from "./evidence.js";
import { completeScope, MAX_BYTES, present, requestSchema, sameScope } from "./schema.js";
import { literal, splitLines, uncovered } from "./spans.js";
import type { Approval, Candidate, Request, Status } from "./schema.js";
import type { Citation } from "./evidence.js";

type Advice = { kind: "wording" | "clarification"; text: string };
type Decision = { status: Status; reason: string; rows: Approval[]; advice: Advice };
function decision(
  status: Status,
  reason: string,
  rows: Approval[] = [],
  wording?: string,
): Decision {
  const advice: Advice = wording
    ? { kind: "wording", text: wording }
    : { kind: "clarification", text: clarification[status] };
  return { status, reason, rows, advice };
}
const clarification: Record<Status, string> = {
  "supported-by-card": "Confirm the quoted wording in the complete draft.",
  "changed/new":
    "Which current, scoped approval supports this commitment? Omit it pending confirmation.",
  conditional: "Which conditions must the draft retain?",
  stale: "Can the reviewer supply the current approval and its source revision?",
  conflict: "Which decision explicitly supersedes the other for this scope?",
  "needs-review": "Can the reviewer confirm the exact passage, its scope and the current source?",
};

function assess(
  request: Request,
  c: Candidate,
  wholeLine: boolean,
  cites: Map<Approval, Citation>,
): Decision {
  const { card } = request;
  // Missing keys may conceal a competing approval. They cannot be filtered away as unrelated.
  const related = card.approvals.filter(
    (row) =>
      (!present(row.type) || !present(c.type) || row.type === c.type) &&
      (!present(row.subject) || !present(c.subject) || row.subject === c.subject),
  );
  const cardIssue = snapshotIssue(request);
  if (cardIssue) return decision(cardIssue.status, cardIssue.reason, related);
  if (
    !completeScope(request.scope) ||
    !completeScope(c.scope) ||
    !present(c.type) ||
    !present(c.subject) ||
    !present(c.value) ||
    !c.force ||
    c.force === "ambiguous" ||
    !c.conditions ||
    !c.conditions.every(present)
  )
    return decision(
      "needs-review",
      "The candidate needs a complete, unambiguous review of its scope, type, value, force and conditions.",
      related,
    );
  if (!sameScope(c.scope, request.scope))
    return decision(
      "changed/new",
      "The candidate names a different customer or project from the draft scope.",
      related,
    );
  if (!c.text.includes(c.value) || !c.conditions.every((term) => c.text.includes(term)))
    return decision(
      "needs-review",
      "The candidate value or a declared condition is absent from its literal span.",
      related,
    );
  if (
    related.some((row) => !completeScope(row.scope) || !present(row.type) || !present(row.subject))
  )
    return decision(
      "needs-review",
      "An approval is missing a scope or subject key needed to rule out a competing decision.",
      related,
    );
  const scoped = related.filter((row) => sameScope(row.scope, c.scope));
  if (scoped.length === 0)
    return decision(
      "changed/new",
      related.length
        ? "The approvals for this subject belong to a different customer or project."
        : "The card contains no approval for this commitment type and subject.",
      related,
    );
  const chain = resolveRows(scoped, card.approvals);
  if (!chain.active) return decision("needs-review", chain.error, chain.rows);
  for (const row of chain.rows) {
    const cite = cites.get(row);
    if (!cite) return decision("needs-review", "The approval has no evidence record.", chain.rows);
    const issue = recordIssue(row, cite);
    if (issue) return decision(issue.status, issue.reason, chain.rows);
  }
  if (new Set(chain.active.map(fingerprint)).size !== 1)
    return decision(
      "conflict",
      "Active decisions disagree. The card has no explicit replacement resolving them.",
      chain.active,
    );
  const live = chain.active[0];
  if (!live?.quote)
    return decision("needs-review", "There is no current reviewed wording.", chain.rows);
  const draftDay = c.type === "date" ? calendarDay(c) : undefined;
  const approvedDay = live.type === "date" ? calendarDay(live) : undefined;
  const wording = live.type === "date" && !approvedDay ? undefined : live.quote;
  const old = chain.retired.filter(
    (row) =>
      row.quote === c.text &&
      row.value === c.value &&
      (row.type !== "date" || (draftDay !== undefined && calendarDay(row) === draftDay)),
  );
  if (old.length && (c.text !== live.quote || draftDay !== approvedDay))
    return decision(
      "stale",
      "This wording belongs to an explicitly superseded approval.",
      [...old, ...chain.active],
      c.text === live.quote ? undefined : wording,
    );
  if (c.value !== live.value)
    return decision(
      "changed/new",
      "The draft value differs from the current approved value.",
      chain.active,
      wording,
    );
  if (draftDay && approvedDay && draftDay !== approvedDay)
    return decision(
      "changed/new",
      `The same date wording refers to different calendar days (${draftDay} and ${approvedDay}).`,
      chain.active,
    );
  const unanchored = c.type === "date" && (!draftDay || !approvedDay);
  const dateNote = unanchored
    ? " Confirm the calendar day meant by both the draft and the approval."
    : "";
  const conditions = live.conditions ?? [];
  const dropped = conditions.filter(
    (term) => !c.conditions?.includes(term) || !c.text.includes(term),
  );
  const forceChange =
    c.force === live.force
      ? ""
      : ` Draft force ${c.force} differs from approved force ${live.force}.`;
  if (conditions.length) {
    const reason = dropped.length
      ? `The draft drops the approval condition ${dropped.join(", ")}.`
      : `The approval remains conditional on ${conditions.join(", ")}.`;
    return decision("conditional", reason + forceChange + dateNote, chain.active, wording);
  }
  if (forceChange || c.conditions.length)
    return decision(
      "changed/new",
      `The draft changes the approved commitment terms.${forceChange}`,
      chain.active,
      wording,
    );
  if (unanchored) return decision("needs-review", dateNote.trim(), chain.active);
  if (!wholeLine || c.text !== live.quote)
    return decision(
      "needs-review",
      "The entire draft line must match the reviewed wording literally. Context or paraphrase requires a reviewer.",
      chain.active,
      wording,
    );
  return decision(
    "supported-by-card",
    "The whole line and its reviewed terms match current, explicitly attested wording for this scope.",
    chain.active,
    live.quote,
  );
}

export const coverageMeaning =
  "Text coverage counts characters in confirmed claims. A reviewed span can still contain a missed promise.";

export function check(input: unknown) {
  const serialized = JSON.stringify(input);
  if (!serialized || new TextEncoder().encode(serialized).length > MAX_BYTES)
    throw new Error("Input must be JSON within the 512 KiB limit.");
  const parsed = requestSchema.safeParse(input);
  if (!parsed.success) {
    const path = parsed.error.issues[0]?.path.join(".") || "request";
    throw new Error(`Invalid request at ${path}. Check the v1 input schema.`);
  }
  const request = parsed.data;
  const { draft, card, candidates } = request;
  const lines = splitLines(draft);
  const counts = new Map<string, number>();
  for (const c of candidates) counts.set(c.id, (counts.get(c.id) ?? 0) + 1);
  const cites = new Map(card.approvals.map((row) => [row, citation(row, card.sources)]));
  const findings = candidates.map((c) => {
    const valid = literal(draft, c);
    const unique = present(c.id) && counts.get(c.id) === 1;
    const reviewedSpan =
      c.review === "reviewed" && valid && unique ? { start: c.start, end: c.end } : null;
    const inBounds = c.start >= 0 && c.end > c.start && c.end <= draft.length;
    const touched = inBounds
      ? lines.filter(
          (line, i) => c.start < (lines[i + 1]?.start ?? draft.length) && c.end > line.start,
        )
      : [];
    const wholeLine =
      touched.length === 1 && touched[0]?.start === c.start && touched[0]?.end === c.end;
    let item: Decision;
    if (!unique)
      item = decision(
        "needs-review",
        "Supply a distinct, nonempty candidate ID before counting its span.",
      );
    else if (!valid)
      item = decision(
        "needs-review",
        "The candidate text and claimed UTF-16 offsets do not identify an exact, nonempty character span.",
      );
    else if (c.review !== "reviewed")
      item = decision(
        "needs-review",
        "This suggestion has no human review and contributes no coverage.",
      );
    else item = assess(request, c, wholeLine, cites);
    return {
      id: c.id,
      review: c.review,
      candidateText: c.text,
      claimedSpan: { start: c.start, end: c.end },
      literalText: inBounds ? draft.slice(c.start, c.end) : null,
      reviewedSpan,
      draftLines: touched,
      status: item.status,
      reason: item.reason,
      advice: item.advice,
      citations: item.rows.flatMap((row) => {
        const cite = cites.get(row);
        return cite ? [cite] : [];
      }),
    };
  });
  const reviewed = findings.flatMap((f) => (f.reviewedSpan ? [f.reviewedSpan] : []));
  const unreviewed = uncovered(draft, reviewed);
  const unknowns = [];
  if (!candidates.length)
    unknowns.push("No claim candidates were supplied. Commitment extraction is unverified.");
  if (candidates.length && !reviewed.length)
    unknowns.push("No proposed span has a valid human review.");
  if (unreviewed.length)
    unknowns.push(
      "Text outside reviewed spans may contain additional commitments. Inspect the listed gaps.",
    );
  const cardIssue = snapshotIssue(request);
  if (cardIssue) unknowns.push(cardIssue.reason);
  if (findings.some((f) => f.status !== "supported-by-card"))
    unknowns.push("One or more candidates require clarification or revised wording.");
  unknowns.push(
    "The reviewer must verify source authority, completeness, surrounding meaning and any changes since the supplied snapshot.",
  );
  return {
    schemaVersion: 1,
    disposition: "human-review-required",
    asOf: request.asOf ?? null,
    card: { id: card.id ?? null, revision: card.revision ?? null },
    findings,
    coverage: {
      measure: "confirmed-claim-text",
      promiseDiscovery: "unverified",
      meaning: coverageMeaning,
      reviewedCandidates: reviewed.length,
      suppliedCandidates: candidates.length,
      suggestedCandidates: candidates.filter((c) => c.review === "suggested").length,
      reviewedCodeUnits: draft.length - unreviewed.reduce((sum, g) => sum + g.end - g.start, 0),
      totalCodeUnits: draft.length,
      unreviewed,
    },
    unknowns,
  };
}
export type Report = ReturnType<typeof check>;
