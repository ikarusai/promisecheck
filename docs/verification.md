# Verification record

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

## Archived bytes

| ZIP | SHA-256 |
| --- | --- |
| Claude | `4fe9d0588acc03d0bc83cf866a5a4c702d0711769c28784d5633cc9498ad731c` |
| ChatGPT | `1e3015bd1c0377145a00549441fb457a38642a98081dd9fbb5b34099f38e8476` |

Use `shasum -a 256 packages/*.zip` or `sha256sum packages/*.zip` to verify a download. Both ZIPs contain the same helper and synthetic example. Their platform instructions differ.

Both helpers also ran with Node’s permission model restricted to reading their extracted package directories. The release inventory contains 38 files. The only binary artifacts are the two skill ZIPs, each containing seven text files. Gitleaks 8.30.1 found no secrets in the staged source or unpacked archives.

## Live host status

Claude’s plugin page redirected to sign-in. ChatGPT showed a signed-out session. Hosted upload, scanning, activation, automatic discovery and execution inside either chat host were untested. The local MCP check used an SDK client over stdio. The plain-prompt run used Ollama and supplies no performance estimate for a hosted Claude or ChatGPT model. [Host instructions and official references](hosts.md)
