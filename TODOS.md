# TODOS

## M6 so far (2026-10-06; check by playing)

- **Sound:** core/sfx.ts synthesizes every effect (no audio files); unlocked on the first key/tap; the HUD's 🔊 button mutes (remembered). Games call `playEvents(events, map)` after their step; countdown beeps for the Smash fight, the marathon and the rift. Music isn't done.
- **Corners:** world/corners.ts places the pieces (big first, searching out from an anchor, clear of signs, paths and each other) and adds their colliders; world/Corners.tsx draws each corner as one merged mesh plus one text mesh (a canvas atlas: the finger signpost's three towns, CHICKEN PARMO, TELEPHONE).
  - Philippine corner by the CaZa buildings. Bunting and the sari-sari store window aren't done.
  - Teesside corner outside the road, between CaZa de Pinoy and the architecture studio: finger post, phone box, terrace, bench with the pink-wig mannequin (phone, can, parmo box). Each piece has its slot in `TEESSIDE_SLOTS` (worldPlan.ts: ring angle, meters past the road edge) and faces the road. Valley hills are ~23 m past the road edge, so nothing sits further back.
  - The chicken parmo takeaway is its own corner by the burger joint. The post box and the Transporter Bridge were removed.
- **Gym:** now a walk-in hall; see the gym entry in M5 wrap-up. Added a 5 m road spur from the main road to its door (`placeGym` picks a clear spot).
- **Marathon sprint:** run speed is a Shift-tap rhythm (holding = 9 m/s, ~4 taps/s = `SPRINT_SPEED` 11; touch pushes the stick for ~10 m/s). You stand still during the 3-2-1; flags and poles show only during a race. Untuned: `SPRINT_SPEED`, `TAP_BOOST`, `BOOST_DECAY`, `SONIC_LAP` 53. e2e not re-run.
- **Fixed 2026-12-01:** the "E pressed" auto-start under StrictMode, in every game view (`games/usePressOnFlip.ts`).
- **Burger joint (done, M6):** a walk-in restaurant (`world/restaurant.ts`, `RestaurantBuilding.tsx`, placed by the side-job loop in `worldPlan.ts`): door to the road, a counter with two tills (McDonald's colors left, Burger King's right, a crew member each), a kitchen behind, booths, a tall table, a bin, menu boards, a roof sign with two giant burgers. Roof lifts and walls turn see-through when you step in (`useHallShell`, shared with the gym). E at a till opens the order screen (`ui/OrderPanel.tsx`, an exhibit-mode panel with id `order:<till>`; 1-6 pick items): a Big Mac or Whopper meal, plus fries, nuggets, milkshake, cola, chicken parmo. **Ordering a meal is the vote** (one meal per order; extras alone don't vote); it's kept in your browser and a tray with the order appears on the counter: E at the till picks it up (you carry it in front of you), E at a booth's gap puts it on the table and E again finishes the meal, E at the bin throws it away. Rules in `games/restaurant/logic.ts` (unit tested). Still no shared tally (needs a backend). Ideas: a drive-thru lane, staff that walk, a ticket number screen, Nathan's own pick on a board.
- **Left:** lighting/post, music, loading intro / flyover, Heimer's turrets, the gym's plank. (The real avatar, parkour moves, gym poses and climbing poses are done: see the Avatar section below.)

## M5 wrap-up (done 2026-10-06; tune all of these by playing)

- **Bloc park fix:** shelf routes now start at the shelf's height (they were 8 m down, inside the mountain). The Smash hobby sign and Nathan's grade notes on the boulders are gone (not every game needs an explanation).
- **Marathon:** start pad just past spawn, 8 checkpoint flags round the ring (in order, no shortcuts), the car disqualifies you. Sonic runs a 53 s lap; beating him needs the inside line at a full run. Best time kept locally.
- **Dodge the skillshots (LoL, Ekko):** a rift in the meadow west of the trail. Skillshots from all round, a red line first, faster as you last; 3 HP; R = Chronobreak (back 3 s, +1 HP, 12 s cooldown, Ekko's ghost shows where). Score = time lasted. Heimer's turrets not done.
- **Burger vote:** replaced in M6 by the walk-in burger joint: you vote by ordering a Big Mac or Whopper meal at a till (see M6 above). Your pick is remembered in your browser (no shared tally: that needs a backend).
- **Gym:** a walk-in hall (20×14 m, door to the road via a spur, roof lifts and walls turn see-through when you step in) outside the ring road behind the workshop (layout in `world/gym.ts`, placed by `placeGym`). Inside: 3 benches (bench press on the beat: F in the green zone lifts a rep, +5 kg; the zone narrows and the cursor speeds up; 3 misses end the set), 2 pull-up towers (same rhythm, reps are the score, own best), 2 squat racks (same rhythm, kg), 3 treadmills side by side (30 s sprint: tap F fast, belt stripes scroll with your speed, distance is the score, own best), and a decorative dumbbell rack. Plank not done.
- **Gym, character poses (DONE 2026-10-07, see Docs/STATUS.md):** show the player lying on the bench, hanging from the pull-up bar (pulling up with each rep), squatting under the bar, and running on the treadmill (matching the belt speed). Today the walker just stands beside or on the station.
- **Parkour course:** behind the mountain (~155°), crates, a beam and a finish platform, timed; touching the ground is a fall. Rises ≤ 0.45 m, gaps ≤ 1.6 m (checked with the real jump). The moves themselves (vault, ledge climb, wall kick) are done (2026-10-07).

## M5: the bloc park (done 2026-09-30; tune by playing)

- Seven boulders graded N1–N7 spread round the mountain's shelf (Nathan's idea: up the bouldering wall; N1–N5 east of the arena, N6–N7 west), each backed to the cliff edge and facing the mountain, so the valley is behind the boulder. You jump off the top when you send one, landing beside it. Each is each in its own circuit color, the old circuit colors of Nathan's gym: yellow, green, blue, red, white, orange, purple (he isn't sure of the order of the last two).
- Each problem is a chain of holds climbed in order (`Route.sequence`), so a grade's moves are its moves: 3 for N1 up to 15 for N7. Sideways holds sit below your center, so they need ←/→; Down can't traverse.
- A grip meter (`games/climb/grip.ts`): hanging drains it, faster on harder, steeper problems; every move costs a little; jugs (the bigger holds) give it back. Run out and you fall.
- Tuned by test: a slow climber (0.9 s a move) tops N4, a steady one (0.6 s) tops N5 (Nathan's grade), and only a quick one resting on jugs sends N6–N7.
- Nathan's story is on each prompt: N1–N4 "he climbs these", N5 "his first, on 28 Sept 2026", N6–N7 "his next projects". Your best time per problem is kept in your browser, and sending N5 or above says how it compares to Nathan.
- All boulders are one mesh (2 draw calls with shadows); their holds are the mountain's StaticHolds.
- The mountain, the wall and the practice boulders are unchanged (no grip).

## Fight system (2026-12-07; design in Docs/designs/fight-system.md)

1. ~~Fight core + lock-on + your moves (combo, heavy, roll, shield, hit reactions) in the Smash fight.~~ Done 2026-12-07.
2. ~~The Smash opponent as an animated character, her AI on the core.~~ Done 2026-12-21: **Mira**, a street painter (our own character, `scripts/build-painter.ts` → `public/models/painter.glb`, same skeleton as the avatar), wall brush combos, paint shots in bursts, a dash, rolls and shield, punishes; a paint can that empties (`TANK`) and a crouched refill (the punish window); her can in the HUD. Your roll goes toward the keys you hold (sides, back, forward) and the body turns into it.
   - Tune by playing: `TANK`, `BURST`, `REACT`, `BRUSH` timings (kits.ts), her decide() odds, `FOE_KEEP`.
   - Left: her brush swing has no trail/effect yet; she has no edge-guarding; the waiting pose is just Sword_Idle.
3. Arsenal: unlocks saved, 1-4 to equip, weapons in the hands, training dummies, weapons hitting toys (HP bars).
   - Done 2026-12-21 (part 1): `games/fight/arsenal.ts` (pure, tested) + `core/arsenal.ts` (saved in localStorage "arsenal"); fists always, pistols from beating the barrier, Mira's brush from beating Mira, the blade slot for step 4; keys 1-4 / the bar at the bottom right (`ui/ArsenalBar.tsx`, an "unlocked!" note); the brush built into avatar.glb (skinned to the right hand, shown when equipped); the Smash fight uses the equipped weapon's moves (`kitOf`).
   - Done 2026-12-21 (part 2): three straw training dummies beside the Smash arena's pad (`games/dummies`: logic tested, view mounted in SmashToy); near them F swings what you hold on the fight core (combo, heavy, roll, block) or shoots with the pistols (a tracer); HP bars; knocked down, they get back up. E2E: "training dummies by the arena".
   - Done 2026-12-22 (part 3): your weapons anywhere (`games/armed/view.tsx`, mounted in App): walking free, F swings what you hold on the fight core (fists too), Q rolls and V blocks anywhere, the pistols shoot along where you face (held: every `PISTOL.every` s) and are in your hands everywhere (`world/Pistols.tsx`, arms up for 1.6 s after a shot). What gets hit: `bodies.targets` (pure picking in `games/fight/targets.ts`); the dummies (now solid: colliders), the barriers (a melee weapon in the barrier fight swings at them instead of shooting: `strike()`, 3 core points = 1 HP; your roll's i-frames make a slam miss), the snake (a hit cuts it there: `cut()`), the life floor (the brush paints a glider, anything else clears a 3x3: `strikeCells()`). Touch: Attack/Shoot, Roll and Block buttons when walking free; the arsenal bar's slots are the 1-4 buttons. E2E: "your weapons anywhere".
   - Left: the gauntlet has no targets of its own (nothing to hit there; its snap already reaches the toys); swings have no trail effect; the barrier with fists equipped still means pistols (its first fight gives you them).
4. ~~The rift's duel.~~ Done 2026-12-22: **Kairo**, a time-bending duelist (our own character: `npm run duelist` → `public/models/duelist.glb`, navy greatcoat, brass clock-face pauldron, an hourglass on his back, his hourblade). Last `DUEL_AT` (20 s) of the skillshots and he steps in from the rift's edge, where he watches you dodge. Rules in `games/duel/logic.ts` (pure, tested): his hourblade on the fight core (`BLADE` kit: cut, crosscut, finisher; charged rend), a gear-ring thrown out and back (hits each way; a roll lets it by, a block halves it), a dash-strike after a telegraphed windup (an amber line), a slowing field (a ring that goes live after 0.8 s; inside, your moves crawl), a blink (to dodge your swing, or to close in), one rewind when knocked out (3 s back, 30% HP). HP bars (you 100, him 140); your R still rewinds you in the duel (+15 HP). Beat him: his hourblade is yours (slot 4, shown in hand, `BLADE` moves). The intro banner says Nathan mains Ekko. Test hook `riftSkip(calm)`; e2e "the rift's duel".
   - **Difficulty (Nathan, 2026-12-22): keep him hard.** Bare fists are meant to struggle; no lock on the duel. Lose with fists in hand and the banner nudges: "other fights leave a weapon behind" (only fists unlocked) or "keys 1-4" (weapons unlocked, fists held). `WeaponNudge` in `ui/RiftHud.tsx`.
   - **No stun-lock up close (2026-12-22):** he used to re-cut every ~0.6 s at point blank (each cut stuns 0.38 s: stunned 57% of the time, no way out). Now he pauses `SWING_GAP` between close cuts, backs off for `ESCAPE.breather` after `ESCAPE.chain` hits in a row (or his finisher), and Q while stunned rolls you out (`ESCAPE.cooldown` 3 s). Tune by playing.
   - **Nathan's play notes (2026-12-22), done:** his hits (blade, ring, dash) only make you flinch (`FLINCH` 0.15 s); his field is the stun, like Ekko's W: once live, if he steps or blinks into it while you're inside, it bursts and stuns you `FIELD.stun` (1.1 s); get out during its 0.8 s delay. His AI goes for it. The roll-out-of-stun escape is gone (no longer needed). With the pistols equipped, F shoots in the duel (`SHOT`: 32 m/s, 3 damage; he blinks/rolls/blocks when he's on your line); e2e "the rift's duel with the pistols in hand".
   - **Pistols (2026-12-22):** modeled into avatar.glb (`PistolL`/`PistolR`, rigid on the hand bones), so they turn with the hands while running; `world/Pistols` only aims the arms now (its own boxes stand in without the avatar). Bullets everywhere are the barrier fight's glowing balls (`world/Bullets`) that fly at 32 m/s, the hit landing on arrival; the line tracer is gone.
   - **More play notes (2026-12-22), done:** weapon switches mid-duel follow (`equip`: the pistols shoot at once, a new kit once you're idle); the fight clips load once the rift starts (and whenever a weapon's in hand), not when Kairo steps in, so slow connections don't fight without animations; the hourblade is now a big flat paddle swung like a bat (blunt squared tip, brass gear guard and pommel, slate body, amber channel and a clock face; `hourblade` in scripts/lowpoly.ts, also Kairo's), carried low at your side between swings (`BLADE_CARRY` in Avatar.tsx) so the run no longer puts it through your head.
   - Tune by playing: `RING`, `DASH`, `FIELD`, `BLINK`, `REACT`, `FOE_HP`, `HIS_MELEE`, `DUEL_AT`.
   - Left: no touch button for R (the rift never had one); his ring and field have no sound of their own beyond the shared ones.
5. Tuning by playing, sounds, hit effects (flash, hit-stop, camera shake).
   - Done 2026-12-22 (effects and sounds): `core/impact.ts`: a landed hit holds the fight still a few frames (`STOP`, through `fightDt()` in the Smash, duel and anywhere views), the camera shakes (`SHAKE`, in FollowCamera; none with reduced motion), and the opponent flashes white (`flashOf`, Character's `flash`). New synthesized sounds: `heavy`, `block`, `roll` (core/sfx.ts). The barrier only shakes on a barrier down or a slam on you (every bullet is a hit).
   - Left: tuning by playing (Nathan); a trail on swings; distinct sounds per weapon.

- Smash rules only in the Smash fight; every other fight uses an HP bar (Nathan, 2026-12-07).
- **Fixed 2026-12-21:** the avatar could freeze in its T-pose at spawn (about half the loads after step 2): the fight clips arriving changed the clip list, drei stopped and uncached every action, and the avatar held on to a dead one. Avatar and Painter now restart an action that's no longer scheduled.
- Standing still in her ink pushes you out of the arena (each hit pushes): fine in real play, watch it when tuning.

## M5: the Smash fight (done 2026-09-30; tune by playing)

- On the mountain shelf's arena (up the bouldering wall): you against the purple Inkling (Nathan's main; real names are fine, he said). Smash rules: hits raise the damage %, the higher it is the farther a hit launches, and you lose a stock by going off the cliff edge. 3 stocks each.
- You: F or a click jabs; hold F to charge a smash attack (up to 20%, much more knockback).
- Her: she keeps her distance and sprays purple ink (2%); up close she winds up a roller dash (9%, a launch; read the windup and back off). Knocked off, she jumps back once, but only if she isn't still flying outward fast.
- Rules in `games/smash/logic.ts` (unit tested), her low-poly model and the fight in `games/smash/view.tsx`, the Smash-style damage cards in `ui/SmashHud.tsx`. `world/arena.ts` tells shelf, wall (the mountain, the arena's sides) and drop apart.
- Replaced the "break the targets" idea (Nathan wanted a fight against a Smash character).
- **Next ideas:** her hit sounds and "GAME!" voice (M6 sound), a bigger launch effect, Sonic as a second opponent.

## M5 facts from Nathan (2026-09-30)

- **Climbing:** his gym grades blocks N1 to N7 (maybe up to N9/N10). He climbs N4s and sent his first N5 on Monday 2026-09-28. The mountain's routes can use that scale:
  - N1–N4 as the warm-ups
  - an N5 marked as his latest send
  - N6/N7 as his next projects (the score to beat is his own)
- **Smash:** main Inkling, second Sonic (like the agent). The summit target challenge can be Inkling-flavored, e.g. ink the targets.
- **LoL:** mid laner (ADC second). Mains: Ekko, Heimerdinger, Tristana (a bit of Malzahar); on mobile, Mel and Ryze. If one has to be picked: Ekko or Heimer. Challenge ideas:
  - Ekko: dodge skillshots with a one-time rewind
  - Heimer: place turrets to hold a lane

## Gym (building and stations done in M5/M6; tune by playing)

- **Why:** Losing weight has been part of Nathan's journey since December 2025: a personal, true story for the hobbies side. Nathan raised it on 2026-09-29.
- **Done:** a walk-in hall with a road spur, and a station per exercise (see "Gym" in M5 wrap-up): bench and squat rhythm reps, pull-ups, treadmill sprint, a decorative dumbbell rack. Each station keeps its own best locally.
- **Still open:**
  - a plank hold: hold a key while the bar wobbles
  - (done 2026-10-07) the player's pose on each station
  - a before/after "journey" board with the true numbers, only if Nathan wants to share them

## Parkour (movement, 2026-09-30)

- **What:** Parkour moves for the walker (done 2026-10-07, see Docs/STATUS.md; Nathan used to do parkour):
  - an automatic vault over low obstacles
  - climbing up onto ledges and boxes
  - a wall jump
  - plus a small parkour course (crates, rails, walls) with a timer and a best time
- **Why:** A true hobby, and it makes getting around the world fun on its own.
- **Cons:** The movement controller (ecctrl) is the riskiest code in the project (M0 was built around it). Each move needs its own "can I vault this?" check from the plan's boxes, and e2e tests like the climbing ones.
- **Milestone:** M5, next to climbing on the mountain. The course could sit on the trail or in a town square.

## Shredder & laser cutter (done 2026-09-30)

- The `arduino-shredder` project is now a machine (`display: "shredder"`), modeled on Nathan's Tinkercad design. E feeds it a sheet:
  - the gantry homes X then Y (`homeMotors()`)
  - `cutPaper()`'s path burns a cross (laser only on the cutting moves; 1500 steps a side at 1 ms, 0.5 s pauses, sped up 2×)
  - the quarters drop into the shredder, and the IR sensor starts the rollers turning opposite ways (blue LED)
  - the ultrasonic check fills the basket; after 4 sheets the red LED means full, and E empties it
- Rules in `games/shredder/logic.ts`; the box in `world/Buildings.tsx` (shredderParts); the moving parts in `games/shredder/view.tsx`, which share `games/shredder/layout.ts`.
- Its panel shows the Tinkercad render and plays the gantry prototype video (trimmed past the laptop and hand, no sound). Projects with `video` now play it in their panel, Sonic's included. The circuit diagram Nathan shared is howtomechatronics' and stays out of the repo.

## Avatar pass (M6): arms

- DONE 2026-10-06: the real avatar has its own arms (`Arm` draws nothing now). DONE 2026-10-07: pistols, the gauntlet glove and the tray follow the real hands. (Old note: held props follow the body's real rotation (`followBody`). Arms were simple cylinders to the pistols; the gauntlet replaces the left arm. Nathan: "a bit better, maybe we'll make it better when creating the avatar". Revisit with the real avatar (proper shoulders, a grip pose, the gauntlet fitted to the forearm).)

## Mindhand: the mind-controlled robotic hand (gauntlet done 2026-09-30; tune by playing)

- **What it is:** the existing `mind-controlled-arm` secret. Nathan's bac SI project (2013): a white robotic hand on a wooden base. An Arduino reads a NeuroSky MindWave headset byte by byte (the SDK didn't support Arduino).
  - Attention (0–100) is read in thresholds (30/40/50/60/70) that light 5 LEDs (green → yellow → red) and close the hand in steps.
  - The servos run faster the more you focus (5–16 ms per step, `millis()` instead of `delay()`).
  - An eye blink, filtered out of the raw signal with a running average, acts as a button (stop, hold, one finger).
  - The fact text is updated. The source is in `~/Downloads/Projet SI…` (presentation, dossier, `.ino` files, photos); none of it is copied into the repo.
- **Nathan's take (2026-09-30):** he sees it as a power gauntlet, Thanos-style, even if that's not what it did. The 5 LEDs become 5 stones.
- **Next:** give the secret a model (the hand on its base, the headset) and make it a gauntlet you put on:
  - **Charge:** hold a key to concentrate. A noisy attention meter (like the real headset) climbs, and each threshold (30/40/50/60/70) lights the next stone. A tap ("blink") locks the current level.
  - **Snap:** with all five lit, one snap. In a barrier fight, half the herd turns to dust (the counter to a 40-barrier herd, and a reason to find both secrets). Otherwise, half the loose props dust away for a few seconds, then drift back.
  - **Keep it:** you keep wearing it as a glowing glove; the snap recharges slowly.
  - **Done:**
    - Rules in `games/gauntlet/logic.ts` (unit tested). Each toy registers in `bodies.snapTargets`: the fight dusts half the standing barriers (a lone one loses half its HP), the snake loses half its body, the life grid half its cells.
    - Keys: hold C, tap B (same place on AZERTY and QWERTY); Focus and Blink buttons on touch. You can't shoot while concentrating.
    - The hand stands on a stone plinth, 3 m from the crystal. `GauntletHud` shows the stones, the attention meter and a white flash per snap. e2e: `toys.spec.ts`.
  - **Still open:** a photo of the real hand in its panel (no people in the two shots of it on its base).
- **Photo:** the two photos of the hand on its base (no people in them) could go in its panel, after a check.
- **Milestone:** M4 (hardware builds, with the Arduino shredder).

## Fast-food restaurant: Big Mac vs Whopper (building in 2026-09-30; interaction in M5)

- **In:** `sideJobs` in resume.json: part of the journey, never listed on /resume. The burger joint stands on the road just before Cenareo City (McDonald's was before High Testing, Burger King after; office districts have their lunch spots). It has a sign and a panel, and is now a walk-in restaurant (see M6 above).
- **M6:** now a walk-in restaurant where ordering a meal is the vote (see M6 above).

- **What:** A burger joint where Nathan worked at both McDonald's and Burger King. Visitors pick a side, Big Mac or Whopper, and see the tally.
- **The stats question:** GitHub Pages is static, so a shared tally needs a tiny backend. Options:
  1. **Per-visitor only** (localStorage): your own vote, plus a fixed "Nathan's pick". No backend, ships today.
  2. **A counter endpoint:** e.g. a Cloudflare Worker with KV on the free tier: two counters, one vote per browser, rate-limited. That's a small service to own. It stores no personal data, but it's the site's first outside dependency and needs a privacy note.
  - Recommendation: ship 1, then add 2 if Nathan wants the live tally (M6 or later).
- **Milestone:** M4/M5 for the building and the choice; the shared tally later.

## Marathon round the ring road (2026-09-30)

- **What:** A timed run with a start/finish arch: one lap of the ring road (~2πR, about a minute at running speed), checkpoints, and a local best time.
- **Twist:** the Sonic agent is a runner too. A ghost runs the lap beside you ("race the agent"), which folds in the "race against the Sonic agent" stretch below.
- **Milestone:** M5, or M6 for the ghost's polish.

## Philippines references (2026-09-30)

- **What:** Set dressing around CaZa de Pinoy, CaZa Events and the wedding chapel, so that corner of the workshop reads as a little Philippine neighborhood:
  - a jeepney (parked, maybe a drivable skin for the car)
  - a tricycle
  - parol star lanterns
  - a sari-sari store window
  - mango and banana trees
  - bunting in flag colors
  - a basketball hoop
- **How:** kit pieces or simple built geometry, placed by `worldPlan.ts` around those three buildings and kept clear of signs and paths.
- **Milestone:** M6 (art and feel), sooner if wanted.

## England references (2026-09-30)

- **What:** A nod to Nathan's two years in England at 19, with no Mormon church or missionary reference:
  - a red phone box
  - ~~a pillar post box~~ (removed in M6)
  - a double-decker bus
  - a pub-style hanging sign
  - maybe a drizzle cloud that follows you for a few seconds
- **Where Nathan lived (2026-09-30):** Teesside and County Durham: Hartlepool, Peterlee, Middlesbrough. His favorite food there: the chicken parmo. A "Teesside corner" could have:
  - a finger signpost to Hartlepool, Peterlee and Middlesbrough
  - ~~a small Transporter Bridge~~ (removed in M6)
  - the Apollo Pavilion (Peterlee's concrete sculpture)
  - a nod to Hartlepool's marina and its old tall ship
  - a takeaway with a "Chicken Parmo" board (done, M6)
  - a row of terraced brick houses
- **Easter egg from his photos:** a mannequin with a pink wig on a bench, holding a phone and a can, a takeaway box beside it. Only the mannequin and the parmo box: no book, no badge.
- **Photos:** Nathan shared two (the bench, his first flat). Both show missionary items (a Book of Mormon, a name badge, "Area Book" binders), so they are design references only and never go in the repo. The flat's red/grey/white striped wall with a Union Jack could inspire an interior or a wall texture.
- **Open question:** decor only, or also an exhibit (a sign with a line of text)? If an exhibit, Nathan picks the wording.
- **Milestone:** M6 for decor, or with the high school/early-life entries if it becomes an exhibit.

## High school entry + hidden easter eggs

- **What:** Add "Bac S, Sciences de l'ingénieur, option ISN" as a study, plus two hidden off-road spots:
  - the robotic arm that opens and closes, driven by a NeuroSky MindWave headset
  - the high school 3D game
- **Why:** Rewards exploring the ring valley ("too linear" feedback), and these are Nathan's earliest builds.
- **Pros:** Gives the off-road hills and footpaths a reason to be explored, and they're fun, memorable discoveries.
- **Cons:** Hidden content needs a light hint (e.g. a trail of stones), or nobody finds it.
- **Context:** Needs the school name, city and years. Easter eggs would be a new exhibit kind (`secret`) placed by `worldPlan.ts` in hill gaps, off the road.
- **Depends on / blocked by:** Nathan's high school details.

## Secret: the high school 3D game's barrier (done, 2026-09-30; tune by playing)

- **What:** the barrier (the enemy from Nathan's C/SDL/OpenGL game) stands dormant beside the `first-3d-game` crystal, which now has `"game": "barrier"`. E starts a fight.
  - You get an HP bar (5) and two pistols. F or a held left click fires (a touch Shoot button on phones), with a small auto-aim cone since the controls are tank-style.
  - Its arm points at the sky, hinged on the side of the yellow head with its foot around the head's middle, like the original game's. It wakes in 0.6 s, then hops after you at 6.2 m/s (faster than walking at 5.5, slower than running at 9).
  - In reach, it plants itself, tips the arm back and drops it forward onto you. The hit lands when the arm comes down (1 HP, then 0.9 s of safety), so running out from under it dodges. 20 hits beat it.
  - Beat it once and the rematch is a herd (6 HP each, 6 m/s ±15%) scattered all around you, 14 to 32 m out, one per slice of the circle. Each herd you beat doubles the next: 5, 10, 20, then capped at 40. A banner announces how many are coming. Auto-aim is 8°.
  - They never go through things. They follow a path-distance field over the snake's valley map (Dijkstra from your cell, 8 directions, no corner cutting, out to 52 m, ~3 ms, rebuilt at most 4×/s when you change cell), and they can't step into a blocked cell (they slide along).
  - They're hard to line up and backpedal: each swings wide on its own side while far (alternating sides, so a herd splits round both your flanks), weaves, and lunges (1.8× speed for 0.45 s) every few seconds when within 8 m.
  - The fight is instanced: 3 draw calls for any herd size. Driving off, opening a panel or going 80 m from its spot ends the fight.
  - Rules are in `games/barrier/logic.ts` (unit tested), the view in `view.tsx`, the HUD in `ui/FightHud.tsx`; e2e is in `toys.spec.ts`.
- **Open:** Nathan mentioned more easter eggs of this kind. Wins only count for the current visit; a win streak or a timer would be easy to add.

## M3 workshop exhibits: statues and live games instead of buildings

- **What:** Three workshop projects become interactive set pieces instead of plain buildings:
  - **Snake:** a snake statue on a pedestal with a button. Press it and a live snake leaves the statue and roams the whole valley, using A* to path to apples (the project's own algorithm). Press again to send it home.
    - **Apples (decided 2026-09-29):** many at once (around 12–20 across the valley, since it's big), not one at a time. The snake goes for the nearest by *path* length, and a new apple replaces each one eaten.
    - **Drop apples:** while the snake is out, each E press drops an apple at the player's feet, as many as they like: lay a trail and the snake follows it. Dropped apples are ordinary targets (nearest by path wins). A cap (e.g. 20 dropped at once, the oldest vanishing first) keeps spam from piling up. A* is shown live around buildings, trees and the mountain.
    - A count of 1 gives the classic one-apple game (same code).
  - **Game of Life:** a large grid set in the ground (walkable). Its button starts or pauses the simulation, and it reseeds itself when the pattern dies out or stabilizes.
  - **Sonic agent:** its button plays the agent's footage on *every* screen in the world at once (ring, video walls, billboard, totems). It reuses the shared synced-screen clock (`screenMaterial.ts`), the way Cenareo's synced players worked.
- **Why:** Nathan's ideas (2026-09-29). Watching the projects run beats reading about them, and the Sonic one ties the workshop back to the DOOH career.
- **How (sketch):**
  - Pure rules in `games/snake/logic.ts` (grid from `PLAN` obstacles, A*, step) and `games/life/logic.ts` (step on a torus), each with unit tests.
  - Rendering stays instanced (one draw call per kind).
  - The buttons are a new `Nearby` kind ("E Start"), placed beside the sign so the prompts never compete.
  - The Sonic footage becomes a `VideoTexture` fed into `syncScreenMaterial`.
- **Status (2026-09-30):** Snake and Game of Life are live.
  - Snake: BFS on a 2 m grid (every step costs the same, so it's Dijkstra) built from the plan by `world/snakeMap.ts`. There are 16 apples with glowing beacons, and E drops more (capped at 20). The statue button sends the snake home.
  - Life: a 24×24 torus opening on a pulsar and four gliders. It runs at 6 generations/s and reseeds after a short loop or 60 stale generations.
  - Both are covered by `e2e/toys.spec.ts`. `games/purity.test.ts` keeps each `logic.ts` free of three/react imports; it stands in for the ESLint rule.
  - Sonic: done. The project's `video` field (WebM VP9 first, H.264 MP4 fallback, 640×336, ~4.5 MB each, lazy on the first press) puts a button in front of the building. It plays on every screen via `setScreenVideo`, and pressing again gives the screens back to the slides. The source recording was cropped to the game (its title bar and desktop taskbar are gone).
- **Website buildings:** a project's `screenshot` (full-page capture in `public/media/`) replaces the slides on that building's own screens: fit to the width, scrolled down and back like someone browsing (`pageScreenMaterial`, same program). Its panel shows the capture linked to the live site. Done for all four (CaZa de Pinoy, LeaseMate, CaZa Events, the wedding site). A website building without a screen gets a totem for it. Captures are redacted before they go in (the repo is public): LeaseMate's welcome email is covered, and the invitation's guest name, date and venue are blurred.

## Stretch: race against the Sonic agent

- **What:** Turn the Sonic cabinet from a footage player into a race. The visitor runs a simple original side-scroller track while a "ghost" replays the agent's recorded run (positions over time) alongside them.
- **Why:** Nathan's idea. "Beat my AI" is a stronger hook than watching a video, and it fits the "score to beat" pattern of the hobby games (D7 results).
- **Pros:** The most memorable exhibit in the workshop, and it shows the ML work as something you play against rather than watch.
- **Cons:** Needs a playable platformer, which is a lot of work. The ghost also needs position data. Recorded video alone isn't enough; export the agent's x/y per frame from the training runs.
- **Context:** v1 ships footage + reward curve only (exhibit table). Keep the race track original and unbranded, because playable Sonic assets carry much more takedown risk than footage (see the D23 accepted risk).
- **Depends on / blocked by:** The M3 Sonic cabinet shipped as footage first, the `logic.ts`/`view.tsx` convention (9A), and a per-frame position export from the training runs.

## Zone-reach analytics

- **What:** Send anonymous `zone-entered` (career / workshop / hobby) and `exhibit-opened` (exhibit id) events, using privacy-friendly static-site analytics such as GoatCounter (no cookies).
- **Why:** The world is explore-only. Its biggest risk is visitors never finding a zone. Playtesting with 3 friends (success criterion in `Docs/designs/playable-resume-world.md`) is too small a sample, and this is the only real-world check that signposting works.
- **Pros:** Real data on the boldest design decision. It needs only one call site.
- **Cons:** Adds a third-party script and needs a short privacy note on `/resume`.
- **Context:** Hook it into the mode FSM's `transition()` function (eng review decision 1A), so every zone and exhibit transition is tracked from one place. Don't sprinkle calls through components.
- **Depends on / blocked by:** The mode FSM (1A) and the M1 world blockout (zones must exist).

## Avatar and animation backlog (2026-10-07)

- **Done:** own low-poly avatar (`scripts/build-avatar.ts`, Nathan's look, smooth spine-skinned torso), free UAL animations, props on the real hands, gauntlet arm variant, gym poses (bench, squat, pull-up, treadmill), parkour (vault, mantle, kick, anywhere), climbing poses (see Docs/STATUS.md; Nathan: "good for now").
- **Customization picker UI:** the look store (`core/look.ts`) exists; add a screen for hair, beard, glasses, top and colors.
- **Climbing glitches left:** the inclined mountain section (body lies along the face; limit the lean if it reads as laying), feet are not checked against the rock, two crossed-feet moves on the summit slab, ~3-5% of mountain samples with head or a calf in a rock bulge.
- **The red "Bouldering" sign** blocks the camera at the wall's base.
- **Gym plank** (hold a key while the bar wobbles), **pistol clips** (aim/fire poses), **foot sliding** in locomotion, **slide and roll moves** (free clips exist), **parkour timing** tuning in real play.
