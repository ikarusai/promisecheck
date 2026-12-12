# Preparing a request

Start with the synthetic `examples/flagship.json`. The machine-readable contract is `request-v1.json` beside this guide in a skill bundle, or [the schema in the repository](https://github.com/ikarusai/promisecheck/blob/main/schema/request-v1.json). UTF-8 JSON goes in, a report comes out. Each run stands alone.

## Draft and candidate review

| Field | What the reviewer supplies |
| --- | --- |
| `schemaVersion`, `asOf` | Use version `1` and the real review date as an ISO calendar day. Historical reproduction uses the original check date. |
| `draft`, `scope` | Exact text, project and customer. Exact scope identifiers are case-sensitive. |
| `candidates[]` | One record for each proposed atomic promise. Give each a unique `id`, `start`, `end`, literal `text` and `review`. Mark a suggestion `suggested`. Only a human review of the span and its interpretation warrants `reviewed`. |
| Terms on each candidate and approval | Supply its own `scope`, `type` (`date`, `feature`, `delivery`), stable `subject` key, literal `value`, `force` (`target`, `commitment`, `guarantee`, `ambiguous`) and array of literal `conditions`. An empty array records that the reviewer found none. |

For a date, supply the reviewed ISO `calendarDate` on the candidate and approval whenever the literal value is relative or informal. An ISO value is its own anchor. The same word “Friday” can refer to different weeks. The checker does not guess a calendar day or time zone.

Offsets are zero-based JavaScript UTF-16 code units. The end is exclusive. Use the unchanged text, including CRLF and emoji. For example, in “🧵 Friday” the F starts at offset 3. A proposal with fabricated offsets, a split surrogate or a duplicate ID earns no coverage. Missing entire candidates are possible even when all supplied candidates were reviewed.

## Preparing the approval card

| Field | What the card custodian records |
| --- | --- |
| `card.id`, `revision`, `reviewedRevision` | Identify this snapshot and the revision actually reviewed. An edit requires a new revision and review. |
| `reviewedOn`, `validThrough` | Inclusive validity interval. Supply calendar days that really exist. Confirm that the snapshot still represents the current decisions. |
| `card.sources[]` | A unique source `id`, current `revision`, human-readable `locator` and exact supplied `excerpt`. A locator can name a document and section. The checker treats it as text. |
| `card.approvals[]` | Give each decision its own immutable `id`, `revision`, scoped terms, recorded `authority`, `sourceId`, `sourceRevision`, `quote` and `supersedes` array. |
| `quote`, optional `quoteStart` | Select verbatim wording explicitly reviewed for customer use, including value and qualifications. The quote must occur inside the supplied excerpt. Supply its UTF-16 start when the same words occur several times. |
| `review` on each decision | Record `by`, the exact decision `revision` and `meaningAndAuthority: confirmed` only after a human verifies the source in context, the terms, authority, scope, customer-facing wording and any replacement decision. Use `unconfirmed` when pending. |
| `supersedes` | List the IDs of decisions this one explicitly replaces. A fresh decision gets a fresh ID. Keep cited predecessors and their evidence in the card. Use a distinct source ID for a historical snapshot when retaining multiple source revisions. |

Scope, revision and other evidence fields may be absent from structurally valid input so the checker can identify the missing evidence. Supply explicit arrays, including empty ones when reviewed. An unknown input field, unsupported schema version or structurally malformed request produces a validation error. The CLI accepts up to 512 KiB per request. The schema specifies the field and collection limits.

## Reading the report

Each finding carries its claimed offsets, the actual literal slice when in bounds, complete numbered draft lines, exact source excerpt and quote offsets when verified, status, reason and advice. A null quote means no exact quotation could be established. A repeated quote can be present while its position is unknown. The report distinguishes the recorded quote from the actual match. Missing or ambiguous source evidence produces a clarification.

| Status | Meaning |
| --- | --- |
| `supported-by-card` | An entire physical line matches the current, scoped, explicitly attested customer wording and terms exactly. |
| `changed/new` | The reviewed candidate changes scope, value or force, or introduces a new subject. |
| `conditional` | An active approval carries an unresolved qualification. The reason records dropped terms and any change of force. Retain the qualification pending an explicitly revised approval. |
| `stale` | The as-of date, card, approval or source revision is out of date, or the draft repeats explicitly retired wording. |
| `conflict` | Multiple active decisions for the same scoped subject disagree on terms or wording. Source order and timestamps grant no priority. |
| `needs-review` | Evidence, authority, scope, span, review decision, wording or replacement history is incomplete or ambiguous. |

Review coverage measures the union of validated human-reviewed spans. It includes spans with adverse findings and counts overlaps once. Every remaining range, including punctuation, is returned verbatim. Zero candidates produces an explicit unknown. Every report requires human review.
