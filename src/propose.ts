import { requestSchema, sameScope, MAX_BYTES } from "./schema.js";
import type { Approval, Candidate, Request, Scope } from "./schema.js";
import { splitLines } from "./spans.js";
import type { Range } from "./spans.js";

export type Sentence = Range & { text: string };
export type Card = Request["card"];
export type Kind = NonNullable<Candidate["type"]>;
const breaker = new Intl.Segmenter("en", { granularity: "sentence" });

export function sentences(draft: string): Sentence[] {
  const result: Sentence[] = [];
  for (const line of splitLines(draft)) {
    for (const part of breaker.segment(line.text)) {
      const text = part.segment.trim();
      if (!text) continue;
      const start = line.start + part.index + part.segment.indexOf(text);
      result.push({ start, end: start + text.length, text });
    }
  }
  return result;
}

const patterns: [Kind, RegExp][] = [
  [
    "date",
    /\b(?:\d{4}-\d{2}-\d{2}|(?:next |this )?(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)|tomorrow|today|next (?:week|month|quarter)|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2})\b/giu,
  ],
  [
    "delivery",
    /\b(?:\d+(?:\.\d+)?|one|two|three|four|five|six|ten|twelve)\s+(?:(?:business|working|review|training|design|editing|coaching)\s+)?(?:days?|hours?|weeks?|copies|sets?|units?|seats?|sessions?|rounds?|revisions?|swatches|samples?|metres?|pages?)\b/giu,
  ],
  [
    "feature",
    /\b(?:single sign[- ]on|SSO|audit (?:logs?|trails?)|(?:CSV|PDF|XML) exports?|bulk import|tracking|(?:rush|free|overnight) shipping|(?:weekend|priority) support|gift wrapping)\b/giu,
  ],
];
type Anchor = Range & { type: Kind; value: string; row?: Approval | undefined };
function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function subjectKey(text: string) {
  return (
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 250) || "unspecified"
  );
}
function strength(text: string): Candidate["force"] {
  if (/\b(?:guarantee[ds]?|promise[ds]?|definitely|without fail)\b/i.test(text)) return "guarantee";
  if (/\b(?:target(?:ing)?|aim(?:ing)?|hope|plan(?:ning)?|pencill?ed|expect)\b/i.test(text))
    return "target";
  if (
    /\b(?:will|include[ds]?|ships?|covers?|comes with|can (?:ship|deliver|have))\b|[’']ll\b/i.test(
      text,
    )
  )
    return "commitment";
  return "ambiguous";
}
export function suggestSentence(sentence: Sentence, card: Card, scope: Scope): Candidate[] {
  const quotedHistory =
    /\b(?:old|previous|last [\p{L}’'-]+|earlier|rejected)\s+(?:draft|quote|transcript|wording|proposal)\s*:\s*(?:“[^”]*(?:”|$)|"[^"]*(?:"|$))/giu;
  const portions: Candidate[] = [];
  let cursor = 0;
  const append = (left: number, right: number) => {
    const raw = sentence.text.slice(left, right);
    const fragment = raw.replace(/^[\s,;:—]+(?:but\s+|instead\s+)?/iu, "").trimEnd();
    if (!fragment) return;
    const start = sentence.start + left + raw.indexOf(fragment);
    portions.push(
      ...suggestFragment({ text: fragment, start, end: start + fragment.length }, card, scope),
    );
  };
  for (const match of sentence.text.matchAll(quotedHistory)) {
    append(cursor, match.index);
    cursor = match.index + match[0].length;
  }
  append(cursor, sentence.text.length);
  return portions;
}
function suggestFragment(sentence: Sentence, card: Card, scope: Scope): Candidate[] {
  const text = sentence.text;
  if (
    text.length > 8192 ||
    /\?["”']?$/.test(text) ||
    /\b(?:withdrawn|declined|not included|no longer|there is no|cannot promise)\b/i.test(text)
  )
    return [];
  const scoped = card.approvals.filter((row) => sameScope(row.scope, scope));
  const anchors: Anchor[] = [];
  function collect(type: Kind, pattern: RegExp, row?: Approval) {
    for (const m of text.matchAll(pattern)) {
      const value = m[0];
      if (value.length > 256 || anchors.length >= 512) break;
      const start = m.index,
        end = start + value.length;
      anchors.push({ start, end, type, value, row });
    }
  }
  for (const row of scoped) {
    if (row.value?.trim() && row.type)
      collect(
        row.type,
        new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(row.value)}(?![\\p{L}\\p{N}])`, "giu"),
        row,
      );
  }
  for (const [type, pattern] of patterns) collect(type, pattern);
  // These frames locate the noun that is being offered, including names absent from the card.
  // A literal card value or specific quantity already inside the phrase takes priority.
  function phrase(type: Kind, expression: RegExp) {
    for (const m of text.matchAll(expression)) {
      const captured = m[1];
      if (!captured || m.index === undefined) continue;
      const base = m.index + m[0].indexOf(captured);
      for (const part of captured.matchAll(/[^,]+?(?=\s+and\s+|\s+plus\s+|,|$)/giu)) {
        const value = part[0].replace(/^\s*(?:(?:and|plus)\s+)?(?:(?:a|an|the)\s+)?/iu, "").trim();
        if (!value || value.length > 100 || anchors.length >= 512) continue;
        const start = base + part.index + part[0].lastIndexOf(value),
          end = start + value.length;
        if (!anchors.some((a) => a.start < end && a.end > start))
          anchors.push({ type, value, start, end });
      }
    }
  }
  phrase("feature", /^(?:an? |the )?([\p{L}][\p{L} '-]{0,70}?)\s+comes? with (?:every|each)\b/giu);
  phrase(
    "delivery",
    /\bcount on\s+(.{2,90}?)(?=\s+(?:in every|in each|with each|for the|by)\b|[.!?;,]|$)/giu,
  );
  phrase("delivery", /^(?:an? |the )?([\p{L}][\p{L} '-]{1,70}?)\s+(?:is|are) yours\b/giu);
  phrase(
    "feature",
    /\b(?:throw in|include at no charge)\s+(.{2,90}?)(?=\s+(?:at no charge|with each)\b|[.!?;,]|$)/giu,
  );
  phrase(
    "date",
    /\b(?:pencill?ed in for|scheduled for|due by|no later than|ahead of|by the end of)\s+(?:the )?(.{2,70}?)(?=\s+(?:if|provided|subject to|and we)\b|[.!?;,]|$)/giu,
  );
  if (!anchors.length) {
    const type = /\b(?:send|deliver|ship)\b/i.test(text) ? "delivery" : "feature";
    phrase(
      type,
      /\b(?:includes?|comes with|will (?:provide|send|deliver|ship))\s+([^.!?;\n]{2,100})/giu,
    );
    if (!anchors.length) phrase("feature", /^(.{2,90}?)\s+(?:is|are)\s+included\b/giu);
  }
  // Prefer the longest literal at one position and same-scope card vocabulary on ties.
  anchors.sort((a, b) => a.start - b.start || b.end - a.end || Number(!!b.row) - Number(!!a.row));
  const chosen: Anchor[] = [];
  for (const a of anchors) if (a.start >= (chosen.at(-1)?.end ?? 0)) chosen.push(a);
  return chosen.map((a, i) => {
    const peers = scoped.filter((row) => row.type === a.type);
    const matches = peers.filter((row) => row.value?.toLowerCase() === a.value.toLowerCase());
    const row = matches.length === 1 ? matches[0] : undefined;
    const subjects = new Set(
      (matches.length ? matches : a.type === "feature" ? [] : peers).map((r) => r.subject),
    );
    const subject = subjects.size === 1 ? [...subjects][0] : undefined;
    let start = i === 0 ? sentence.start : sentence.start + a.start;
    let end = chosen.length === 1 ? sentence.end : sentence.start + a.end;
    // A single recognized value cannot account for an unrelated coordinated clause.
    if (chosen.length === 1 && text !== row?.quote) {
      const boundaries = /;\s*|,?\s+\b(?:and|but|plus|while)\b\s+/giu;
      for (const boundary of text.matchAll(boundaries)) {
        const next = boundary.index + boundary[0].length;
        if (next <= a.start) start = sentence.start + next;
        if (boundary.index >= a.end) {
          end = sentence.start + boundary.index;
          break;
        }
      }
    }
    const literal = text.slice(start - sentence.start, end - sentence.start);
    const namedConditions = (row?.conditions ?? []).filter(
      (term) => term && literal.includes(term),
    );
    const clause =
      /\b(?:subject to|provided that|only if|conditional on|pending)\s+[^.!?;]+/iu.exec(
        literal,
      )?.[0];
    if (clause && !namedConditions.some((term) => clause.includes(term)))
      namedConditions.push(clause.trim());
    return {
      id: `p-${start}-${end}`,
      start,
      end,
      text: literal,
      review: "suggested",
      scope,
      type: a.type,
      subject: subject || subjectKey(a.value),
      value: a.value,
      force: text === row?.quote ? row.force : strength(text),
      calendarDate: a.type === "date" ? row?.calendarDate : undefined,
      conditions: namedConditions,
    };
  });
}
export function propose(draft: string, card: Card, scope: Scope): Candidate[] {
  const candidates: Candidate[] = [];
  for (const sentence of sentences(draft)) {
    candidates.push(...suggestSentence(sentence, card, scope).slice(0, 128 - candidates.length));
    if (candidates.length >= 128) break;
  }
  return candidates;
}
export function proposalRequest(raw: unknown): Request {
  if (
    !raw ||
    typeof raw !== "object" ||
    Array.isArray(raw) ||
    new TextEncoder().encode(JSON.stringify(raw)).length > MAX_BYTES
  )
    throw new Error("Supply a v1 request with a draft, scope and card.");
  const parsed = requestSchema.safeParse({ ...raw, candidates: [] });
  if (!parsed.success) throw new Error("Invalid request. Check the v1 draft and card fields.");
  const input = parsed.data;
  return { ...input, candidates: propose(input.draft, input.card, input.scope) };
}
