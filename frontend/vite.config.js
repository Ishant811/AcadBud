import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";
import { architectureGuard } from "./scripts/architecture-guard.mjs";

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(
    mode,
    fileURLToPath(new URL(".", import.meta.url)),
    "VITE_",
  );
  return {
    plugins: [react(), tailwindcss(), architectureGuard()],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    // Keep browser requests same-origin locally; production retains its API origin.
    define:
      command === "serve"
        ? { "import.meta.env.VITE_API_URL": JSON.stringify("/api") }
        : {},
    server: {
      host: "127.0.0.1",
      proxy: {
        "/api": {
          target: env.VITE_API_URL || "http://localhost:8000",
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ""),
        },
      },
    },
  };
});
