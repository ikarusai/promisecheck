# Verification record

## Reviewer readiness revision

On December 12, 2026, `npm ci`, `npm run lint`, `npm run typecheck` and all **97** automated tests passed. The offline browser test opened the packaged HTML, verified the explanation on the initial screen and downloaded a complete, positive 31/31-character review. Its promise-discovery status was still `unverified`. The pilot export retained an explicitly marked interruption and the clock continued running. `npm run mcp:smoke`, `npm run demo`, `npm run package` and `npm run package:check` passed. The extracted helpers ran separately from each skill ZIP.

| Check | Observed result |
| --- | --- |
| `npm run benchmark` | All 57 supplied findings still matched. Eight of 59 commitments lacked a valid reviewed finding. |
| `npm run benchmark:raw` | 28/28 annotated promises matched on the known regression set, including the six previous misses. |
| `npm run benchmark:blind` | 24 fresh event and analytics updates. Previous raw recall 11/25 and precision 11/15. Revised raw recall 17/25 and precision 17/20. Before review, zero supported findings. After simulated confirmation, six supported and zero false supports. Actual post-human-review metrics are unmeasured. [Results and errors](../benchmark/blind/README.md) |
| `PROMISECHECK_BROWSER_CHANNEL=chrome npm run test:screen` | The initial screen, 100% report export, review actions, draft edits, pilot flags, interruptions, downloads and narrow layout passed without HTTP requests. |
| `npm run pilot:score -- P1-file P2-file P3-file` | Scoring was exercised with disposable test fixtures. No participant results are recorded. Per-person trial flags and full elapsed times, including interruptions, are retained. [Frozen protocol](../pilot/protocol-v1.json) |

| File | SHA-256 |
| --- | --- |
| Participant HTML | `a9135517f5fca8d55467590c7ad226afb119582ba52437cb9dc9cf22ca82a026` |
| Shared helper | `1205e0819343c54ff1a6ef4eb5374e8e9f773e26f8b89307d708e3b78c90d31c` |
| ChatGPT ZIP | `fb6bc5078db3f4e63a803aac0abc36f58a79165edf8361a2d35d014eecf4044d` |
| Claude ZIP | `073d3ea0bef75fc8bf1ece37dec914678d032197b8e9a47cd21ce8775d84baa5` |

The ChatGPT result below verifies the earlier package through one explicit invocation path. The current revision has local package and browser checks. Claude hosted installation, invocation and output remain unverified. The participant protocol and the technical suite use synthetic data throughout.

## Paste-and-review revision

