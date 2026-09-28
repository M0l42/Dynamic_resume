import { readFileSync } from "node:fs";
import { validateContent } from "../src/content/schema";

// Build gate (eng review 7A): fails with the exact JSON path of every problem.
// Exhibit ids join the check once the exhibit registry exists (M1).
const raw: unknown = JSON.parse(readFileSync(new URL("../src/content/resume.json", import.meta.url), "utf8"));
const { issues } = validateContent(raw, []);

if (issues.length > 0) {
  console.error(`resume.json has ${issues.length} problem(s):`);
  for (const i of issues) console.error(`  ${i.path}: ${i.message}`);
  process.exit(1);
}

// Placeholders are allowed while the content is being written, but never silently.
const todos = JSON.stringify(raw).match(/TODO/g)?.length ?? 0;
if (todos > 0) console.warn(`resume.json is valid, but still has ${todos} TODO placeholder(s).`);
else console.log("resume.json is valid.");
