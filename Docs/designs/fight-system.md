# Fight system: real fights, Ekko, unlockable weapons

Decided with Nathan on 2026-12-07. Replaces the Smash fight's jab/smash-only combat and grows the
rift's dodge game into a duel with Ekko.

## What Nathan asked for

- Fights that look like real fights: dodges, animations, a real fight mechanism.
- Smash (Inkling): keep the Smash rules (damage %, knockback grows with it, stocks lost off the edge).
- LoL: fight Ekko. The dodge game stays as the introduction to dodging, then Ekko arrives.
- Mini games unlock weapons, usable anywhere and in the other mini games: the pistols, Ekko's
  sword and his Timewinder, Inkling's brush.

## Opponents are our own characters (2026-12-21)

The fighters on screen are original characters built in code, with their own names, looks and
colors, not models of other games' characters: the Smash fight's opponent is **Mira**, a street
painter (wall brush, paint can on her back, purple paint); the rift's duel will be an original
time-bending duelist with his own kit. The games still nod to Nathan's hobbies (the Smash rules,
a LoL-style rift) and real game names stay in the text where they describe what he plays.

## Decisions

| Question | Decision |
|---|---|
| Controls in a fight | **Lock-on.** The camera locks on the opponent; W/S toward/away, A/D strafe round them. Walking outside fights is unchanged (A/D turn). |
| Smash rules | **Only in the Smash fight** (Inkling): %, knockback, stocks, with real moves on top. **Every other fight uses an HP bar** (Ekko, the barrier, training dummies, anything a weapon hits). |
| Rift | **Dodge, then Ekko**: survive the skillshots (teaches the dodge roll and Chronobreak), then Ekko arrives for a duel. Beating him unlocks his sword and the Timewinder. |
| Weapons outside games | **Toys and targets**: equip anytime; they hit everything that already reacts (barriers, snake, life grid, the gauntlet's snap targets), a few new training dummies, and they work in every fight. |

## Assets

All clips come from the free Quaternius Universal Animation Library already in `art/quaternius`
(CC0, the avatar's skeleton). Unused so far and needed here:

- Unarmed: `Punch_Jab`, `Punch_Cross`, `Melee_Hook`, `Melee_Hook_Rec`.
- Sword: `Sword_Idle`, `Sword_Regular_A/B/C` (+ `_Rec`), `Sword_Regular_Combo`, `Sword_Heavy_Combo`, `Sword_Dash`, `Sword_Block`.
- Defence and reactions: `Roll` (already shipped), `Idle_Shield_Loop`, `Idle_Shield_Break`, `Hit_Chest`, `Hit_Head`, `Hit_Knockback`, `Death01`.
- Ranged: `OverhandThrow` (Timewinder), `Spell_Simple_Shoot` (ink), the pistol clips (shipped).

Inkling and Ekko become characters on the same skeleton, generated in code like the avatar
(`scripts/build-avatar.ts` grows a character option: body proportions, hair, outfit, colors).
So every clip plays on them too. Weapons are small code-built meshes held in the real hands
(`world/Arm.tsx` already does this for the pistols and the tray).

## Architecture

```
src/games/fight/            pure (9A), unit tested
  fighter.ts                one fighter's state machine: idle, move, attack (startup → active → recovery),
                            dodge (i-frames), block (guard meter), hitstun, knockdown, ko
  moves.ts                  move data: clip, timings, reach/arc, damage, knockback, cancels, combo links
  weapons.ts                weapon data: fists, pistols, sword, Timewinder, brush (moves + specials)
  hit.ts                    hit tests (arc in front, projectile, area); a hit's damage goes to HP by default,
                            the Smash fight alone turns it into % and knockback
  ai.ts                     opponent brains: read your attacks, roll, block, punish, keep distance
src/games/smash/            Smash rules on top of fight/: %, launches, stocks, edge recovery
src/games/rift/             dodge phase (as today) → Ekko duel (HP, his kit)
src/core/arsenal.ts         unlocked weapons + the equipped one (localStorage), number keys 1-4
src/world/LockOn.ts         lock-on target for Walker and FollowCamera
```

- The player is still the real walker (physics). The fight logic says what the player is doing
  (rolling, attacking, stunned) and hands the view any forced motion (roll burst, launch).
- The avatar plays fight clips through a new override (`bodies.action`: clip, speed, once),
  above locomotion and below poses.
- Opponents are simulated in the logic (as Inkling is today) and drawn as skinned characters
  playing the clip their state names.

## Controls (keyboard; touch gets buttons)

| Key | In a fight |
|---|---|
| W/S | toward / away from the opponent |
| A/D | strafe round them |
| F / left click | light attack (tap again for the combo) |
| hold F | heavy attack (Smash: the charged smash) |
| Q (the A key on AZERTY) | dodge roll, invulnerable for a moment |
| right click / V | block (Smash: shield, breaks if held too long) |
| X | the weapon's special (Timewinder throw, brush ink roll, pistols' burst) |
| R | ultimate when the weapon has one (Ekko: Chronobreak) |
| Space | jump |
| 1-4 | switch weapon |

Hints show the key as printed on the visitor's layout (`navigator.keyboard.getLayoutMap()` where
available), since keys are matched by position.

## The opponents

**Mira (Smash rules; built in step 2).** A street painter: wall brush (BRUSH kit: swipe,
backhand, sweep; a charged slam), paint shots in bursts of 3, a dash after a readable windup.
Everything paint costs paint from her can (`TANK` in games/smash/logic.ts); low and with room,
she crouches to refill, open to a punish; the HUD shows her can. Her AI (`decide`): reacts to
your attacks after `REACT` (roll away, roll aside, shield, sometimes a trade), punishes whiffs,
swipes up close, dashes from mid range, shoots at range. Beat her: **brush unlocked**.

(The original plan, for the record:) Brush/roller and ink shots. Moves: brush combo (3 hits), roller dash
(read the windup), ink shots at range, shield, roll away from your smash, edge recovery. Hits
raise %, launches grow with %, off the edge loses a stock. Beat her: **brush unlocked** (wide
swing, paints the ground; you move faster on your own ink).

**Ekko (HP, LoL style).** Dodge phase first (today's game). Then Ekko: sword combos, Q Timewinder
(thrown, slows, comes back), E Phase Dive (dash in and strike), W Parallel Convergence (a zone
that stuns after a delay: leave it), passive Z-Drive (the third hit on you bursts), R Chronobreak
when low (back to where he was, healing). Beat him: **sword and Timewinder unlocked**.

**Barrier.** Already gives the pistols; they join the arsenal.

## Build order (each step playable on its own)

1. **Fight core + lock-on + your moves.** `games/fight` (fighter, moves, hits) with tests; lock-on in
   Walker and FollowCamera; fight clips on the avatar; your side of the Smash fight uses it
   (combo, heavy, roll, shield, hit reactions). Inkling still the old model.
2. ~~**Inkling rebuilt**~~ **Mira** (our own character) as a skinned character with her brush,
   her paint can, and her AI on the core; your roll goes any direction. Done 2026-12-21.
3. **Arsenal**: unlocks, equip keys, weapons in the hands, training dummies, weapons hitting toys.
4. **Kairo** (done 2026-12-22): our own time-bending duelist, his kit (gear-ring, dash-strike, slowing field, blink, one rewind), the rift's dodge-then-duel flow.
5. Tuning by playing, sounds, hit effects (flash, freeze frames, camera shake).
