# Technical Fowl: handoff and architecture

Read this file first when you resume work in a new session. `docs/DESIGN.md` holds the gameplay
contract (controls, rules, attributes, streaks). `README.md` is the player-facing summary.

Last update: 2026-12-29, at commit `72b7237`.

## Where things are

| Item | Value |
|---|---|
| Local checkout | `/Users/tedmccormick/personal/dunkings` (the folder still has the working title) |
| Remote | `git@github.com:edwardmccormick/technical-fowl.git`, public, branch `main` |
| Stack | TypeScript, Vite, Canvas 2D, vitest. No runtime dependencies, no asset files |
| Dev server | `npm run dev` (port 5199). Preview entry `technical-fowl` in `/Users/tedmccormick/personal/.claude/launch.json` |
| Tests | `npm test` (349 tests, about 20 s). `npm run build` typechecks and bundles |
| Saves | Browser `localStorage`, key `technicalfowl.save` (plus `.staging` and `.backup`) |

URL flags: `?watch` runs CPU against CPU at once. `?quick` puts player 1 and a CPU teammate
against The Geese at once.

## What the game is

Two-on-two arcade basketball played by anthropomorphic birds, in the spirit of 1990s arcade
basketball. Three buttons (turbo, shoot/block, pass/steal), no fouls, alley-oops, double dunks,
individual fire ("ON FRYER") and team fire ("TEAM FRYER"). The league, teams, birds, art, sound
and text are all original. Create-a-player is "Build-a-Bird". The career ladder is "The Pecking
Order". The final boss is a pair of Canada geese with no special abilities.

Credits text: "Published by Steady State Systems. Developed by Unlicensed Waterfowl."

## Architecture

One rule shapes the code: the simulation is a pure, deterministic state machine, and everything
else reads its state.

```
input (keyboard, gamepads) ─┐
                            ├─> PadInput[4] ─> sim.stepMatch(state) ─> GameState + events
ai (CPU players) ───────────┘                                            │
                                                  ┌──────────────────────┤
                                                  v                      v
                                   gfx.matchRenderer (reads state)   audio.handleEvents
```

- The sim runs at a fixed 60 ticks per second (`src/app/loop.ts` accumulates time and renders with
  an alpha). The sim uses only `state.rngState` for randomness. `GameState` is plain JSON.
- CPU players produce the same `PadInput` as a human. The AI never writes game state.
- Renderers create canvases only through `src/gfx/canvas.ts`, so every renderer also runs in Node
  with `@napi-rs/canvas`. That is how the headless tools make PNG files.
- The internal resolution is 480x270, scaled by an integer factor with nearest-neighbor sampling.
- World units are feet. `src/shared/projection.ts` is the only world-to-screen mapping.

### Modules

| Path | Lines | Purpose | Entry points |
|---|---|---|---|
| `src/shared/` | 300 | Contracts: attributes, species ids, `MatchSetup`, `PadInput`, RNG, court geometry, projection | `types.ts`, `court.ts`, `projection.ts`, `rng.ts` |
| `src/sim/` | 3300 | Match simulation | `createMatch`, `stepMatch`, `startNextPeriod`, `substitute`, `SIM` (all tunables, `config.ts`) |
| `src/ai/` | 1400 | CPU decisions | `createAi(setup).input(state, idx)`, `AI_CONFIG` |
| `src/gfx/sprites/` | part of 6700 | Procedural pixel-art birds: rig, keyframe animations, 33 species heads, ball | `createSpriteSystem()`, `drawBall`, contract in `api.ts` |
| `src/gfx/` (rest) | part of 6700 | Arenas, crowd, HUD, effects, pixel fonts, menu primitives, match renderer | `createMatchRenderer`, `font.ts`, `ui.ts`, `arena/` |
| `src/input/` | 560 | Keyboard (two layouts) and four gamepads, slots, remapping, menu edges | `createInput()` |
| `src/audio/` | 740 | Synthesized WebAudio effects, crowd bed, three music loops | `createAudio()` |
| `src/meta/` | 1950 | League data, species table, progression rules, profiles, save storage | `index.ts` re-exports all |
| `src/app/` | 6400 | Main loop, scene stack, match scene, menus, Build-a-Bird, career | `main.ts`, `matchScene.ts`, `flow.ts`, `screens/`, `career/` |

