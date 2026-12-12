# PromiseCheck

PromiseCheck checks customer-facing draft promises against a versioned approval card. For each reviewed claim, it shows the exact draft line, the approval excerpt and locator, a status, and wording or a question for the reviewer. Every report also shows the text the reviewer missed.

## 30-second demo

Run the demo with Node.js 22+ and Python 3.

```sh
git clone https://github.com/ikarusai/promisecheck.git
cd promisecheck
python3 scripts/package.py demo
```

The demo runs an extracted release helper against the bundled synthetic example. It needs no dependency install, remote account or API key. After download it runs offline.

**Draft** “We guarantee Friday and SSO.”

**Approval** “Targeting Friday, subject to QA” — Decision book §1, source v1.

| Draft span | Result | Next step |
| --- | --- | --- |
| “We guarantee Friday” | `conditional` | Review the narrower wording “Targeting Friday, subject to QA”. |
| “SSO” | `changed/new` | Ask for a scoped SSO approval. |

Both candidate spans received human review. They cover 22 of 28 UTF-16 units. The report explicitly shows the gaps “ and ” and “.”. Whole-draft clearance is never an output.

## Use your own card

Download and extract either skill bundle. The following commands read a request on standard input from its `promisecheck/` directory.

```sh
node scripts/check.mjs < examples/flagship.json
node scripts/check.mjs --json < request.json
```

Start with the [synthetic request](examples/flagship.json). A reviewer supplies literal spans and scoped terms. A card custodian records the actual authority, current revision, conditions, verbatim customer-facing wording, source excerpt and explicit replacements. A model may suggest spans for a human to confirm. [Input guide](docs/input.md) · [JSON Schema](schema/request-v1.json)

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

On 56 synthetic cases, PromiseCheck matched all 57 expected findings and citation sets, with zero false `supported-by-card` results. Eight of 59 annotated commitments lacked a valid human-reviewed span. All eight fell within explicitly reported gaps. These fixtures test the review rules and coverage accounting. [Benchmark method, plain-prompt comparison and raw predictions](benchmark/README.md)

## Development

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run benchmark
npm run mcp:smoke
npm run package
npm run package:check
```

The checker has no inbox, email, CRM, telemetry or automatic action. It reads the submitted material in memory and writes the report to stdout. For workplace content, use employer-approved tools and handling. The reviewer remains responsible for the communication. [Threat model and limitations](docs/limitations.md) · [MIT license](LICENSE)
