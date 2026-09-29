import { readFileSync } from "node:fs";
import { Resume, crossCheck, validateContent } from "../src/content/schema";
import { exhibitIds, worldPlan } from "../src/world/worldPlan";

// Build gate (eng review 7A): fails with the exact JSON path of every problem, including
// exhibits in the generated world that don't point at a content entry.
const raw: unknown = JSON.parse(readFileSync(new URL("../src/content/resume.json", import.meta.url), "utf8"));
let { issues } = validateContent(raw);
if (issues.length === 0) issues = crossCheck(Resume.parse(raw), exhibitIds(worldPlan(Resume.parse(raw))));

if (issues.length > 0) {
  console.error(`resume.json has ${issues.length} problem(s):`);
  for (const i of issues) console.error(`  ${i.path}: ${i.message}`);
  process.exit(1);
}

// Placeholders are allowed while the content is being written, but never silently.
const todos = JSON.stringify(raw).match(/TODO/g)?.length ?? 0;
if (todos > 0) console.warn(`resume.json is valid, but still has ${todos} TODO placeholder(s).`);
else console.log("resume.json is valid.");
