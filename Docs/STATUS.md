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

- M1–M5 done (world, DOOH city, secrets, bloc park, Smash fight, marathon, skillshots, burger joint
  with ordering as the vote, gym, parkour). Per-feature details and what's left: `TODOS.md`. No number has been tuned by playing.
- M6 so far:
  - Sound: `core/sfx.ts` (WebAudio synth), HUD mute button, countdown beeps. No music yet.
  - Corners (`world/corners.ts`): Philippine corner by the CaZa buildings; Teesside corner outside the
    road between CaZa de Pinoy and the architecture studio (finger post, phone box, terrace, bench with
    the pink-wig mannequin, slots in `TEESSIDE_SLOTS`); the chicken parmo takeaway by the burger joint.
    Valley hills sit ~23 m past the road edge, so nothing can go further back. Not yet seen in the game.
  - Gym: a walk-in hall (`world/gym.ts`, `GymBuilding.tsx`, placed by `placeGym`) with a road spur;
    benches, squat racks, pull-up towers, treadmills, each with its own best. Plank and player poses open.
  - Burger joint: a walk-in restaurant by the road before Cenareo City (`world/restaurant.ts`,
    `RestaurantBuilding.tsx`). E at a till opens `ui/OrderPanel.tsx`; ordering a Big Mac or Whopper meal
    is the vote (`games/restaurant/logic.ts`), and a tray appears on the counter. Seen in the game once
    (screenshots), e2e in `toys.spec.ts` passes on GPU.
  - Marathon: no auto-start at spawn (the "E pressed" effect misfired under StrictMode; the same
    `first.current` pattern remains in the parkour, gym, vote, rift and shredder views, so they probably
    auto-start in dev too). Run speed is a Shift-tap rhythm (`Walker.tsx`, `SPRINT_SPEED` 11); flags
    only show during a race. Marathon e2e not re-run.
  - Avatar (done 2026-10-06): Quaternius Universal Base Characters (CC0, free "Standard" pack, male) in
    `art/quaternius`, built by `npm run avatar` (`scripts/build-avatar.ts`) into `public/models/avatar.glb`
    (body, 5 hairstyles, ONE clothes mesh: hoodie/trousers/shoes as smoothed shells of the body, painted
    per vertex region) and `avatar-anims-1/2.glb` (UAL1/UAL2 clips). `world/Avatar.tsx` plays them
    (`world/avatarMotion.ts` picks the clip: idle, jog, sprint, jump start/loop/land, tray carry);
    `core/look.ts` is the saved look (hair, skin, colors) but there is no picker UI yet. Scaled to the 1.3 m capsule.
    Draw calls at spawn 148 (budget 150): the clothes are one mesh for that reason.
  - Avatar left: the picker UI; props on the real hands (pistols, gauntlet glove and the tray still sit at the
    old body offsets, `Arm` now draws nothing); gym/climb/parkour clips (write our own, the free pack has
    none); pistol clips; shoulders show a little skin at the collar; foot sliding (clips are time-scaled to speed).
- M6 left: lighting/post, music, loading intro / flyover, Heimer's turrets, the gym's plank, parkour moves
  (vault, ledge, wall jump: they touch ecctrl).
- Not run since the Smash fight: the software-WebGL e2e suite; GPU runs pass (49).
- Content still TODO in resume.json: the Sonic agent's text and stack (3 placeholders).
