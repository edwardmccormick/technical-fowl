# Technical Fowl

Two-on-two arcade basketball. Anthropomorphic birds. Absolutely vicious dunks.

![A mallard dunks over a flamingo at The Royal Roost](docs/screenshot.png)

Technical Fowl is an original browser game in the spirit of 1990s arcade basketball: three
buttons, no foul calls, finite turbo, alley-oops, double dunks and birds that catch fire
("ON FRYER"). Every team, bird, logo, sprite, sound and line of text is original. All art is
generated in code; the repository holds no image or audio files for the game itself.

Published by Steady State Systems. Developed by Unlicensed Waterfowl.

## Play

```bash
npm install
```

```bash
npm run dev
```

Open the address that Vite prints. Add `?watch` to the address to watch the CPU play itself, or
`?quick` to skip the menus.

| Action | Keyboard 1 | Keyboard 2 | Gamepad |
|---|---|---|---|
| Move | WASD | Arrow keys | Left stick or d-pad |
| Turbo | F | J | A, RB or RT |
| Shoot / block | G | K | X or Y |
| Pass / steal | H | L | B |
| Start / pause | Enter | Right Shift | Start |
| Back | Esc | Backspace | Back |

You can remap every control under OPTIONS. Up to four players can join on the exhibition screen;
the CPU fills empty slots.

Moves:

- With the ball: SHOOT shoots (release near the top of the jump). Near the hoop while you move
  toward it, SHOOT dunks. TURBO makes the dunk bigger. A short SHOOT tap is a pump fake. A TURBO
  double-tap is a spin move.
- Without the ball: TURBO+SHOOT jumps at the rim and calls for an alley-oop. Your teammate throws
  the lob with PASS. The same input behind a dunking teammate sets up a double dunk.
- On defense: SHOOT blocks, PASS steals, TURBO+PASS shoves. There are no fouls.
- Three baskets in a row put a bird ON FRYER. Three alley-oops or double dunks in a row give
  TEAM FRYER for 25 seconds of possession.

## Modes

- **Exhibition**: one to four players, 30 teams, five birds each.
- **Build-a-Bird**: create a persistent bird. Pick a species (each has its own strengths), spend
  40 points on eight attributes, pick two privileges.
- **The Pecking Order**: take your bird through the whole league. Every third win earns two more
  attribute points. The final boss is a pair of Canada geese. They have no special abilities.
  They are just jerks.

Saves live in the browser's local storage, with a checksum, a backup copy and versioned migrations.

## Development

```bash
npm test
```

```bash
npm run build
```

- `src/sim/`: deterministic 60 Hz match simulation (seeded; no DOM access).
- `src/ai/`: CPU players. They produce the same pad input as a human.
- `src/gfx/`: procedural pixel-art sprites, arenas, HUD, effects, fonts.
- `src/meta/`: league data, species, progression rules, save files.
- `src/input/`, `src/audio/`: keyboard and gamepad input, synthesized sound.
- `src/app/`: main loop, match scene, menus, Build-a-Bird, career.
- `tools/`: headless tools that run matches and render frames to PNG (`simrun`, `aimatch`,
  `matchshot`, `spritesheet`, `screenshot`, `careershot`).

`docs/DESIGN.md` holds the gameplay contract. `docs/HANDOFF.md` holds the architecture, the state of
the work and the next steps.
