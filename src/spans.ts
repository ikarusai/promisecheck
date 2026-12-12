import type { Candidate } from "./schema.js";

export type Range = { start: number; end: number };
export type Line = Range & { number: number; text: string };

export function splitLines(draft: string): Line[] {
  const lines: Line[] = [];
  let start = 0;
  for (const match of draft.matchAll(/\r\n|[\n\r\u2028\u2029]/gu)) {
    const end = match.index;
    lines.push({ number: lines.length + 1, start, end, text: draft.slice(start, end) });
    start = end + match[0].length;
  }
  lines.push({ number: lines.length + 1, start, end: draft.length, text: draft.slice(start) });
  return lines;
}

function splitsSurrogate(text: string, offset: number): boolean {
  const before = text.charCodeAt(offset - 1);
  const after = text.charCodeAt(offset);
  return before >= 0xd800 && before <= 0xdbff && after >= 0xdc00 && after <= 0xdfff;
}
export function literal(draft: string, c: Pick<Candidate, "start" | "end" | "text">): boolean {
  return (
    c.start >= 0 &&
    c.end > c.start &&
    c.end <= draft.length &&
    !splitsSurrogate(draft, c.start) &&
    !splitsSurrogate(draft, c.end) &&
    draft.slice(c.start, c.end) === c.text
  );
}
export function uncovered(draft: string, reviewed: Range[]) {
  const gaps = [];
  let cursor = 0;
  for (const span of [...reviewed].sort((a, b) => a.start - b.start)) {
    if (span.start > cursor)
      gaps.push({ start: cursor, end: span.start, text: draft.slice(cursor, span.start) });
    cursor = Math.max(cursor, span.end);
  }
  if (cursor < draft.length)
    gaps.push({ start: cursor, end: draft.length, text: draft.slice(cursor) });
  return gaps;
}
