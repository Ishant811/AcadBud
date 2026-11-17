import { build } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkdir, readdir, unlink, rmdir } from "node:fs/promises";

const project = path.resolve(fileURLToPath(new URL("..", import.meta.url)));
const interactive = process.argv.includes("--interactions");
const output = path.resolve(
  project,
  interactive ? ".workspace-interaction-check" : ".workspace-render-check",
);
if (
  path.dirname(output) !== project ||
  ![".workspace-render-check", ".workspace-interaction-check"].includes(
    path.basename(output),
  )
)
  throw new Error("Invalid render-check output directory");
await mkdir(output, { recursive: true });
let verificationError;
try {
  await build({
    configFile: false,
    root: project,
    logLevel: "silent",
    plugins: [react()],
    resolve: { alias: { "@": path.resolve(project, "src") } },
    define: {
      "import.meta.env.VITE_API_URL": JSON.stringify(
        "https://api.example.test",
      ),
    },
    build: {
      ssr: path.resolve(
        project,
        interactive
          ? "scripts/workspace-interaction-fixtures.jsx"
          : "scripts/workspace-render-fixtures.jsx",
      ),
      outDir: output,
      emptyOutDir: false,
      rollupOptions: {
        output: { entryFileNames: "check.mjs", codeSplitting: false },
      },
    },
  });
  if (interactive) process.env.NODE_ENV = "test";
  const checks = await import(
    pathToFileURL(path.join(output, "check.mjs")).href
  );
  if (interactive) await checks.checkWorkspaceInteractions();
  else checks.checkWorkspaceRenders();
} catch (error) {
  verificationError = error;
} finally {
  await cleanVerificationOutput().catch((error) => {
    verificationError ??= error;
  });
}
if (verificationError) throw verificationError;

async function cleanVerificationOutput() {
  const entries = await readdir(output, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile())
      throw new Error("Unexpected render-check output: " + entry.name);
  }
  for (const entry of entries) {
    await unlink(path.join(output, entry.name));
  }
  await rmdir(output);
}
