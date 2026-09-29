import raw from "../content/resume.json" with { type: "json" };
import type { Resume } from "../content/schema";
import { worldPlan } from "./worldPlan";

/**
 * The world laid out from resume.json. The content is validated at build time
 * (npm run validate), so the runtime skips shipping the schema library just to re-check it.
 */
export const resume = raw as unknown as Resume;
export const PLAN = worldPlan(resume);
export const exhibitById = new Map(PLAN.exhibits.map((e) => [e.id, e]));
