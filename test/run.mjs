/**
 * Test entry point. Imports every *.test.mjs file into a single process so the
 * built-in node:test runner collects and reports them together. This avoids
 * `node --test`'s file globbing, which is broken on some Node builds.
 */
import { readdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const files = readdirSync(here)
  .filter((f) => f.endsWith(".test.mjs"))
  .sort();

for (const f of files) {
  await import(pathToFileURL(join(here, f)).href);
}
