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
- M5 done so far: the bloc park (N1–N7 on the mountain shelf, grip meter), the Smash fight
  (purple Inkling, % and stocks, on the shelf's arena), the marathon (ring lap vs a Sonic ghost).
- M5 left: the LoL challenge (Ekko or Heimer), the gym stations, parkour (risky: touches the
  movement code), the burger vote (and the diner look).
- M6 (art and feel): lighting/post, sound, the loading intro, a real avatar (arms holding
  props are placeholders), Philippines and Teesside set dressing.
- Content still TODO in resume.json: the Sonic agent's text and stack (3 placeholders).
