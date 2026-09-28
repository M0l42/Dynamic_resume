# DESIGN.md — Playable Resume World

This is the source of truth for the look and voice of the 3D world, the UI layered over it, and `/resume`.
It comes from `/plan-design-review` on 2026-09-28, decisions D10-D15. See `Docs/designs/playable-resume-world.md`.

## Art direction: golden-hour diorama (D10)

- **Lighting:** a low, warm key light (~4500K) from the west, with a cool blue fill. Exponential fog is tinted toward the horizon color.
- **Shading:** flat-shaded low poly with no outlines. The world should read through strong silhouettes.
- **Post-processing:** ACES tone mapping. Bloom applies to emissive screens only. No vignette, chromatic aberration or film grain.
- **Anchor (D6):** the mountain is the tallest silhouette and is visible from every zone. Cenareo City's screens are the secondary pull.
- **Avoid:** night and neon scenes, glowing edges, purple gradients, and the cream + serif + terracotta look.

| Token | Hex | Use |
|---|---|---|
| `sky.warm` | `#F2B880` | Sky gradient at the horizon (apricot) |
| `sky.cool` | `#7FA7C9` | Sky gradient at the zenith, fill light tint |
| `terrain` | `#8FA876` | Hills, grass (sage) |
| `rock` | `#5B6272` | Mountain, stone (slate) |
| `snow` | `#EEF1F4` | Summit, highlights |
| `zone.career` | `#FFF4D6` | Warm LED white: Cenareo screens, career accents |
| `zone.workshop` | `#C8743A` | Copper: workshop accents |
| `zone.hobby` | `#D6453D` | Summit flag red: hobby accents |

## UI tokens (HUD, prompts, exhibit panels) (D11)

- **Fonts** (self-hosted, subset):
  - Bricolage Grotesque for display: names and zone titles.
  - IBM Plex Sans for UI and body text, at 16px minimum.
  - JetBrains Mono for dates, stats and times.
- **Panel surface:** `#2B303A` (slate). Text `#F4F1EA`. Secondary text is slate-tinted `#B9BDC6`, never neutral gray.
- **Accent:** the current zone's color (see the table above). Use one accent at a time.
- **Spacing:** a 4px scale (4, 8, 12, 16, 24, 32, 48).
- **Radius:** 6px everywhere, and no pill-everything.
- **Browser surfaces:** themed focus ring (2px, zone accent, 2px offset), selection color, caret and scrollbar. Nothing is left at browser defaults.
- **Contrast:** 4.5:1 minimum for all text. Touch targets are at least 44px.

## /resume (D11)

- **Page:** background `#EEF3F7` (pale sky), text `#2B303A`, with the same three fonts.
- **Sections:** each section is marked with its zone color: career, projects, hobbies.
- **Layout:** a single reading column of 65-75ch, and it must print cleanly.
- **Styling limits:** no hero, no cards, no decorative motion.

## Voice (D14)

- **World register** (prompts, signs, errors, results, finale): warm and a little witty.
  - Prompts are 3 words or fewer. Results are 12 words or fewer.
  - Do: "Out of order, back in a sec" · "So close, Nathan did it in 0:38"
  - Don't: "An unexpected error occurred" · puns inside achievements
- **Panel register** (content): concise and factual, with no jokes.
  - Do: "Built the scheduling engine for 2,000+ screens"
  - Don't: "Crushed it at scheduling 🚀"

## Avatar (D15)

- **Character:** a low-poly likeness of Nathan with 2-3 recognizable traits, colored in the world palette. It has a climbing-gear variant for the wall.
- **Reuse:** it doubles as the profile and social image.
