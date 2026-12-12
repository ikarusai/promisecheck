# Finding promises in raw drafts

The first benchmark started with supplied candidate spans. Its checker matched 57 of 57 expected findings. Eight of 59 annotated commitments had no valid reviewed finding. Those eight lay inside disclosed coverage gaps. The checker did not identify the promises inside those gaps. [Original benchmark and predictions](../README.md)

This second benchmark starts from 25 fresh synthetic client updates. The proposer sees only the draft, customer/project scope and a shared versioned card. The input file contains only an opaque ID and raw text per draft. The independent answer key records each promise’s literal anchor, type and whether the full line is eligible for support. Gold spans and outcomes are never fed to the proposer. [Raw drafts](drafts.json) · [Approval card](card.json) · [Answer key](gold.json)

## Known regression set

The results below were measured on the previous proposer at `309c10c`. Its six misses now have specific regression tests. The revised proposer locates 28/28, with 28 matching suggestions and zero extras on these known inputs. Before review there are zero supported findings. Simulating all confirmations produces four supported findings and zero false support. Actual human review is unmeasured. Use the separate held-out comparison for the measured change in recall. [Two-domain comparison](../blind/README.md)

## Original results at 309c10c

| Measure | Result |
| --- | ---: |
| Gold promises | 28 |
| Suggestions | 24 |
| Correctly located promises | 22 of 28 (78.6% recall) |
| Suggestions matching a promise | 22 of 24 (91.7% precision) |
| Missed promises / extra suggestions | 6 / 2 |
| Suggestions that received support before review | 0 |
| False support after simulated confirmation of all 24 suggestions | 0 |
| Correctly supported suggestions after simulated confirmation | 4 |
| Human review time | Unmeasured |

The misses were **Embossing** (D14), **spare roll** (D15), **two review rounds** (D18), **first frost** (D21), **second reviewer** (D24) and **dust jacket** (D25). D14 proposed “every cover” as the object. D16 proposed “Tuesday” inside a withdrawn quotation. A reviewer can select a missed phrase directly in the draft.

## Run the current regression benchmark

```sh
npm ci
npm run build
npm run benchmark:raw
```

For each candidate, the scorer checks the literal UTF-16 slice, locates its proposed value, and requires the right type and exactly one previously unmatched gold anchor inside that value. Highlighting a sentence with multiple promises earns at most one match per candidate. Unmatched proposals count as extras. The second pass deliberately marks every suggestion reviewed to stress-test the evidence checker against the gold support labels. This pass is a simulation. The screen requires a reviewer’s explicit confirmation. [Scorer](../../scripts/raw-benchmark.mjs)

The command also prints median machine time for generating suggestions on that run. Human review timing requires reading, decisions and flags. The pilot includes a separate timed mode that assigns all 25 drafts across three reviewers and calculates median uninterrupted human time from their downloads. No human timings or host-model detection scores are available for this set. The synthetic examples share one English-language domain and card. [Self-run timing instructions](../../pilot/README.md#optional-timing-for-the-25-raw-drafts)
