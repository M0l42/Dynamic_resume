# TODOS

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
