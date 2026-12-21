# Status and handoff

Read this first in a fresh session. The full design is `Docs/designs/playable-resume-world.md`,
the backlog with every decision is `TODOS.md`. Commit freely, **push only when Nathan says so**.

## Live (2026-12-21)

- Repo: https://github.com/M0l42/Dynamic_resume (public, branch `main`). Site: https://m0l42.github.io/Dynamic_resume/
- Every push to `main` runs `.github/workflows/deploy.yml` (privacy, typecheck, unit, build, size, E2E) and deploys
  to Pages. E2E is reported but doesn't block the deploy: on the runners' software WebGL the first run had
  48 passed, 13 failed, 2 flaky (timing-sensitive world tests). Making those robust on CI is open.
- Nathan is on vacation from 2026-12-22, working from his phone now and then.
- Still on Nathan's side: the full playthrough (postponed), and a reboot before the next local E2E run.

## Fight step 2 (2026-12-21)

- The Smash opponent is now **Mira**, a street painter: our own character (not a model of another game's), built by
  `npm run painter` (`scripts/build-painter.ts`, sharing the modeler in `scripts/lowpoly.ts` with the avatar) on the
  avatar's skeleton, so every avatar clip plays on her. Drawn by `games/smash/Painter.tsx` (lazy, near the arena).
- Her rules (`games/smash/logic.ts`): the BRUSH kit on the fight core (swipe, backhand, sweep; charged slam), paint shots
  in bursts of 3 aimed at your chest, the dash after a windup; a paint can (`TANK`) every paint move spends, a crouched
  refill when low (a punish window), her can in the HUD (`.smash-paint`). AI in `decide()`: reacts after `REACT` (0.18 s)
  with a roll away/aside or a shield, punishes your whiffs, swipes up close, dashes mid range, shoots at range.
  `foe.brain = false` turns the AI off (tests).
- Your roll goes toward the keys held (sides, back, forward): `dodgeTurn()` turns the body into the roll
  (`bodies.fight.turn`, eased in `Avatar.tsx`).
- Test hook: the Smash toy state adds `paint` and `foe` (her state index).

## Fight step 3, part 1 (2026-12-21)

- The arsenal: `games/fight/arsenal.ts` (pure) and `core/arsenal.ts` (zustand, saved as localStorage "arsenal").
  Unlocks: pistols (barrier won), brush (Mira beaten). Keys 1-4 or the bar (`ui/ArsenalBar.tsx`, hidden until a second
  weapon is unlocked). The brush is a mesh in avatar.glb (`npm run avatar`; `wallBrush()` in `scripts/lowpoly.ts` is
  shared with Mira's), shown in `Avatar.tsx` when equipped. The Smash fight starts you with `kitOf(equipped)`.
- Fixed: the spawn T-pose race (see TODOS, "Fight system").
- Mira is purple (Nathan, 2026-12-21: keep her our own design, purple as a nod to his purple Inkling): violet bandana,
  purple dungarees, lilac shoes, purple paint. The Smash countdown shows the fact line `smashFact` (EN/FR).
- Training dummies done (step 3, part 2): `games/dummies` beside the arena pad (`TrainingYard`, paused during the
  Smash fight); test hook `toy("training-yard")` (near, hp0-2, shots, pistols).
- Step 5 effects done (`core/impact.ts`: hit-stop, shake, flash; sounds heavy/block/roll). Next: tuning by playing.

## Mira's redesign and the Smash fight's feel (2026-12-22)

- Mira, still our own character: choppy undercut and topknot with a paintbrush through it, mustard work jacket off one
  shoulder, respirator, belt of spray cans, dented tank. She shoots with a paint sprayer (`PainterSprayer` in
  painter.glb, shown in place of the brush while her state is "shoot").
- Hits on her: under `LAUNCH_FROM` she slides back on her feet with a flinch; from there up she's launched, thrown back
  until she lands (no more spinning or running in the air).

## Fight step 3 finished: weapons anywhere (2026-12-22)

- `games/armed/view.tsx` (mounted in App, outside Physics) owns your weapon whenever no game has the keys
  (`busy()`: Smash fight, rift run, a gym set, carrying, posed, not walking). In the barrier fight it only swings
  with a melee weapon (the fight's pistols otherwise) and always rolls (`bodies.dodging` makes a slam miss).
- Targets: a toy adds a `HitTarget` to `bodies.targets` (spots + `hit()`, optional `ground()`); picking is pure in
  `games/fight/targets.ts`. Registered: training dummies, barriers, snake segments, the life floor.
- Pistols: `world/Pistols.tsx`, shared with the barrier fight. Test hook: `toy("armed")` (free, shots, state, targets);
  `toy("game-of-life").population`, `toy("snake-ai").midX/midZ`.

## Fight step 4: the rift's duel with Kairo (2026-12-22)

- `games/duel/logic.ts` (rules), run from `games/rift/view.tsx` once the run reaches `DUEL_AT` (rift phase "duel";
  `endDuel` closes the run, `won` on the HUD). Kairo is drawn by `world/Character.tsx`, now shared with Mira
  (`games/smash/Painter.tsx` wraps it). His model: `scripts/build-duelist.ts`; the hourblade prop is `hourblade()` in
  `scripts/lowpoly.ts`, also built into avatar.glb ("Blade", shown when equipped). `kitOf("blade")` = `BLADE`.
- Rift toy state: phase 4 = duel; `duel` (0 intro, 1 fight, 2 won, 3 lost, 4 gave-up), youHp, foeHp, kx, kz, won.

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

## Where it stands (2026-12-07): fight system, step 1 of 5

Design: `Docs/designs/fight-system.md` (decided with Nathan: lock-on controls; Smash rules only in the
Smash fight, an HP bar everywhere else; the rift is dodge-then-Ekko; unlocked weapons hit toys and targets).
- Done (step 1): the shared fight core `games/fight/fighter.ts` (pure, tested: light combo on taps,
  charged heavy on hold, dodge roll with i-frames and input buffering, block with a guard that breaks,
  hitstun with hit clips) and `games/fight/kits.ts` (FISTS: jab, cross, hook, haymaker).
- Fight clips (punches, sword, block, hits, roll...) in `public/models/avatar-fight-1/2.glb`, built by
  `npm run avatar` at meshopt "high" (quantized: ~325 KB gzipped each), loaded the first time a fight is
  near (`store.wantFightClips`). The avatar scrubs a fight state's clip in step with the rules (`bodies.fight.clip`).
- Lock-on: `bodies.fight` (target, forced motion, move speed, clip). The walker faces the target, W/S
  toward/away, A/D strafe; the camera frames both. Keys: Q roll (KeyQ: the A key on AZERTY; hints use
  `keyLabel`), V or right click shield, F/click attack. Touch: Roll and Shield buttons.
- The Smash fight's player side runs on the core: her roller dash and ink go through your roll (pass
  through) and shield (guard cost, no %; a shielded dash bounces her off). Walking out of the arena
  gives up only after 1.5 s outside (a roll or a knockback past the line doesn't).
- E2E on 2026-12-07 is unreliable: `nvidia-smi` says "Driver/library version mismatch" (driver updated, no
  reboot), the suite takes ~15 min instead of ~3 and 6-7 tests fail. The same tests fail on the commit before
  this work (Game of Life prompt, car rollover: 5 of 6 runs), so it's the machine. Reboot, then re-run it all.
  The Smash e2e (roll and shield included) and the exhibits e2e passed.
- Step 2 done 2026-12-21 (see "Fight step 2" above). Next: step 3, the arsenal.
- Idea: the walk/climb clips (`avatar-anims-*.glb`, ~3 MB gzipped) would shrink the same way at "high".

## Earlier: where it stood (2026-12-01)

- Content: Software Architect P6 (CI/CD pipeline shared by a Java and an Angular app), P7 (Your Car Your Way: architecture
  and the chat PoC) and P8 (MicroCRM CI/CD) added; LeaseMate links its live site (https://leasemate.website/). Nathan is on P9.
- Course projects are grouped by theme (`themes` in resume.json, `theme` on a project): one campus back-row building per
  theme, whose panel lists every project in it (`ContentPanel` sections). Themes: Architecture & design, DevOps & CI/CD,
  Full-stack build, Testing & quality (Software Architect), and one building for the Application Developer projects.
  Why: a building per project ran the career road out of length (each back-row building costs 9 m), which dropped
  Cenareo City's places. New course projects join a theme (P9–P12: probably team management, a new theme).
  /resume still lists every project under its course.
- Fixed: games started on their own in dev (StrictMode); every game view uses `games/usePressOnFlip.ts`.
- Fixed: the avatar T-posed while a panel was open (unmemoized clips array in `Avatar.tsx`).
- GPU e2e: 62 passed, 1 flaky (the mountain climb-pose test failed once under parallel load: 1 in 55 runs).
- Next: play through (corners, gym poses not yet seen in the game), then the avatar backlog or M6 lighting/music.

## Earlier: where it stood (2026-10-07: avatar, gym poses, parkour and climbing poses done; backlog in TODOS.md "Avatar and animation backlog")

## Earlier: where it stood (2026-10-06)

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
  - Marathon: no auto-start at spawn (the "E pressed" effect misfired under StrictMode; fixed for every
    game view on 2026-12-01 with `games/usePressOnFlip.ts`). Run speed is a Shift-tap rhythm (`Walker.tsx`, `SPRINT_SPEED` 11); flags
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
  - Poses (2026-10-07): code poses the avatar after its clip plays (`world/avatarPose.ts` is the spec, `bodies.pose`;
    `world/poseRig.ts` does the work; `world/ik.ts` is pure two-bone IK with tests). A pose gives the avatar's
    origin/orientation, optional pelvis, spine lean, hand and foot targets, a frozen or scrubbed clip, a draw scale,
    a reach weight and a camera focus; `lock: true` holds the walker. Used by: the gym (`games/gym/pose.ts`: bench with
    feet up, squat under the bar, pull-up hang, treadmill run in place; set ends on any move key), the climber
    (`controllers/climbPose.ts`: the avatar on the wall; `makeRoute` adds a lower line of ordinary holds under traverses of 4 m or more, after the route's own holds so indices and `top` don't move, drawn 1.45x with arms 1.4x and legs 1.25x longer, because
    routes space holds up to ~2 m apart; hands first: the shoulders go wherever both arms reach their holds, the body
    stays upright and leans into the face only as far as the hips need (slabs), hangs clear of overhangs; the ground
    is ONE floor measured at the route's start by a physics ray (NOT `pitch.base`, and not per frame: ledges below a
    climber high up are not a floor); feet use the route's own holds (a hold is a hold; not the two in the hands),
    else the ground, else smear flat on the wall, else dangle (no separate foot chips: Nathan didn't want them); two feet further apart than a stride: one lets go (no splits); status: Nathan called the climbing 'good for now' after many rounds (a few glitches remain, mostly on the mountain's inclined section: the body lies along the face, the feet are not checked against the rock, two crossed-feet moves on the summit slab, knees bend out of the rock where it recedes); the tuck is solved in the wall's own frame on slabs (along the face and out of it, since straight down from a hand is inside the rock there) and in world up/horizontal out elsewhere; feet never cross (swapped); the head counter-rotates the spine lean; knees bend toward the wall unless that is inside the rock; known gaps: ~3% of mountain samples have the head or a calf inside a bulge of rock, and on the near-flat summit slab the body lies along it; the body measures the REAL rock with level physics rays (`RockRay`; the mountain's collider is its mesh) for clearance and smear spots, never the analytic surface (the legs poked through the visible facets); posture depends on the wall's angle (overhang: leans away more, legs straighter; slab: closer, upright); the body hangs from straight arms (shoulders under the hands, hips swung out until the bent legs reach the feet; lean capped) and the avatar's torso is now skinned across pelvis/spine bones so the spine curves (hips take 40% of the tilt, the spine the rest); the body always TUCKS (`games/climb/tuck.ts`, pure: sits back, hips out from the wall, legs 80% bent, arms straight, top of the body leaning away, solved in the vertical plane; works for slabs because it uses the real hold and foot positions); a foot with no hold is pushed against the wall ~1.4-1.65 m below the hands and counts as support; hands assigned by which side of the body each hold is on) and parkour.
  - Parkour (2026-10-07), anywhere in the world: `controllers/parkour.ts` probes the physics world (rapier raycasts) and
    `games/parkour/moves.ts` (pure, tested) decides: run at a thin low obstacle (0.4-1.1 m) = vault; Space near a
    ledge up to 2.3 m = climb onto it (also automatic for waist-high deep platforms); Space in the air against a
    wall = kick off it (2 per jump), turned away. Moves carry the body along a computed path with its physics
    disabled (so it can hang against the wall) and pose the hands and feet on the real edge. Free clips used:
    none for these (ClimbUp_1m is in place and 0.67 s; the paid UAL2 pack has real parkour clips, ~$15, not needed).
    Test hooks: `__game.slowParkour(step)`, `setClip`, `setWalkCamera` (with a sideways offset), `setClimbCamera`. e2e: `e2e/parkour.spec.ts`.
  - Pose rig gotcha: a frozen clip's bones are not rewritten by the mixer, so everything in `poseRig.ts` saves a bone's
    pose (`remember`) and `restoreBones()` runs at priority -1 each frame; relative changes (spine lean, bone stretch) pile up
    otherwise (that made the vault and pull-up bodies go horizontal).
  - Fixed on the way: the avatar called into the freed physics body of an unmounted walker (crashed rapier after
    climbing or leaving the car): `Walker` now unregisters `bodies.walker` on unmount.
  - Avatar left: the picker UI (hair, beard, glasses, top, colors); a gym plank; pistol clips; foot sliding (clips are
    time-scaled to speed); slide and roll moves (free clips exist: Slide_*, Roll); the vault/climb poses are first
    passes (look at them in play and tune `parkour.ts`, `moves.ts`, `gym/pose.ts`).
- M6 left: lighting/post, music, loading intro / flyover, Heimer's turrets, the gym's plank.
- Not run since the Smash fight: the software-WebGL e2e suite; GPU runs pass (all 53, 2026-10-07).
- Content still TODO in resume.json: the Sonic agent's text and stack (3 placeholders).
