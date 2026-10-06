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
  - Avatar (done 2026-10-06): our own faceted low-poly character, generated in code by `npm run avatar`
    (`scripts/build-avatar.ts`) on the Quaternius Universal Animation Library skeleton (CC0, `art/quaternius`),
    so UAL1/UAL2 clips play on it (`public/models/avatar-anims-1/2.glb`). Free Quaternius "Standard" base
    characters were tried first and dropped: wrong style for the world. One body mesh (regions painted at
    runtime from `core/look.ts`: skin, top, trousers, shoes...) plus separate hair, beard, glasses and hood meshes.
    Default look is Nathan (photo reference, not in the repo): short dark hair, glasses, full beard, black polo,
    burgundy chinos, navy slippers, watch on the left wrist. `world/Avatar.tsx` plays the clips
    (`world/avatarMotion.ts` picks: idle, jog, sprint, jump start/loop/land, tray carry). Drawn 1.3 m tall.
    Draw calls at spawn 145 (budget 150).
  - Physics fixes (2026-10-06): the walker's float spring bounced ~5 cm forever (ecctrl default damping 6);
    `dampingC={20}` settles it (35 launches it: explicit integrator limit). The car's anti-roll torque scaled
    with the raw frame delta, so a stalled frame (tab away) could fling a tilted car: delta clamped in `Car.tsx`,
    and `world/ResumeGuard.tsx` swallows the gap when the tab/window returns. The tab-return case could not be
    reproduced in headless Chromium (it never hides), so it is fixed by reading the code, not by a failing test.
  - Held props (done 2026-10-07): pistols, the gauntlet glove and the burger tray are attached to the avatar's real
    hands. `Avatar` registers the hand and shoulder bones in `bodies.rig` and, after the animation, steers each
    arm toward `bodies.armAim` (a direction in the props' -Z-ahead frame) so props hold things out in front:
    barrier pistols (`useArmAim`, `holdInHand`), the tray (midpoint of both hands, with
    the carry clip held still when standing). Helpers in `world/Arm.tsx`.
  - Gauntlet (2026-10-07): it is part of the avatar, not a prop: `build-avatar.ts` makes the left forearm+hand
    a separate mesh (`ArmLeft`, hidden while worn) and a white robotic `Gauntlet` on the same bones plus five
    `stone0..4` materials the game lights (`bodies.rig.stones`). The arm follows the walk animation; it is only
    steered when charged (raised 45°) and in a fight (out front with the left pistol). The optimizer must keep
    materials apart (`dedup({ keepUniqueNames: true })`): merged ones made hair, beard, glasses and hood share a tint.
  - Avatar left: the picker UI (hair, beard, glasses, top, colors); gym/climb/parkour clips (write our own:
    the free pack has none); pistol clips; foot sliding (clips are time-scaled to speed).
- M6 left: lighting/post, music, loading intro / flyover, Heimer's turrets, the gym's plank, parkour moves
  (vault, ledge, wall jump: they touch ecctrl).
- Not run since the Smash fight: the software-WebGL e2e suite; GPU runs pass (49).
- Content still TODO in resume.json: the Sonic agent's text and stack (3 placeholders).
