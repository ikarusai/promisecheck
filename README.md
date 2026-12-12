# PromiseCheck

PromiseCheck checks customer-facing draft promises against a versioned approval card. For each reviewed claim, it shows the exact draft line, the approval excerpt and locator, a status, and wording or a question for the reviewer. Every report also shows the text the reviewer missed.

## Try the local screen in 30 seconds

Download and extract the ZIP below, double-click `promisecheck/review.html` in a recent browser, then click **Try sample**. The screen runs entirely in that one HTML file. In a fresh checkout, open `packages/promisecheck-review.html` directly. [Download the ZIP with the review screen](packages/promisecheck-chatgpt.zip?raw=true)

The sample loads a two-line update and its reusable approval card. Read the highlighted phrases in “We guarantee Friday and SSO.” Click **Confirm** on each to see its evidence.

| Draft phrase | Finding | What to do |
| --- | --- | --- |
| We guarantee Friday | Conditional | The card targets Friday, subject to QA. Review that narrower wording. |
| SSO | Changed or new | Ask for a scoped SSO approval. |

Mark the greeting **Reviewed, no promise in remaining text**. Expand **Exact coverage record** to see the literal gaps. Change Friday to Monday and both interpretations in the edited sentence reopen. Even 100% reviewed text can contain a missed promise. **Download review** preserves that distinction alongside the findings.

## Review your own draft

Paste an update, choose **Load card**, and verify the project, customer and review date. The decision owner prepares the card once. Reviewers reuse it across drafts. A new draft can keep the loaded card. The screen proposes phrases and calculates offsets. **Correct** edits the selected words or their meaning, **Dismiss** sets aside a suggestion, and **Add selected claim** records a promise the proposer missed. Sessions stay in the tab until it is closed or reloaded. [Input and card guide](docs/input.md)

For the CLI demo, run `python3 scripts/package.py demo` in a fresh checkout with Node 22+ and Python 3. It runs the example from an extracted release helper. In the extracted skill, these commands run the checker and the optional raw proposer.

```sh
node scripts/check.mjs < examples/flagship.json
node scripts/check.mjs --suggest < raw-request.json
node scripts/check.mjs --json < reviewed-request.json
```

The six finding statuses are `supported-by-card`, `changed/new`, `conditional`, `stale`, `conflict` and `needs-review`. Support requires an exact whole-line match to current attested wording. Competing approvals require explicit supersession. The CLI exits 0 after generating any review report and 2 for invalid input or invocation.

## Chat and local tools

| Use | Download or guide |
| --- | --- |
| Claude custom skill | [Claude ZIP](packages/promisecheck-claude.zip?raw=true) |
| Eligible ChatGPT workspace skill | [ChatGPT ZIP](packages/promisecheck-chatgpt.zip?raw=true) |
| Personal ChatGPT or unavailable execution | [Paste-in instructions and local commands](docs/paste-in.md) |
| Local stdio MCP client | [Setup and smoke test](docs/hosts.md#local-mcp) |

The CLI, both packaged helpers and the local MCP tool use the same TypeScript checker. The ZIP helpers ran in isolated directories. Hosted upload, activation and execution have separate verification status. [Host documentation and packaging](docs/hosts.md) · [Verification record](docs/verification.md)

## Benchmark

On **24 held-out drafts** from event production and analytics services, the revised proposer found 17 of 25 promises (68% recall) and 17 of its 20 suggestions matched (85% precision). The previous helper found 11 of 25 with 11 matches in 15 suggestions. Eight promises were missed by the revised rules. There was zero false support before review and under simulated confirmation. Actual post-human-review outcomes are unmeasured. [Blind inputs, errors and method](benchmark/blind/README.md)

The six misses from the original 25-draft extraction benchmark are now explicit regression tests. The revised rules match all 28 annotations on that known set. [Regression results and original scores](benchmark/raw/README.md)

On the earlier supplied-candidate set, the checker matched 57 of 57 expected findings and citation sets. **Eight of 59 annotated commitments had no valid reviewed finding.** The checker reported gaps containing all eight. It did not identify those promises from the draft. [Original benchmark and plain-prompt comparison](benchmark/README.md)

## Three-person reviewer pilot

The screen includes four timed synthetic updates per reviewer, split between usual and assisted review. The scorer compares risks explicitly flagged, false flags and elapsed time for each person. The kit is ready to run. Human outcomes and review time are unmeasured. [Participant instructions and scoring](pilot/README.md)

## Development

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run benchmark
npm run benchmark:raw
npm run benchmark:blind
npm run mcp:smoke
npm run package
npm run package:check
npx playwright install chromium --only-shell
npm run test:screen
```

The checker has no inbox, email, CRM, telemetry or automatic action. It reads the submitted material in memory and writes the report to stdout. For workplace content, use employer-approved tools and handling. The reviewer remains responsible for the communication. [Threat model and limitations](docs/limitations.md) · [MIT license](LICENSE)
