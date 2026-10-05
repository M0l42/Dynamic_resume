# Status and handoff

Read this first in a fresh session. The full design is `Docs/designs/playable-resume-world.md`,
the backlog with every decision is `TODOS.md`. Nothing is pushed to GitHub yet: commit freely,
**push only when Nathan says so**.

## How to work here

- Node 22: `source ~/.nvm/nvm.sh && nvm use 22`.
- Unit tests: `npx vitest run` (never with `--root /`: it crashed the machine).
- E2E: build first, `BASE_PATH=/Dynamic_resume/ npm run build`, then `E2E_GPU=1 npx playwright test`
  (GPU) or `npx playwright test` (software WebGL, slow; the first test of a run can flake on a cold start).
- Checks before a commit: `npm run typecheck` (there is no linter), `npm run check:privacy`, `npm run size`.
- Draw-call budget: ≤150 at spawn and the busy stretches (`e2e/world.spec.ts`). Spawn sits near it:
  merge new meshes, instance repeats, use `NearOnly` / `DistanceCull` for things far from spawn.
- Game rules live in pure `src/games/<name>/logic.ts` (no three/react; `games/purity.test.ts`
  enforces it), views in `view.tsx`, HUDs in `src/ui/`. Toys (things with an E button) are
  `PLAN.toys` (`world/worldPlan.ts`), drawn from `world/Blockout.tsx`.
- Screenshots: a throwaway `e2e/zz-shot.spec.ts` using `window.__game` (teleport, setWalkYaw,
  toyButton, toy(id) state...), saved to the scratchpad; delete the spec after.

## Nathan's standing preferences (also in Claude's memory)

- Real brand and game names are fine (Smash, Inkling as the purple girl, LoL, McDonald's, BK).
- No Mormon or missionary references (England years: places and food only).
- Public repo: check and redact every image before it goes in.
- Not every easter egg or game needs an explanation sign.

## Where it stands (2026-10-06)

- M1–M4 done. M4 = the gauntlet secret, the shredder & laser cutter, LeaseMate's site,
  GitHub stats, the burger joint's building.
- M5 done (2026-10-06): the bloc park, the Smash fight, the marathon, dodge the skillshots (Ekko),
  the burger vote, the gym (bench press), the parkour course. Details and what's left of each:
  the "M5 wrap-up" section of TODOS.md. None of the numbers have been tuned by playing yet.
- M6 started (2026-10-06): sound effects (core/sfx.ts, a WebAudio synth, no files) with the
  HUD mute button and countdown beeps; the Philippine corner (by the CaZa buildings) and the
  Teesside corner (west of the ring, with the pink-wig mannequin), laid out by world/corners.ts.
- M6 left: lighting/post, music, the loading intro / flyover, a real avatar (arms holding props
  are placeholders), the diner look of the burger joint, Heimer's turrets, the gym's plank and
  treadmill, the parkour moves (vault, ledge, wall jump: they touch ecctrl).
- Not run since the Smash fight: the software-WebGL e2e suite (`npx playwright test`); GPU runs pass (49).
- Content still TODO in resume.json: the Sonic agent's text and stack (3 placeholders).
