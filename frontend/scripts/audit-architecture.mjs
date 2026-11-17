import { build } from "vite";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import configure from "../vite.config.js";
import { architectureGuard } from "./architecture-guard.mjs";

let inventory;
const config = configure({ command: "build", mode: "production" });
await build({
  ...config,
  configFile: false,
  root: fileURLToPath(new URL("..", import.meta.url)),
  logLevel: "silent",
  build: { write: false },
  plugins: [
    ...config.plugins.filter((plugin) => plugin.name !== "acadbud-architecture-guard"),
    architectureGuard({ onInventory: (value) => { inventory = value; } }),
  ],
});
if (!inventory) throw new Error("The production graph was not inspected");
if (process.argv.includes("--write-report")) {
  const report = new URL("../../backend/.test-tmp/reports/frontend-architecture-inventory.json", import.meta.url);
  await mkdir(new URL(".", report), { recursive: true });
  await writeFile(report, JSON.stringify(inventory, null, 2) + "\n");
}
console.log(`Architecture verified: ${inventory.sourceFiles.length} active source/style files, ${inventory.dependencies.length} production dependencies; no orphaned source, unused production dependencies or application import cycles.`);
