import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postcss from "postcss";
import { selectorCanBeRetired, sourceClassReferences } from "./css-reachability.mjs";

const frontend = fileURLToPath(new URL("..", import.meta.url));
const reportUrl = new URL("../../backend/.test-tmp/reports/active-css-cleanup.json", import.meta.url);
const inventory = JSON.parse(await fs.readFile(new URL("../../backend/.test-tmp/reports/frontend-architecture-inventory.json", import.meta.url), "utf8"));
const sources = await Promise.all(inventory.sourceFiles.filter((file) => /\.jsx?$/.test(file)).map((file) => fs.readFile(path.join(frontend, file), "utf8")));
sources.push(await fs.readFile(path.join(frontend, "index.html"), "utf8"));
const references = sourceClassReferences(sources);
const apply = process.argv.includes("--apply");
const removed = [];
let savedBytes = 0;
for (const file of inventory.sourceFiles.filter((file) => file.endsWith(".css"))) {
  const absolute = path.resolve(frontend, file);
  if (!absolute.startsWith(path.resolve(frontend, "src") + path.sep)) throw new Error("Unexpected stylesheet location");
  const source = await fs.readFile(absolute, "utf8");
  const root = postcss.parse(source);
  root.walkRules((rule) => {
    if (!rule.selector || rule.selector.includes("\\") || rule.selector.includes("&")) return;
    const selectors = rule.selectors;
    const unused = selectors.filter((selector) => selectorCanBeRetired(selector, references));
    if (!unused.length) return;
    for (const selector of unused) removed.push({ file, line: rule.source?.start?.line, selector });
    const kept = selectors.filter((selector) => !unused.includes(selector));
    if (kept.length) rule.selectors = kept;
    else rule.remove();
  });
  const output = root.toString();
  savedBytes += Buffer.byteLength(source) - Buffer.byteLength(output);
  if (apply && output !== source) await fs.writeFile(absolute, output);
}
const report = { applied: apply, selectorCount: removed.length, savedBytes, retained: "Global/state/attribute selectors and possible dynamic class families are deliberately retained.", selectors: removed };
await fs.writeFile(reportUrl, JSON.stringify(report, null, 2) + "\n");
console.log(`${apply ? "Removed" : "Found"} ${removed.length} statically unreferenced selectors (${savedBytes} source bytes); ${apply ? "source updated" : "source unchanged"}.`);
