# Blind comparison across two client-update domains

The test starts with 24 new synthetic updates, 12 for an event-production crew and 12 for an analytics service. The project author froze the revised proposal rules before drafting this set. The raw inputs and independently specified answer key were then committed before either helper was scored. There was no tuning on these results. The fixture author knew the general design. The labels have no independent human adjudication. [Frozen proposer](https://github.com/ikarusai/promisecheck/commit/402d015e6bb993be57fd41c8967696e0e2ebf240) · [Sealed inputs and labels](https://github.com/ikarusai/promisecheck/commit/d097e3b6338d4ed6b9f8164f5b1f49b207580ce9)

Each input has only an ID, domain and draft. Each domain supplies one versioned approval card. Drafts include deadlines relative to an event, implied offers, multiple commitments in one sentence, withdrawn quotations, exact approved lines and ordinary questions. An approved card item can reappear in unsupported wording. [Drafts](drafts.json) · [Independent gold anchors, types and support labels](gold.json) · [Venue card](cards/venue.json) · [Analytics card](cards/analytics.json)

| Raw extraction | Previous helper | Revised helper |
| --- | ---: | ---: |
| Venue recall | 6/13 (46.2%) | 9/13 (69.2%) |
| Venue precision | 6/8 (75.0%) | 9/10 (90.0%) |
| Analytics recall | 5/12 (41.7%) | 8/12 (66.7%) |
| Analytics precision | 5/7 (71.4%) | 8/10 (80.0%) |
| Combined recall | 11/25 (44.0%) | 17/25 (68.0%) |
| Combined precision | 11/15 (73.3%) | 17/20 (85.0%) |
| Misses / extra suggestions | 14 / 4 | 8 / 3 |

| Review stage of the revised helper | Recall | Precision | Supported findings | False support |
| --- | ---: | ---: | ---: | ---: |
| Before human review, untrusted suggestions | 17/25 | 17/20 | 0 | 0 |
| Simulated confirmation of every suggestion | 17/25 | 17/20 | 6 | 0 |
| After actual human review | Unmeasured | Unmeasured | Unmeasured | Unmeasured |

Raw suggestions cannot earn support by design. Simulated confirmation exercises the evidence rules against every proposal, including the extras. It supplies no human performance or time measurement.

The eight misses were venue “doors open”, “spare headset”, “confidence monitor” and “morning after rehearsal”, and analytics “close of the billing cycle”, “anomaly digest”, “cohort filters” and “three business days”. The last phrase was proposed as a delivery quantity, while the gold labels identify the backfill deadline. It counts as both a miss and an extra. The other two extras repeated a Saturday quote and a withdrawn CSV offer.

## Reproduce the comparison

```sh
npm ci
npm run build
npm run benchmark:blind
```

The scorer uses the same one-to-one rule as the known regression set. A valid literal candidate must have the right type and its located value must contain exactly one previously uncredited gold anchor of that type. Confidence, sentence coverage or a mentioned word alone cannot earn a match. Recall divides matched promises by gold promises. Precision divides them by proposed promises. A supported extra, duplicate or matched gold negative counts as false support. The output includes counts and errors for each domain. [Shared scoring](../../scripts/extraction-score.mjs) · [Runner](../../scripts/blind-benchmark.mjs)

The saved baseline predictions came from the packaged helper at `309c10c222dc612e0440c1e64d5c3a0786ae8434`. Both proposal sets are scored using the same evidence checker. To reproduce the saved predictions from a clone containing that commit, use a new temporary directory.

```sh
study_dir=$(mktemp -d)
git show 309c10c222dc612e0440c1e64d5c3a0786ae8434:packages/promisecheck-chatgpt.zip > "$study_dir/previous.zip"
unzip -q "$study_dir/previous.zip" -d "$study_dir/previous"
node scripts/blind-benchmark.mjs --capture-baseline "$study_dir/previous/promisecheck/scripts/check.mjs" > "$study_dir/predictions.json"
cmp "$study_dir/predictions.json" benchmark/blind/baseline.json
```

The previous helper's SHA-256 is checked before it runs. The 25 earlier bindery drafts and their six known misses are used for regression testing. [Known cases](../raw/README.md)

## Scoring actual human review

If a human review is later collected for this set, give reviewers only the raw drafts, the two matching cards and the screen. For each draft, paste the exact text, load its domain card, confirm its scope and set the study date to **2027-04-07**. Resolve suggestions, select missed promises and record no-promise decisions for the remaining text. When the sentence queue is empty, choose **Download review** and keep the file privately under its draft ID. An empty queue still allows missed promises.

Use a directory containing only those 24 synthetic exports. The scorer requires one complete export per distinct draft, checks the date, scope, card, spans and sentence decisions, and recomputes findings from the recorded inputs. It reports actual after-review recall, precision and false support separately. Without these records it returns `afterHumanReview: null`. The three-person pilot uses separate tasks to compare flags and elapsed time.

```sh
npm run benchmark:blind -- --reviews /path/to/completed-synthetic-reviews/*.json
```
