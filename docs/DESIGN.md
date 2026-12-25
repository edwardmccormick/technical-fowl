# Technical Fowl design contract

Technical Fowl is an original 2-on-2 arcade basketball game played by anthropomorphic birds: fictional league, original art, original
text. This file is the contract between modules. Code in `src/shared/` and `src/sim/types.ts` is the
typed form of it.

## Module map

| Path | Owner role | Purpose |
|---|---|---|
| `src/shared/` | integrator | Types, RNG, court geometry, projection |
| `src/sim/` | sim | Deterministic match simulation: `createMatch`, `stepMatch`, tunables |
| `src/ai/` | ai | CPU decisions: game state in, `PadInput` out |
| `src/gfx/sprites/` | sprites | Procedural pixel-art athletes, heads, poses |
| `src/gfx/` (other) | render | Court, arena, crowd, HUD, effects, pixel font, match renderer |
| `src/input/` | input | Keyboard and gamepad mapping, remapping, menu navigation |
| `src/meta/` | meta | Rosters, perks, progression rules, profile persistence |
| `src/audio/` | audio | Synthesized sound effects and music (WebAudio) |
| `src/app/` | integrator | Main loop, scenes, menus |

Rules for all modules:

- The sim runs at a fixed 60 ticks per second and uses only `state.rngState` for randomness. It
  must not read the clock, the DOM, or `Math.random`.
- Renderers create canvases only through `src/gfx/canvas.ts`, so they also run in Node.
- The internal resolution is 480x270. Draw on whole pixels. No anti-aliased shapes, no gradients
  that blur; use palettes and dithering.
- All tunable numbers live in exported config objects, not inline.

## Controls

Three buttons plus a stick: TURBO, SHOOT, PASS. The sim receives held states and derives presses.

Offense, with the ball:

- SHOOT press starts a shot. The sim picks the type from context:
  - Dunk: moving toward the hoop, inside dunk range (range grows with the dunking rating and with
    TURBO held). TURBO held gives the flashier variants.
  - Layup: close to the hoop, not in dunk range or dunking rating too low.
  - Hook: close to the hoop with the stick held across the lane.
  - Jump shot: everything else. Stick away from the hoop gives a fadeaway (harder to block, less
    accurate), toward the hoop a leaner, neutral a set jumper.
- The shot releases when SHOOT is let go or at the latest release point. Release near the jump
  apex is the most accurate.
- A very short SHOOT tap while standing is a pump fake: no jump, nearby defenders may bite.
- PASS throws to the teammate. In the air (shot or dunk), PASS dishes off.
- TURBO double-tap while moving is a spin move: brief steal immunity and a burst sideways.
- TURBO+PASS with the ball clears space with the elbows (shoves an adjacent defender lightly).

Offense, without the ball:

- TURBO+SHOOT inside the attacking half jumps toward the rim and calls for an alley-oop. The
  player is `oopReady` while rising. If the ball handler presses PASS in that window, the ball is
  lobbed and the jumper finishes with a dunk (`alleyOop`).
- If the ball handler is already in a dunk, the same input starts a trailing jump. If the handler
  presses PASS in the air, the trailer catches and dunks (`doubleDunk`).
- PASS calls for the ball: a CPU ball handler passes if it is safe.
- SHOOT alone jumps (rebounds, putbacks). A player who catches a rebound in the air near the rim
  and still holds SHOOT puts it back.

Defense:

- SHOOT jumps to block or rebound. TURBO+SHOOT jumps higher.
- PASS swipes for a steal. TURBO+PASS shoves. A shove can knock the ball loose and can knock a
  player down. There are no fouls.
- Goaltending: a block of a jump shot on its way down, above the rim, counts as a made basket.

Loose balls are picked up on contact. The game never stops for fouls. Out of bounds and shot clock
violations give the ball to the other team with a quick inbound.

## Movement and turbo

- Speed, acceleration: from the speed rating; weight slows acceleration slightly.
- TURBO raises top speed (about +35%), jump height, dunk range, shove force and shot-block reach.
  The meter drains while in use and refills when not. An empty meter needs a short cooldown.
- Jump height: from height (reach), dunking (on dunks), blocking (on block jumps).

## Shooting

`P(make) = base(distance, shot type) * shooting factor * release timing factor * pressure factor
* fire factor`, clamped. The sim decides the outcome at release and flies the ball on an arc that
matches the outcome (swish, rim-in, rim-out, airball). Dunks succeed unless blocked or the dunking
rating is far too low for the distance. Three-pointers follow the line in `court.ts`.

Pressure counts defenders near the shooter, their height and blocking, and whether they are in the
air with a hand up.

## Attributes (0 to 10 each)

| Attribute | Effects |
|---|---|
| height | Reach for blocks, rebounds and contests; shot is harder to block; sprite height |
| weight | Resists shoves, wins body contact, boxes out; slower acceleration; sprite width |
| speed | Top speed, acceleration, turbo efficiency |
| power | Shove force, knockdowns, holding the ball through contact, rebound strength |
| shooting | Jump shot and three-point accuracy, timing window size |
| dunking | Dunk range, dunk variants, dunk success through contact, layup accuracy |
| stealing | Swipe reach and success, passing-lane interceptions |
| blocking | Block jump height and timing window, shot alteration |

A created player starts with 40 points. Every build must be viable: a 2-rated attribute is weak
but usable, a 9 is dominant in its niche.

## Streaks

- Individual fire: a player who scores 3 baskets in a row, with no basket by the other team in
  between, is on fire. Effects: large accuracy bonus, turbo does not drain, flaming ball. It ends
  when the other team scores. `heatingUp` fires after the second basket.
- Team fire: 3 alley-oops or double dunks in a row by one team, with no alley-oop or double dunk by
  the other team in between, sets both players on fire for 25 seconds of that team's possession
  time. The timer runs only while the team has the ball. It ends when the timer runs out or when
  the other team completes an alley-oop or double dunk. Fire carries across periods.

## Match flow

- Tip-off at the start of the game and of each overtime. Other periods start with an inbound for
  the team the possession arrow favors.
- 4 periods, arcade clock (`rules.clockRate`), 24-second shot clock, teams swap ends at halftime.
- After a basket: about one second of dead ball, then the other team inbounds from the baseline.
- At the end of a period the sim enters `periodEnd` and waits for `startNextPeriod`. At halftime
  the app may call `substitute` first.
- A tie after the last period gives overtime periods until one team leads.

## Presentation

- 480x270 internal buffer, integer upscale, nearest-neighbor.
- Athletes are large (about 58 to 70 px tall standing) with oversized heads, dark outlines and
  three-tone shading. Uniform colors come from the team; heads come from a catalog that includes
  human heads and absurd unlockable heads (mascots, creatures, objects).
- The camera scrolls along x and follows the ball with look-ahead toward the attacked hoop.
- Callouts, team names, athlete names and all text are original. No real leagues, teams, players,
  or phrases tied to other games.
