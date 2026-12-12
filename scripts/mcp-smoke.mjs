import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { check } from "../dist/check.js";

const input = JSON.parse(
  readFileSync(new URL("../examples/flagship.json", import.meta.url), "utf8"),
);
for (const mode of ["auto", "legacy"]) {
  const client = new Client(
    { name: "promisecheck-smoke", version: "1.0.0" },
    { versionNegotiation: { mode } },
  );
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [fileURLToPath(new URL("../dist/mcp.js", import.meta.url))],
  });
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    assert.deepEqual(
      tools.map((t) => t.name),
      ["check_draft"],
    );
    assert.equal(tools[0].annotations.readOnlyHint, true);
    const result = await client.callTool({ name: "check_draft", arguments: input });
    assert.ok(!result.isError);
    assert.deepEqual(JSON.parse(result.content[0].text), check(input));
    console.log(`${mode} • discovered check_draft and returned the exact flagship report`);
  } finally {
    await client.close();
  }
}
