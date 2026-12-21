import { Character, type CharacterPose } from "../../world/Character";

const MODEL = `${import.meta.env.BASE_URL}models/painter.glb`;
const TOOLS = ["PainterBrush", "PainterSprayer"];

/** What Mira's doing this frame; her tool: the brush, or the sprayer while she shoots. */
export type PainterPose = Omit<CharacterPose, "tool"> & { tool?: "brush" | "sprayer" };

/**
 * Mira, the street painter (scripts/build-painter.ts): the Smash fight's opponent, a touch
 * shorter than you. Loaded only when the arena is near (the fight mounts her under Suspense).
 */
export function Painter({ pose }: { pose: () => PainterPose }) {
  return <Character url={MODEL} size={0.94} body="PainterBody" tools={TOOLS} pose={() => toolOf(pose())} />;
}

const toolOf = (p: PainterPose): CharacterPose => ({ ...p, tool: p.tool === "sprayer" ? "PainterSprayer" : "PainterBrush" });