The following observations and digests apply to [309c10c](https://github.com/ikarusai/promisecheck/commit/309c10c222dc612e0440c1e64d5c3a0786ae8434).

Verified on December 12, 2026. The browser screen, both skill wrappers and the CLI use the same deterministic evidence checker. The proposal step starts from raw text. Its suggestions carry zero claim coverage until a person confirms their meaning.

| Check | Observed result |
| --- | --- |
| `npm ci --registry=https://registry.npmjs.org --no-fund`, `npm audit --registry=https://registry.npmjs.org --audit-level=high` | Clean installation on Node 26.5.0 and npm 11.17.0. Registry reported zero known vulnerabilities on the verification date. |
| `npm run lint`, `npm run typecheck`, `npm test` | Lint and compilation passed. All 88 tests passed, including edit invalidation, shifted and duplicate text, literal selection, no-promise marks, imported proposals and pilot scoring. |
| `PROMISECHECK_BROWSER_CHANNEL=chrome npm run test:screen` | Chromium opened the shipped HTML with networking disabled. It exercised the one-click sample, correction, dismissal, shifting review state after edits, loading a reusable card, a missed claim, paraphrase, separate no-promise marks, narrow layout and a synthetic pilot export. The test observed no HTTP requests or page errors. |
| `npm run benchmark` | 56/56 supplied-candidate cases and 57/57 expected findings matched. Eight of 59 commitments had no valid reviewed finding. The checker only reported their surrounding gaps. |
| `npm run benchmark:raw` | 22/28 raw promises found, 6 missed, 2 extra suggestions, zero false support after simulated confirmation. [Raw inputs, answer key and scoring](../benchmark/raw/README.md) |
| `npm run mcp:smoke`, `npm run demo` | Both stdio negotiations returned the exact expected report. The extracted CLI demo showed two findings and 22/28 reviewed UTF-16 units. |
| `npm run package`, `npm run package:check` | Rebuilt the HTML and ZIPs, checked their bytes, validated metadata and ran each extracted helper on reviewed and empty-candidate requests and on raw suggestion generation. Both extracted copies of the HTML passed the same offline browser test. |

To reproduce the screen test on a machine without Chrome, run `npx playwright install chromium --only-shell` then `npm run test:screen`. To exercise a fresh clone or an unpacked skill directly from a QA checkout, pass its HTML path to `npm run test:screen -- /path/to/review.html`. A fresh anonymous clone of the public review branch passed the complete offline browser flow and the packaged CLI demo before installing any project dependencies into that clone. The standalone file has no runtime installation step. The Node 22 and Node 24 checks passed on the [pull request](https://github.com/ikarusai/promisecheck/pull/1/checks).

### Host checks

| Host | Installation | Invocation | Output |
| --- | --- | --- | --- |
| ChatGPT | Uploaded the ChatGPT ZIP through Plugins → Skills. The UI reported “Skill uploaded” and listed PromiseCheck under Installed. Updated the local screen in that same personal skill. | **Try in chat** invoked the skill on the bundled synthetic example. The host ran Node 24.24.0. In a fresh chat the host computed the SHA-256 digests of its final HTML and executable. Both matched the release hashes below. | Friday was `conditional` and SSO was `changed/new`. The response cited Decision book §1, retained “Targeting Friday, subject to QA” and showed gaps [19, 24) and [27, 28). The suggested-only variant returned two `needs-review` findings and 0/28 reviewed units. The empty-candidate variant returned `human-review-required` and the full draft as its gap. |
| Claude | The hosted plugin page redirected to sign-in. An authenticated installer was unavailable. | Hosted invocation untested. The separately extracted Claude helper ran locally. | Hosted output unverified. The local helper reproduced both expected flagship findings, the QA wording, the unreviewed suggestions and exact gaps. |

The first ChatGPT response also added its own recommendation about sending the draft. Only the helper’s per-claim findings and its `human-review-required` disposition come from PromiseCheck. Host acceptance was checked in one session using explicit invocation. Automatic selection, other accounts and other models were not tested. [Official host references and reproduction steps](hosts.md)

### Release file hashes

| File | SHA-256 |
| --- | --- |
| Standalone review HTML | `b26db68ce29ffc801af809eda3b48c5d562ed8bccc645ad7b72ff00b5bdeff15` |
| ChatGPT ZIP | `e4ecc1d960b22ba041575aac71341513f0e7140ecfb8f8beb9a335be4e51b2cc` |
| Claude ZIP | `301592c9bf499a9a11db1cfc214527acbc251cfe9060f0fe7b1380b814c72be8` |
| Shared executable helper | `e053d1a1f676b972c9a690f9b90b0ce04471c23a9a04511f0a08e9a04a8c1f30` |

The self-run pilot is prepared for three people. Browser automation tested its controls, timing and export. No human participation, review-time improvement or workplace effectiveness has been measured. [Pilot instructions](../pilot/README.md)

## Original CLI release

The following record and hashes apply to the original release at [531306c](https://github.com/ikarusai/promisecheck/commit/531306cbedb142537190952d9743895e835cd586).

The December 12, 2026 release was tested with Node 26.5.0, npm 11.17.0 and Python 3.9.6. A fresh copy of the staged project passed the same suite on Node 22.24.0 and reproduced both archive hashes. The public CI workflow covers Node 22 and 24. The shipped helper requires only Node at runtime.

| Command | Observed result |
| --- | --- |
| `npm ci --registry=https://registry.npmjs.org --no-fund` | Clean dependency install completed. |
| `npm audit --registry=https://registry.npmjs.org --audit-level=high` | Registry reported zero known vulnerabilities at verification time. |
| `npm run lint` and `npm run typecheck` | Both passed. |
| `npm test` | All 71 deterministic tests passed, including 56 independent synthetic cases, evidence and coverage edge cases, invalid input and CLI behavior. |
| `npm run benchmark` | All 56 cases matched, including exact citations and unreviewed ranges. Eight annotated commitments lacked reviewed spans and all eight fell in reported gaps. |
| `npm run mcp:smoke` | The official MCP client discovered exactly one tool and invoked it on the flagship request in both automatic and legacy negotiation modes. Both reports equaled the CLI checker’s report. |
| `npm run package` and `npm run package:check` | Each archive passed layout, metadata, payload comparison and isolated executable checks. Each extracted helper processed the flagship and the zero-candidate variant. |
| `python3 scripts/package.py demo` and `npm run demo` | Fresh packaged CLI execution produced separate `conditional` and `changed/new` findings, the QA-qualified wording and 22/28 reviewed units. |
| `python3 scripts/plain-baseline.py > benchmark/ollama-qwen25-7b.jsonl` | Ran the opt-in plain-prompt comparison on the blind public requests using an installed local model. [Method and results](../benchmark/README.md) |
| `node scripts/benchmark.mjs benchmark/ollama-qwen25-7b.jsonl` | Scored the saved responses against the independent labels. |

### Original archive hashes

| ZIP | SHA-256 |
| --- | --- |
| Claude | `4fe9d0588acc03d0bc83cf866a5a4c702d0711769c28784d5633cc9498ad731c` |
| ChatGPT | `1e3015bd1c0377145a00549441fb457a38642a98081dd9fbb5b34099f38e8476` |

Use `shasum -a 256 packages/*.zip` or `sha256sum packages/*.zip` to verify a download. Both ZIPs contain the same helper and synthetic example. Their platform instructions differ.

Both helpers also ran with Node’s permission model restricted to reading their extracted package directories. The release inventory contains 38 files. The only binary artifacts are the two skill ZIPs, each containing seven text files. Gitleaks 8.30.1 found no secrets in the staged source or unpacked archives.

### Original host checks

Claude’s plugin page redirected to sign-in. ChatGPT showed a signed-out session. Hosted upload, scanning, activation, automatic discovery and execution inside either chat host were untested. The local MCP check used an SDK client over stdio. The plain-prompt run used Ollama and supplies no performance estimate for a hosted Claude or ChatGPT model. [Host instructions and official references](hosts.md)
