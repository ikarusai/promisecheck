import { McpServer } from "@modelcontextprotocol/server";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { check } from "./check.js";
import { requestSchema } from "./schema.js";

serveStdio(() => {
  const server = new McpServer(
    { name: "promisecheck", version: "0.1.0" },
    { capabilities: { tools: {} } },
  );
  server.registerTool(
    "check_draft",
    {
      description:
        "Compare supplied reviewed claim spans with a supplied approval card. Return evidence and unreviewed text.",
      inputSchema: requestSchema,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    (input) => ({ content: [{ type: "text", text: JSON.stringify(check(input)) }] }),
  );
  return server;
});