### Contracts that hold the modules together

- `src/shared/types.ts`: `Attributes` (eight ratings, 0 to 10), `AthleteDef` (with optional
  `traits`, today only `surePass`), `Appearance` (`headId` is the species id, `skinTone` is the
  plumage variant), `TeamSetup`, `MatchSetup`, `Rules`, `Modifiers`, `PadInput`.
  `HUMAN_HEAD_IDS` and `SECRET_HEAD_IDS` hold species ids; the names are left over from before the
  bird theme. `BASE_SPECIES_IDS` and `SECRET_SPECIES_IDS` are aliases.
- `src/sim/types.ts`: `GameState`, `PlayerState`, `BallState`, `GameEvent`, `AnimId`,
  `DUNK_VARIANTS`. Players 0 and 1 are team 0; players 2 and 3 are team 1. The sim sets
  `anim`, `animT`, `animDur` and `animVariant`; the sprite system draws from those alone. Sim
  working data that is not part of the contract lives in `state.x` (`src/sim/state.ts`).
- `src/gfx/sprites/api.ts`: `SpriteSystem.getFrame(look, request)` returns a cached frame with an
  anchor at the feet and a ball anchor. The match renderer draws the ball, not the sprite.
- `src/app/context.ts`: `App` (input, audio, sprites, scene stack, loaded save, `persist()`).
- `src/app/flow.ts`: `runMatch(app, request, handlers)` runs versus screen, match, pause, halftime
  and final screen. Exhibition and career both call it. Career screens take `runMatch` as a
  parameter (`openCareerWith`) so tests can fake a match.

### App flow

```
title ──(12 s idle)──> attract demo ("INSERT COIN")
  └─> main menu
        ├─ EXHIBITION: join -> team select -> lineup -> house rules -> runMatch
        ├─ THE PECKING ORDER: profile select -> ladder -> scouting -> wingman -> runMatch -> rewards
        ├─ BUILD-A-BIRD: profile select -> editor (name, species, kit, skills, perks, stats, save)
        └─ OPTIONS: difficulty, quarter length, clock, shot clock, volumes, control remap
```

### Progression rules (all in `src/meta/progression.ts`)

- A new bird has 40 points over eight attributes, each 0 to 10. Species modifiers apply on top of
  the base allocation (`applySpecies`); league athletes already include them.
- Career wins award 2 points per 3 wins (ruleset `arcade`) or per 4 wins (`console`).
- Perks: pick two. Stronger perks unlock with wins, teams defeated or a 70-point budget.
- Ladder: 30 teams in five tiers, then The Geese, then Royal Quackers, Oddbirds (unlocks Kiwi) and
  Bean Harbor Lucky Clucks (unlocks the MAN species; roster includes LARRY MAN with `surePass`).
- A quit from the pause menu records nothing.

## Tools (headless, in `tools/`)

Run each with `npx tsx tools/<name>.ts`. Write PNG output to a scratch folder, not the repository
root. Look at the PNG files; that is the only way to judge art without a browser.

| Tool | Use |
|---|---|
| `simrun.ts --seed N [--games N]` | Full match with simple scripted bots; prints box score and event counts |
| `aimatch.ts --games N --difficulty pro [--vs legend] [--tiers] [--attrs]` | AI against AI; balance tables, difficulty ladder, per-attribute win rates |
| `aishot.ts` | Frames from an AI match, to check spacing and behavior |
| `matchshot.ts <scenario\|all> <out>` | Staged match scenes (dunk, fire, each arena). `docs/screenshot.png` comes from `dunk` |
| `spritesheet.ts <heads\|secrets\|anims\|dunks\|builds\|portraits\|ball> <out>` | Sprite contact sheets |
| `uishot.ts`, `screenshot.ts`, `careershot.ts` | Fonts and widgets, front-end screens, career screens |

