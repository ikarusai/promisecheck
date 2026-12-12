import { check } from "./check.js";
import { literal, uncovered } from "./spans.js";
import type { Range } from "./spans.js";
import { sentences, suggestSentence } from "./propose.js";
import type { Card, Sentence } from "./propose.js";
import { requestSchema, MAX_BYTES } from "./schema.js";
import type { Candidate, Scope, Request } from "./schema.js";

export type Item = { candidate: Candidate; decision: "pending" | "confirmed" | "dismissed" };
export type Section = Sentence & { items: Item[]; noPromise: Range[] };
const pair = (range: Range) => ({ start: range.start, end: range.end });
export function localDay() {
  const d = new Date();
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function readCard(raw: unknown) {
  if (
    !raw ||
    typeof raw !== "object" ||
    Array.isArray(raw) ||
    new TextEncoder().encode(JSON.stringify(raw)).length > MAX_BYTES
  )
    throw new Error("Choose a card file within 512 KiB.");
  if ("schemaVersion" in raw && raw.schemaVersion !== 1)
    throw new Error("This card needs schema version 1.");
  const result = requestSchema.shape.card.safeParse("card" in raw ? raw.card : raw);
  if (!result.success) throw new Error("Choose a PromiseCheck approval card or v1 request file.");
  const hint = requestSchema.shape.scope.safeParse("scope" in raw ? raw.scope : undefined);
  return { card: result.data, scope: hint.success ? hint.data : undefined };
}
function frequencies(parts: Sentence[]) {
  const counts = new Map<string, number>();
  for (const s of parts) counts.set(s.text, (counts.get(s.text) ?? 0) + 1);
  return counts;
}
// A neighboring qualifier can change the meaning of an intact sentence.
function contextCue(sentence: Sentence | undefined): string {
  const text = sentence?.text ?? "";
  return /[:：]$|\b(?:if|unless|subject to|pending|withdrawn|declined|rejected|quoted|no longer|conditional|instead|except|only)\b/i.test(
    text,
  )
    ? text
    : "";
}
// Importing the same literal interpretation twice must not duplicate a review.
function interpretationKey(c: Candidate): string {
  return JSON.stringify([
    c.start,
    c.end,
    c.type,
    c.subject,
    c.value,
    c.force,
    c.calendarDate,
    c.scope?.project,
    c.scope?.customer,
    c.conditions,
  ]);
}
export class ReviewSession {
  draft = "";
  card: Card = { sources: [], approvals: [] };
  scope: Scope;
  asOf = localDay();
  sections: Section[] = [];
  private sequence = 0;
  reset(draft: string, card: Card, scope: Scope, asOf: string) {
    this.sections = [];
    this.draft = "";
    this.card = card;
    this.scope = scope;
    this.asOf = asOf;
    this.editDraft(draft);
  }
  editDraft(next: string) {
    if (next === this.draft) return 0;
    if (next.length > 65536) throw new Error("The draft exceeds 65,536 UTF-16 units.");
    const previous = this.draft,
      old = this.sections,
      parts = sentences(next),
      delta = next.length - previous.length;
    let left = 0,
      tail = 0;
    while (left < Math.min(previous.length, next.length) && previous[left] === next[left]) left++;
    while (
      tail < Math.min(previous.length, next.length) - left &&
      previous[previous.length - 1 - tail] === next[next.length - 1 - tail]
    )
      tail++;
    const before = frequencies(old),
      after = frequencies(parts);
    const oldByStart = new Map(old.map((s, i) => [s.start, i]));
    const retained = new Set<Section>();
    let available = 128;
    const sections: Section[] = parts.map((s, index) => {
      const shift = s.end <= left ? 0 : s.start >= next.length - tail ? delta : undefined;
      const priorIndex = shift === undefined ? undefined : oldByStart.get(s.start - shift);
      const prior = priorIndex === undefined ? undefined : old[priorIndex];
      const sameContext =
        priorIndex !== undefined &&
        contextCue(old[priorIndex - 1]) === contextCue(parts[index - 1]) &&
        contextCue(old[priorIndex + 1]) === contextCue(parts[index + 1]);
      if (
        prior &&
        sameContext &&
        shift !== undefined &&
        prior.text === s.text &&
        before.get(s.text) === after.get(s.text) &&
        prior.items.length <= available
      ) {
        retained.add(prior);
        available -= prior.items.length;
        return {
          ...s,
          items: prior.items.map((item) => ({
            ...item,
            candidate: {
              ...item.candidate,
              start: item.candidate.start + shift,
              end: item.candidate.end + shift,
            },
          })),
          noPromise: prior.noPromise.map((r) => ({ start: r.start + shift, end: r.end + shift })),
        };
      }
      const items = suggestSentence(s, this.card, this.scope)
        .slice(0, available)
        .map((c) => this.item(c));
      available -= items.length;
      return { ...s, items, noPromise: [] };
    });
    this.draft = next;
    this.sections = sections;
    return old
      .filter((s) => !retained.has(s))
      .reduce(
        (n, s) => n + s.noPromise.length + s.items.filter((i) => i.decision !== "pending").length,
        0,
      );
  }
  private item(candidate: Candidate): Item {
    return {
      candidate: { ...candidate, id: `review-${++this.sequence}`, review: "suggested" },
      decision: "pending",
    };
  }
  get items() {
    return this.sections.flatMap((s) => s.items);
  }
  request(): Request {
    return {
      schemaVersion: 1,
      draft: this.draft,
      asOf: this.asOf,
      scope: this.scope,
      card: this.card,
      candidates: this.items
        .filter((i) => i.decision !== "dismissed")
        .map((i) => ({
          ...i.candidate,
          review: i.decision === "confirmed" ? "reviewed" : "suggested",
        })),
    };
  }
  report() {
    return check(this.request());
  }
  exportReview() {
    const request = this.request();
    return {
      format: "promisecheck-review-v1",
      report: check(request),
      request,
      reviewedNoPromise: this.sections.flatMap((s) =>
        s.noPromise.map((r) => ({ ...r, text: this.draft.slice(r.start, r.end) })),
      ),
      dismissed: this.items.filter((i) => i.decision === "dismissed").map((i) => i.candidate),
    };
  }
  setDecision(item: Item, decision: Item["decision"]) {
    if (decision === "confirmed" && !literal(this.draft, item.candidate))
      throw new Error("Correct the phrase before confirming it.");
    item.decision = decision;
    if (decision !== "dismissed") {
      const s = this.sections.find((s) => s.items.includes(item));
      if (s)
        s.noPromise = s.noPromise.filter(
          (r) => r.end <= item.candidate.start || r.start >= item.candidate.end,
        );
    }
  }
  markSelection(start: number, end: number) {
    const section = this.sections.find((s) => s.start <= start && s.end >= end);
    const text = this.draft.slice(start, end);
    if (!section || !text.trim() || !literal(this.draft, { start, end, text }))
      throw new Error("Select text within one sentence first.");
    if (
      section.items.some(
        (i) => i.decision !== "dismissed" && i.candidate.start < end && i.candidate.end > start,
      )
    )
      throw new Error("Resolve overlapping claim suggestions before marking text as no promise.");
    if (!section.noPromise.some((r) => r.start <= start && r.end >= end))
      section.noPromise.push({ start, end });
  }
  selectClaim(start: number, end: number) {
    const s = this.sections.find((s) => s.start <= start && s.end >= end);
    if (!s || this.items.length >= 128)
      throw new Error("Select words within one sentence. A review can hold 128 candidates.");
    const text = this.draft.slice(start, end);
    const c: Candidate = {
      id: "new",
      start,
      end,
      text,
      review: "suggested",
      scope: this.scope,
      type: "delivery",
      subject: "",
      value: text.length <= 256 ? text : "",
      force: "ambiguous",
      conditions: [],
    };
    if (!text.trim() || text.length > 8192 || !literal(this.draft, c))
      throw new Error("Choose a nonempty phrase within one sentence.");
    return { section: s, item: this.item(c) };
  }
  saveSuggestion(section: Section, item: Item, candidate: Candidate) {
    if (
      candidate.start < section.start ||
      candidate.end > section.end ||
      !literal(this.draft, candidate)
    )
      throw new Error("Select whole characters within this sentence.");
    if (!section.items.includes(item)) section.items.push(item);
    item.candidate = candidate;
    this.setDecision(item, "pending");
  }
  importSuggestions(raw: unknown) {
    const parsed = requestSchema.safeParse(raw);
    if (!parsed.success || parsed.data.draft !== this.draft)
      throw new Error("Suggestions must refer to this exact draft.");
    const known = new Set(this.items.map((i) => interpretationKey(i.candidate)));
    const additions: { section: Section; candidate: Candidate }[] = [];
    for (const candidate of parsed.data.candidates) {
      const section = this.sections.find(
        (s) => s.start <= candidate.start && candidate.end <= s.end,
      );
      if (!section || !literal(this.draft, candidate))
        throw new Error("A proposed span does not match a single sentence in this draft.");
      const key = interpretationKey(candidate);
      if (known.has(key)) continue;
      known.add(key);
      additions.push({ section, candidate });
    }
    if (this.items.length + additions.length > 128)
      throw new Error("The combined request exceeds 128 candidates.");
    for (const { section, candidate } of additions) {
      const item = this.item(candidate);
      section.items.push(item);
      this.setDecision(item, "pending");
    }
    return additions.length;
  }
}
export function remaining(s: Section) {
  const ranges = [
    ...s.items.filter((i) => i.decision === "confirmed").map((i) => pair(i.candidate)),
    ...s.noPromise,
  ];
  const gaps = uncovered(
    s.text,
    ranges.map((r) => ({ start: r.start - s.start, end: r.end - s.start })),
  );
  return gaps
    .filter((g) => {
      if (!/[\p{L}\p{N}\p{S}]/u.test(g.text)) return false;
      return !(g.text.trim().toLowerCase() === "and" && g.start > 0 && g.end < s.text.length);
    })
    .map((g) => ({ start: s.start + g.start, end: s.start + g.end, text: g.text }));
}
export function markNoPromise(s: Section) {
  if (s.items.some((i) => i.decision === "pending"))
    throw new Error("Confirm or dismiss the pending suggestions in this sentence first.");
  s.noPromise.push(...remaining(s).map(pair));
}
