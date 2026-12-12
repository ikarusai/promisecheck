# Chat hosts and local MCP

Host documentation checked December 12, 2026. Choose the ZIP for your host. Each archive has one `promisecheck/` directory with a frontmatter manifest, executable helper, offline review screen, input guide, schema, synthetic example and license notices. Both packages contain the same compiled TypeScript checker.

| Surface | How to use it |
| --- | --- |
| Claude | Enable code execution and file creation. The current help article lists Free, Pro, Max, Ultra, Team and Enterprise. Organization policies can control access. Use Plugins → Add → Upload plugin where offered, or Customize → Skills → Create skill → Upload a skill. Select the Claude ZIP for personal use. [Availability and installation](https://support.claude.com/en/articles/12512180-use-skills-in-claude) · [ZIP structure](https://support.claude.com/en/articles/12512198-how-to-create-custom-skills) |
| Eligible ChatGPT workspaces | Open Plugins → Skills → Add → Upload from your computer and select the ChatGPT ZIP. OpenAI lists eligible Business, Enterprise, Healthcare and Edu workspaces subject to settings and availability. Uploads may be scanned or require admin permission. [Workspace eligibility and uploading](https://help.openai.com/en/articles/20001066-skills-in-chatgpt) |
| ChatGPT without native skill access | Use the paste-in workflow and the bundled local executable. [Copyable instructions](paste-in.md) |
| Local stdio MCP client | Run the adapter as a child process in a local MCP client. ChatGPT's custom MCP connector uses a remote transport. [OpenAI’s connector requirements](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) |

OpenAI documents the name/description manifest for ChatGPT skills and a single top-level folder for its Skills API ZIP format. The ChatGPT help article describes the upload UI. Actual workspace acceptance and execution depend on the host. [OpenAI skill structure](https://developers.openai.com/plugins/concepts/skills) · [Skills API bundle layout](https://developers.openai.com/api/docs/guides/tools-skills)

## Build and validate the archives

```sh
npm ci
npm run package
npm run package:check
```

The packager uses an explicit file list. The check validates the ZIP manifest and metadata, compares each payload with its source, extracts into an empty temporary directory and runs each bundled helper on the flagship request, an empty-candidate request and the raw suggestion command. Each archive contains the same standalone `review.html` tested in the browser. After changing the input contract, copy the newly generated `dist/request-v1.json` to `schema/request-v1.json` and rebuild.

For a host acceptance check, upload the ZIP into your own enabled environment and invoke PromiseCheck on the packaged synthetic example. Confirm that the helper actually executed and showed two distinct findings and both uncovered spans. Then try a suggested-only candidate and a fresh conversation with no card. Host scans, activation and execution are separate from archive tests. The earlier ChatGPT bundle was verified through one explicit invocation path. Claude’s hosted route required sign-in. The reviewer-readiness bundles have local archive and execution checks. [Per-host verification by revision](verification.md)

## Local MCP

After `npm ci` and `npm run build`, the following command starts the stdio server.

```sh
node dist/mcp.js
```

Configure a local stdio client to launch `node` with the absolute path to your built `dist/mcp.js` as its argument. It reads the MCP stream on stdin. Discover `check_draft` with `tools/list`, then pass the complete v1 input object as `arguments` to `tools/call`. The only tool is read-only. The local adapter has no HTTP listener or hosted endpoint. The smoke test exercises the adapter with the official SDK client.

```sh
npm run mcp:smoke
```