## State of the work

Done and verified by tests or by a browser session with scripted key presses:

- Full match flow: tip-off, four periods, halftime substitutions, overtime, box scores, rematch.
- All moves in `docs/DESIGN.md`, both fire systems, every attribute with a measured effect.
- CPU AI at four difficulty levels with species personalities. Pro beats rookie 92%, all-star beats
  pro 88%, legend beats all-star 76% (100 to 200 simulated games each).
- Build-a-Bird, The Pecking Order, unlocks, save storage with migrations and atomic writes.
- 33 teams, 33 species, four arenas, attract mode, control remapping.

Not verified:

- No person has played a full game with a keyboard or a gamepad. Timing windows, difficulty and
  game feel come from simulation only.
- Nobody has listened to the sound effects or the music.
- Real gamepads, hot-plug, and two to four players on real devices.
- The art pass at `72b7237` was checked on contact sheets and one staged frame, not in live play.

Known weak spots, in rough priority order:

1. CPU players bunch up in transition, and all four sometimes crowd the ball near a sideline.
2. Layups and hooks happen about once per team per game.
3. Tier 2 and tier 3 teams are even (50%). Dunking and blocking still decide slightly too much
   (82% win rate for all-9 against all-2; the target band is 75 to 80%).
4. In career, the player can pick a tier 5 teammate from game 1, which makes the early ladder easy.
   `nextOpponent().strength` (0 to 1) has no field in `MatchSetup`; career uses only the difficulty
   tier.
5. Sprites: open beaks on slams exist only for the shared bill shapes; spins fake the back view by
   mirroring; numbers are partly hidden in some run and defend frames; stretched wings look rubbery
   on long-necked birds.
6. The inbounder snaps to the spot if they have not arrived when the dead ball ends. Loose balls do
   not collide with the rim or backboard.
7. The callout banner covers part of the crowd ribbon. The attract demo can show locked arenas.
8. Career screens parse unlock hint text to show progress; `src/meta` should expose progress as
   data. The last wingman is stored in `settings.extra.careerWingmen`.

Ideas the user raised that are not built:

- Static key art in the style of a painted arcade cabinet (needs an image generator; the in-game
  sprites stay procedural).
- A sequel title: "Technical Fowl II: Crimes Against Gravity".

Decision to revisit: LARRY MAN is a deliberate nod to a real player, added at the user's request.
Rename him before any commercial release.

## How this was built, and how to continue

The integrator session wrote the contracts (`src/shared`, `src/sim/types.ts`,
`src/gfx/sprites/api.ts`, `src/app/context.ts`, `src/app/flow.ts`), then ran one subagent per
module in the same checkout. Each agent owned a set of directories and verified its own output
(tests for logic, PNG contact sheets for art). The integrator committed after each report.

Rules that worked:

- Give each agent exclusive paths. Two agents never edit the same files.
- Change a shared contract only in the integrator session, append-only where possible, then tell
  the affected agents.
- Art agents must render PNG files and look at them. Ask for several look-and-fix rounds.
- Balance work goes through `tools/aimatch.ts`. Change numbers in `src/sim/config.ts` and
  `src/ai/config.ts`, keep `tests/sim` and `tests/ai` green, and record old and new values.
- Commit only finished modules. Run `npx tsc --noEmit` and `npm test` before each push.

Suggested next steps:

1. Play real games (keyboard and gamepad, one and two players) and write down what feels wrong.
   Fix feel first: response, release timing, steal and block frequency, difficulty.
2. Listen to the audio and rebalance the mix.
3. Fix AI spacing and shot variety (weak spots 1 and 2), then re-run the difficulty ladder.
4. Add a `cpuStrength` field to `MatchSetup` so the career ladder ramps smoothly, and gate teammate
   choice by ladder progress.
5. Finish the sprite gaps in weak spot 5.
6. Rename the local folder to `technical-fowl` and update the `--prefix` argument of the
   `technical-fowl` entry in `/Users/tedmccormick/personal/.claude/launch.json`.
