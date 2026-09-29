# TODOS

## Gym (new building + mini-game)

- **What:** A gym the visitor can walk into and work out in, as a new mini-game.
- **Why:** Losing weight has been part of Nathan's journey since December 2025. It's a personal, true story that fits the hobbies side.
- **Pros:** A human, relatable exhibit that isn't about code, and a natural home for a light fitness mini-game.
- **Cons:** It's another mini-game to design and build. The first step is choosing its mechanic and where it sits (hobby side vs. a town).
- **Context:** Nathan raised it on 2026-09-29 and wants to decide details after resting. It would be a new `place`/exhibit kind with its own lazy mini-game chunk (exhibit registry), following `logic.ts`/`view.tsx` (9A).
- **Depends on / blocked by:** Nathan's go-ahead and mechanic choice; the M3 mini-game convention.

## High school entry + hidden easter eggs

- **What:** Add "Bac S, Sciences de l'ingénieur, option ISN" as a study, plus two hidden off-road spots:
  - the robotic arm that opens and closes, driven by a NeuroSky MindWave headset
  - the high school 3D game
- **Why:** Rewards exploring the ring valley ("too linear" feedback), and these are Nathan's earliest builds.
- **Pros:** Gives the off-road hills and footpaths a reason to be explored, and they're fun, memorable discoveries.
- **Cons:** Hidden content needs a light hint (e.g. a trail of stones), or nobody finds it.
- **Context:** Needs the school name, city and years. Easter eggs would be a new exhibit kind (`secret`) placed by `worldPlan.ts` in hill gaps, off the road.
- **Depends on / blocked by:** Nathan's high school details.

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
- **Already in (M1, static):** the snake statue (`display: "snake"`) and the life grid with a frozen pulsar and gliders (`display: "life"`, walkable) stand in the workshop. M3 adds the buttons and brings them to life.
- **Depends on / blocked by:** M3. Needs the Sonic footage file (and its size budget).

## Stretch: race against the Sonic agent

- **What:** Turn the Sonic cabinet from a footage player into a race. The visitor runs a simple original side-scroller track while a "ghost" replays the agent's recorded run (positions over time) alongside them.
- **Why:** Nathan's idea. "Beat my AI" is a stronger hook than watching a video, and it fits the "score to beat" pattern of the hobby games (D7 results).
- **Pros:** The most memorable exhibit in the workshop, and it shows the ML work as something you play against rather than watch.
- **Cons:** Needs a playable platformer, which is a lot of work. The ghost also needs position data. Recorded video alone isn't enough; export the agent's x/y per frame from the training runs.
- **Context:** v1 ships footage + reward curve only (exhibit table). Keep the race track original and unbranded, because playable Sonic assets carry much more takedown risk than footage (see the D23 accepted risk).
- **Depends on / blocked by:** The M3 Sonic cabinet shipped as footage first, the `logic.ts`/`view.tsx` convention (9A), and a per-frame position export from the training runs.

## Visual mockups before M2

- **What:** Run `~/.claude/skills/gstack/design/dist/design setup` (it needs an OpenAI API key). Then generate 3 variants each of three screens and approve them on a comparison board:
  - the spawn view (golden hour, mountain anchor, corner HUD)
  - the exhibit panel (slate panel, D5 content order)
  - `/resume` (DESIGN.md tokens)
- **Why:** `/plan-design-review` ran text-only because the designer had no API key, so AI slop and design-system alignment stopped at 8/10. M2 locks the art style.
- **Pros:** Catches problems like "the slate panel feels heavy over golden hour" before any 3D art exists.
- **Cons:** Needs an API key and costs a little per generation.
- **Context:** The briefs come straight from D10, D11 and D13 in `Docs/designs/playable-resume-world.md` and from `DESIGN.md`. Save outputs to `~/.gstack/projects/Dynamic_resume/designs/`.
- **Depends on / blocked by:** An API key. It must happen before M2.

## Zone-reach analytics

- **What:** Send anonymous `zone-entered` (career / workshop / hobby) and `exhibit-opened` (exhibit id) events, using privacy-friendly static-site analytics such as GoatCounter (no cookies).
- **Why:** The world is explore-only. Its biggest risk is visitors never finding a zone. Playtesting with 3 friends (success criterion in `Docs/designs/playable-resume-world.md`) is too small a sample, and this is the only real-world check that signposting works.
- **Pros:** Real data on the boldest design decision. It needs only one call site.
- **Cons:** Adds a third-party script and needs a short privacy note on `/resume`.
- **Context:** Hook it into the mode FSM's `transition()` function (eng review decision 1A), so every zone and exhibit transition is tracked from one place. Don't sprinkle calls through components.
- **Depends on / blocked by:** The mode FSM (1A) and the M1 world blockout (zones must exist).
