import { z } from "zod";

const tag = z.string().max(256);
const passage = z.string().max(8192);
const scope = z.strictObject({ project: tag.optional(), customer: tag.optional() });
const terms = {
  scope: scope.optional(),
  type: z.enum(["date", "feature", "delivery"]).optional(),
  subject: tag.optional(),
  value: tag.optional(),
  calendarDate: tag.optional(),
  force: z.enum(["target", "commitment", "guarantee", "ambiguous"]).optional(),
  conditions: z.array(tag).max(32).optional(),
};
const source = z.strictObject({
  id: tag.optional(),
  revision: tag.optional(),
  locator: tag.optional(),
  excerpt: passage.optional(),
});
const approval = z.strictObject({
  ...terms,
  id: tag.optional(),
  revision: tag.optional(),
  authority: tag.optional(),
  review: z
    .strictObject({
      by: tag.optional(),
      revision: tag.optional(),
      meaningAndAuthority: z.enum(["confirmed", "unconfirmed"]).optional(),
    })
    .optional(),
  sourceId: tag.optional(),
  sourceRevision: tag.optional(),
  quote: passage.optional(),
  quoteStart: z.int().optional(),
  supersedes: z.array(tag).max(128).optional(),
});
const candidate = z.strictObject({
  ...terms,
  id: tag,
  start: z.int(),
  end: z.int(),
  text: passage,
  review: z.enum(["reviewed", "suggested"]),
});
export const requestSchema = z.strictObject({
  schemaVersion: z.literal(1),
  asOf: tag.optional(),
  draft: z.string().max(65_536),
  scope: scope.optional(),
  card: z.strictObject({
    id: tag.optional(),
    revision: tag.optional(),
    reviewedRevision: tag.optional(),
    reviewedOn: tag.optional(),
    validThrough: tag.optional(),
    approvals: z.array(approval).max(128),
    sources: z.array(source).max(128),
  }),
  candidates: z.array(candidate).max(128),
});
export type Request = z.infer<typeof requestSchema>;
export type Approval = z.infer<typeof approval>;
export type Candidate = z.infer<typeof candidate>;
export type Scope = z.infer<typeof scope> | undefined;
export type Source = z.infer<typeof source>;
export type Status =
  | "supported-by-card"
  | "changed/new"
  | "conditional"
  | "stale"
  | "conflict"
  | "needs-review";
export const MAX_BYTES = 512 * 1024;

export function present(value: string | undefined): value is string {
  return typeof value === "string" && value.trim().length > 0;
}
export function completeScope(value: Scope): boolean {
  return present(value?.project) && present(value?.customer);
}
export function sameScope(a: Scope, b: Scope): boolean {
  return (
    completeScope(a) && completeScope(b) && a?.project === b?.project && a?.customer === b?.customer
  );
}
