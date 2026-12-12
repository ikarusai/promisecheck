import { completeScope, present, sameScope } from "./schema.js";
import type { Approval, Request, Source, Status } from "./schema.js";

export type Issue = { status: Extract<Status, "needs-review" | "stale">; reason: string };

function missing(reason: string): Issue {
  return { status: "needs-review", reason };
}
function stale(reason: string): Issue {
  return { status: "stale", reason };
}
function isoDay(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const time = Date.parse(`${value}T00:00:00Z`);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}
export function calendarDay(terms: Pick<Approval, "value" | "calendarDate">): string | undefined {
  if (isoDay(terms.value))
    return terms.calendarDate === undefined || terms.calendarDate === terms.value
      ? terms.value
      : undefined;
  return isoDay(terms.calendarDate) ? terms.calendarDate : undefined;
}
export function snapshotIssue({ asOf, card }: Request): Issue | undefined {
  if (!present(card.id) || !present(card.revision) || !present(card.reviewedRevision))
    return missing("The card ID, revision or reviewed revision is missing.");
  if (
    !isoDay(asOf) ||
    !isoDay(card.reviewedOn) ||
    !isoDay(card.validThrough) ||
    card.validThrough < card.reviewedOn
  )
    return missing("Supply real calendar days for the check and a valid reviewed interval.");
  if (card.revision !== card.reviewedRevision)
    return stale("The card revision differs from its reviewed revision.");
  if (asOf < card.reviewedOn || asOf > card.validThrough)
    return stale("The check date is outside the card’s reviewed interval.");
}

export function citation(row: Approval, sources: Source[]) {
  const matches = sources.filter((s) => present(row.sourceId) && s.id === row.sourceId);
  const source = matches.length === 1 ? matches[0] : undefined;
  const excerpt = source?.excerpt ?? "";
  const first = present(row.quote) ? excerpt.indexOf(row.quote) : -1;
  const quote = first >= 0 && present(row.quote) ? row.quote : null;
  let offset = -1;
  if (quote !== null) {
    if (row.quoteStart !== undefined) {
      if (
        row.quoteStart >= 0 &&
        row.quoteStart < excerpt.length &&
        excerpt.startsWith(quote, row.quoteStart)
      )
        offset = row.quoteStart;
    } else if (excerpt.indexOf(quote, first + 1) === -1) offset = first;
  }
  return {
    approvalId: row.id ?? null,
    approvalRevision: row.revision ?? null,
    scope: row.scope ?? null,
    authority: row.authority ?? null,
    calendarDate: row.type === "date" ? (calendarDay(row) ?? null) : null,
    reviewedBy: row.review?.by ?? null,
    sourceId: row.sourceId ?? null,
    expectedSourceRevision: row.sourceRevision ?? null,
    sourceRevision: source?.revision ?? null,
    locator: source?.locator ?? null,
    excerpt: source?.excerpt ?? null,
    recordedQuote: row.quote ?? null,
    quote,
    quoteSpan: quote === null || offset < 0 ? null : { start: offset, end: offset + quote.length },
  };
}
export type Citation = ReturnType<typeof citation>;

export function recordIssue(row: Approval, cite: Citation): Issue | undefined {
  if (
    !present(row.id) ||
    !present(row.revision) ||
    !completeScope(row.scope) ||
    !present(row.type) ||
    !present(row.subject) ||
    !present(row.value) ||
    !row.force ||
    row.force === "ambiguous" ||
    !row.conditions ||
    !row.conditions.every(present) ||
    !row.supersedes
  )
    return missing(
      "The approval has incomplete identity, revision, scope, terms, conditions or supersession metadata.",
    );
  if (
    !present(row.authority) ||
    !present(row.review?.by) ||
    !present(row.review?.revision) ||
    row.review.meaningAndAuthority !== "confirmed"
  )
    return missing(
      "A named reviewer must attest the meaning and recorded authority for this approval revision.",
    );
  if (row.review.revision !== row.revision)
    return stale("The approval revision changed after its meaning and authority were reviewed.");
  if (
    !present(row.sourceId) ||
    !present(row.sourceRevision) ||
    !present(cite.sourceRevision ?? undefined) ||
    !present(cite.locator ?? undefined) ||
    !present(cite.excerpt ?? undefined)
  )
    return missing("A unique source with a revision, locator and excerpt is required.");
  if (row.sourceRevision !== cite.sourceRevision)
    return stale("The supplied source revision differs from the approval’s source revision.");
  if (cite.quote === null)
    return missing("The recorded quote does not occur verbatim in the supplied excerpt.");
  if (!cite.quoteSpan)
    return missing(
      "The source quote has an ambiguous or incorrect position. Supply its exact quoteStart.",
    );
  if (
    !cite.quote.includes(row.value) ||
    !row.conditions.every((term) => cite.quote?.includes(term))
  )
    return missing(
      "The selected wording does not contain the recorded value and all recorded conditions.",
    );
}

// A replacement is directed from the new decision to the retired decision.
// Follow edges in both directions when validating the group so even a foreign
// row attempting to retire a matching decision prevents accidental support.
export function resolveRows(scoped: Approval[], all: Approval[]) {
  const rows = new Set(scoped);
  const byId = new Map<string, Approval[]>();
  for (const row of all) {
    if (row.id) byId.set(row.id, [...(byId.get(row.id) ?? []), row]);
  }
  let broken = false;
  for (const row of all) {
    for (const ref of row.supersedes ?? []) {
      const targets = byId.get(ref) ?? [];
      if (!rows.has(row) && !targets.some((t) => rows.has(t))) continue;
      if (
        targets.length !== 1 ||
        !targets.every(
          (t) => sameScope(t.scope, row.scope) && t.type === row.type && t.subject === row.subject,
        )
      ) {
        broken = true;
        rows.add(row);
        for (const target of targets) rows.add(target);
      }
    }
  }
  const group = all.filter((r) => rows.has(r));
  if (broken)
    return {
      rows: group,
      error: "A supersession points to a missing, duplicate or differently scoped decision.",
    };
  const activePath = new Set<Approval>();
  const finished = new Set<Approval>();
  const retired = new Set<Approval>();
  function visit(row: Approval): boolean {
    if (finished.has(row)) return true;
    if (activePath.has(row)) return false;
    activePath.add(row);
    for (const ref of row.supersedes ?? []) {
      const target = byId.get(ref)?.[0];
      if (!target || !visit(target)) return false;
      retired.add(target);
    }
    activePath.delete(row);
    finished.add(row);
    return true;
  }
  if (group.some((row) => !present(row.id) || byId.get(row.id)?.length !== 1 || !visit(row)))
    return {
      rows: group,
      error: "Approval IDs or the explicit supersession chain are ambiguous or cyclic.",
    };
  return {
    rows: group,
    active: group.filter((r) => !retired.has(r)),
    retired: group.filter((r) => retired.has(r)),
  };
}

export function fingerprint(row: Approval): string {
  return JSON.stringify([
    row.value,
    row.type === "date" ? calendarDay(row) : undefined,
    row.force,
    [...new Set(row.conditions)].sort(),
    row.quote,
  ]);
}
