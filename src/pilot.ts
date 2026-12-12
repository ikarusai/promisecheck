import type { Range } from "./spans.js";
export type Arm = "usual" | "assisted";
export type Participant = "P1" | "P2" | "P3";
export type Assignment = { task: string; arm: Arm };
export type Trial = Assignment & { elapsedMs: number; marks: Range[]; interrupted: boolean };
export const rawTimingVersion = "raw-timing-1";
export function rawAssignments(ids: string[], participant: Participant): Assignment[] {
  const slot = ["P1", "P2", "P3"].indexOf(participant);
  return ids.filter((_, i) => i % 3 === slot).map((task) => ({ task, arm: "assisted" }));
}
export const pilotVersion = "review-pilot-1";
const a = (task: string, arm: Arm): Assignment => ({ task, arm });
export const assignments: Record<Participant, Assignment[]> = {
  P1: [a("A1", "usual"), a("B1", "assisted"), a("A2", "assisted"), a("B2", "usual")],
  P2: [a("A1", "assisted"), a("B1", "usual"), a("A2", "usual"), a("B2", "assisted")],
  P3: [a("B2", "assisted"), a("A2", "usual"), a("B1", "usual"), a("A1", "assisted")],
};
export function recordMark(marks: Range[], draft: string, start: number, end: number) {
  if (
    !Number.isInteger(start) ||
    !Number.isInteger(end) ||
    start < 0 ||
    start >= end ||
    end > draft.length ||
    !draft.slice(start, end).trim()
  )
    throw new Error("Select the words that make one specific risky promise.");
  if (marks.some((m) => m.start === start && m.end === end))
    throw new Error("That phrase is already flagged.");
  marks.push({ start, end });
}
