import { build } from "esbuild";
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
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

const sample = JSON.parse(await readFile("examples/flagship.json", "utf8"));
const pilotTasks = JSON.parse(await readFile("pilot/tasks.json", "utf8"));
const rawDrafts = JSON.parse(await readFile("benchmark/raw/drafts.json", "utf8"));
const rawCard = JSON.parse(await readFile("benchmark/raw/card.json", "utf8"));
const bundle = await build({
  entryPoints: ["src/screen.ts"],
  write: false,
  bundle: true,
  platform: "browser",
  format: "iife",
  target: "es2022",
  minify: true,
  sourcemap: false,
  legalComments: "none",
  define: {
    SAMPLE: JSON.stringify({
      schemaVersion: 1,
      draft: `Thanks for reviewing the pilot.\n${sample.draft}`,
      scope: sample.scope,
      asOf: sample.asOf,
      card: sample.card,
    }),
    PILOT_TASKS: JSON.stringify(pilotTasks),
    RAW_DRAFTS: JSON.stringify(rawDrafts),
    RAW_CARD: JSON.stringify(rawCard),
  },
});
const js = bundle.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");
const hash = createHash("sha256").update(js).digest("base64");
const css = await readFile("web/style.css", "utf8");
const license = await readFile("node_modules/zod/LICENSE", "utf8");
const ownLicense = await readFile("LICENSE", "utf8");
const template = await readFile("web/index.html", "utf8");
const html = template
  .replace("__SCRIPT_HASH__", hash)
  .replace("/*__STYLE__*/", () => css)
  .replace(/<script>\s*\/\*__APP__\*\/\s*<\/script>/, () => `<script>${js}</script>`)
  .replace(
    "</html>",
    () => `<!--\n${ownLicense}\nBundled Zod license\n${license}\n-->\n</html>`,
  );
await writeFile("dist/promisecheck-review.html", html);
