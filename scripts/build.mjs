import { build } from "esbuild";
import { writeFile } from "node:fs/promises";
import { z } from "zod";
import { requestSchema } from "../dist/schema.js";
await build({
  entryPoints: ["src/cli.ts"],
  outfile: "dist/check.mjs",
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node22",
  minify: true,
  sourcemap: false,
  legalComments: "none",
});
await writeFile(
  "dist/request-v1.json",
  `${JSON.stringify(z.toJSONSchema(requestSchema), null, 2)}\n`,
);
