import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import resume from "../src/content/resume.json" with { type: "json" };
import { EMAIL, PHONE } from "./privacyPatterns";

// The repo is public from the first push (D17). Fail on PDFs, phone numbers, and any
// email address except the contact address deliberately published in resume.json.
// The one allowed PDF is the CV that resume.json publishes (person.cvPdf), checked by path.
const allowedPdfs = new Set(resume.person.cvPdf ? [`public/${resume.person.cvPdf}`] : []);
const allowedEmails = new Set([resume.person.email, "noreply@github.com"]);
const phone = PHONE;
const email = EMAIL;
const textFile = /\.(ts|tsx|js|json|md|html|css|yml|yaml|txt)$/;
// privacyPatterns(.test).ts hold made-up example numbers to test the pattern itself.
const ignored = /(^|\/)(package-lock\.json|privacyPatterns(\.test)?\.ts)$/;

const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { encoding: "utf8" })
  .split("\n")
  .filter(Boolean);

const problems: string[] = [];
for (const file of files) {
  if (file.toLowerCase().endsWith(".pdf") && !allowedPdfs.has(file)) {
    problems.push(`${file}: PDFs are never committed (likely a CV with contact details)`);
    continue;
  }
  if (!textFile.test(file) || ignored.test(file)) continue;
  readFileSync(file, "utf8")
    .split("\n")
    .forEach((line, n) => {
      if (phone.test(line)) problems.push(`${file}:${n + 1}: looks like a phone number`);
      for (const [match] of line.matchAll(email)) {
        if (!allowedEmails.has(match) && !match.endsWith("@example.com")) {
          problems.push(`${file}:${n + 1}: unexpected email address "${match}"`);
        }
      }
    });
}

if (problems.length > 0) {
  console.error(`Privacy check failed:\n  ${problems.join("\n  ")}`);
  process.exit(1);
}
console.log(`Privacy check passed (${files.length} files).`);
