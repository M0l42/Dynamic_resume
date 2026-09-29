import { describe, expect, it } from "vitest";
import raw from "./resume.json" with { type: "json" };
import { Resume } from "./schema";
import { escapeHtml, renderResume, resumePath } from "./renderResume";

const resume = Resume.parse(raw);

describe("renderResume", () => {
  it("renders every section in English", () => {
    const html = renderResume(resume, "en", "/Dynamic_resume/");
    expect(html).toContain('<html lang="en">');
    for (const heading of ["Career", "Studies", "Projects", "Hobbies"]) expect(html).toContain(`<h2>${heading}</h2>`);
    expect(html).toContain(resume.career[0]!.org);
    expect(html).toContain(resume.projects[0]!.title.en);
  });

  it("renders French strings in French", () => {
    const html = renderResume(resume, "fr", "/");
    expect(html).toContain('<html lang="fr">');
    expect(html).toContain("<h2>Parcours</h2>");
    expect(html).toContain(resume.projects[0]!.title.fr);
    expect(html).not.toContain(resume.projects[0]!.title.en);
  });

  it("prefixes every internal link with the base path", () => {
    const html = renderResume(resume, "en", "/Dynamic_resume/");
    expect(html).toContain('href="/Dynamic_resume/"'); // play the 3D version
    expect(html).toContain('href="/Dynamic_resume/fr/resume/"');
    expect(html).not.toMatch(/href="\/(resume|fr)\//);
  });

  it("links the CV PDF under the base path when one is set", () => {
    const html = renderResume({ ...resume, person: { ...resume.person, cvPdf: "CV.pdf" } }, "fr", "/x/");
    expect(html).toContain('href="/x/CV.pdf" download');
    const none = renderResume({ ...resume, person: { ...resume.person, cvPdf: undefined } }, "en", "/x/");
    expect(none).not.toContain(".pdf");
  });

  it("ships no JavaScript", () => {
    expect(renderResume(resume, "en", "/")).not.toMatch(/<script/i);
  });

  it("escapes content so a stray < cannot inject markup", () => {
    const evil = structuredClone(resume);
    evil.career[0]!.org = '<img src=x onerror="alert(1)">';
    const html = renderResume(evil, "en", "/");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
  });

  it("keeps drafts (TODO placeholders) off the page", () => {
    const html = renderResume(resume, "en", "/");
    expect(html).not.toMatch(/\bTODO\b/);
  });

  it("lists course projects under their course, not with the personal projects", () => {
    const html = renderResume(resume, "en", "/");
    const course = resume.projects.find((p) => p.course)!;
    const studies = html.slice(html.indexOf("<h2>Studies</h2>"), html.indexOf("<h2>Projects</h2>"));
    const projects = html.slice(html.indexOf("<h2>Projects</h2>"), html.indexOf("<h2>Hobbies</h2>"));
    expect(studies).toContain(course.title.en);
    expect(projects).not.toContain(course.title.en);
  });

  it("names months and self-hosts its fonts under the base path", () => {
    const html = renderResume(resume, "fr", "/x/");
    expect(html).toContain("déc. 2022");
    expect(html).toContain("url(/x/fonts/");
    expect(html).not.toMatch(/fonts\.(googleapis|gstatic)/);
  });

  it("maps languages to paths", () => {
    expect(resumePath("en")).toBe("resume/");
    expect(resumePath("fr")).toBe("fr/resume/");
    expect(escapeHtml(`a&'`)).toBe("a&amp;&#39;");
  });
});
