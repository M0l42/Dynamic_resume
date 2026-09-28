import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import resume from "./src/content/resume.json" with { type: "json" };

// Project pages live under /<repo>/, so CI passes BASE_PATH; local dev serves from /.
const base = process.env.BASE_PATH ?? "/";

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
  plugins: [react(), bootShell()],
  build: { target: "es2022", chunkSizeWarningLimit: 3000 },
  test: {
    include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
    environment: "node",
  },
});
