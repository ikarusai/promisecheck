# Synthetic benchmark

For detection from unlabelled text, see the separate [25-draft extraction benchmark](raw/README.md).

These 56 cases contain 57 submitted candidates and 59 annotated commitments. They pair small, single-change cases with messier draft fragments, forwarded decisions, Unicode punctuation, two-customer scope changes and deliberately incomplete reviews. Some cases differ in only one field to isolate the effect of a revision, scope, condition or explicit replacement.

Each line of [the blind input set](inputs.jsonl) contains an opaque case ID and the complete request. [The separate answer key](gold.json) records independently authored expected statuses, evidence tuples, reviewed intervals, exact uncovered intervals and commitment spans. The expected findings were defined independently of the checker and are never generated from its output. The flagship additionally checks the narrower suggestion and the reason for the dropped condition.

## Results on December 12, 2026

| Measure | PromiseCheck | Local plain prompt |
| --- | ---: | ---: |
| Complete cases matching all scored fields | 56/56 | 0/56 |
| Correct candidate statuses | 57/57 | 16/57 |
| Exact citation sets | 57/57 | 1/57 |
| Correctly supported gold positives | 12/12 | 12/12 |
| False `supported-by-card` findings, including extras | 0 | 38 |
| Extra findings / missing expected findings | 0 / 0 | 2 / 0 |
| Cases with the exact uncovered intervals | 56/56 | 25/56 |
| Gold commitments without a valid reviewed finding | 8/59 | 8/59 |
| Missed commitments wholly inside a reported gap | 8/8 | 1/8 |

In the flagship case the local model labeled both the guarantee and SSO supported. The executable returned `conditional` for Friday and `changed/new` for SSO.

A finding earns citation credit only when its complete multiset of approval ID, source ID, locator and verbatim quote matches. Missing evidence has explicit nulls. Even a correct status with an invented locator fails that metric. The executable tests also check full source excerpts, source and approval revisions, the literal draft slice and quote offsets.

The commitment denominator includes promised text with missing, duplicate, fabricated or suggested-only candidates. A commitment counts as reviewed only if an accurately reported, human-reviewed candidate span covers it. A gap earns credit for a miss only if it covers that entire commitment. The eight misses demonstrate the dependency on human coverage. Fully disclosing the missed text is possible without extracting or interpreting a promise inside it.

## Method and reproduction

The plain-prompt baseline used Ollama 0.40.22 and `qwen2.5:7b`, Q4_K_M, digest `845dbda0ea48ed749caafd9e6037047aa19acfcfd82e704d7ca97d631a0b697e`. The runner sent one fresh, tool-free chat request per case, with the same [instruction prompt](plain-prompt.md) and exactly the same input object consumed by the checker. JSON output mode was enabled. Temperature was 0, seed 41, context 8192, maximum output 750 tokens. The model received no previous turns, gold labels, scenario names or checker output. All 56 responses parsed as JSON. [Raw predictions](ollama-qwen25-7b.jsonl) · [Scoring implementation](../scripts/score.mjs)

These repository commands reproduce the deterministic score and score the saved model output.

```sh
npm ci
npm run build
npm run benchmark
node scripts/benchmark.mjs benchmark/ollama-qwen25-7b.jsonl
```

For a fresh model run, start a local Ollama instance with that model already installed. The opt-in runner uses the fixed loopback service and reads only the blind input file and prompt. The following run writes to a new local output file.

```sh
python3 scripts/plain-baseline.py --model qwen2.5:7b > fresh-predictions.jsonl
node scripts/benchmark.mjs fresh-predictions.jsonl
```

This is a synthetic regression suite and one recorded run of one quantized model. The checker was developed against the specification and fixtures. The comparison measures adherence to the stated rules and output contract on supplied candidates. It does not estimate workplace prevalence, open-ended extraction recall or hosted ChatGPT and Claude performance.
