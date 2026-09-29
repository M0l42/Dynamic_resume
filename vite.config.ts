import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import resume from "./src/content/resume.json" with { type: "json" };

// Project pages live under /<repo>/, so CI passes BASE_PATH; local dev serves from /.
const base = process.env.BASE_PATH ?? "/";

// One id per build: baked into the app and written to version.json for the new-version toast (5A).
const buildId = process.env.GITHUB_SHA?.slice(0, 12) ?? Date.now().toString(36);
function versionFile(): Plugin {
  return {
    name: "version-file",
    apply: "build",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ id: buildId }) });
    },
  };
}

// Fills the boot shell in index.html from resume.json, so the name/role paint before any JS (11A, D4).
function bootShell(): Plugin {
  return {
    name: "boot-shell",
    transformIndexHtml(html) {
      return html
        .replaceAll("%PERSON_NAME%", resume.person.name)
        .replaceAll("%PERSON_ROLE%", resume.person.role.en)
        .replaceAll("%BASE%", base);
    },
  };
}

export default defineConfig({
  base,
  plugins: [react(), bootShell(), versionFile()],
  define: { __BUILD_ID__: JSON.stringify(buildId) },
  build: { target: "es2022", chunkSizeWarningLimit: 3000 },
  test: {
    include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
    environment: "node",
  },
});
