// Usage: npx tsx tools/matchshot.ts <scenario|all|bench> <out.png|outDir> [--stub]
// --stub draws block athletes in place of the sprites module.
import { savePng, createCanvas } from './headless';
import { SCENARIOS, mockState, stubSprites } from '../tests/gfx/mockState';
import { createMatchRenderer } from '../src/gfx/matchRenderer';
import type { BallPainter } from '../src/gfx/ballFallback';

const [name = 'all', out = '.'] = process.argv.slice(2);
const stub = process.argv.includes('--stub');
const sprites = stub ? stubSprites() : (await import('../src/gfx/sprites/index')).createSpriteSystem();
const drawBall: BallPainter | undefined = stub ? undefined : (await import('../src/gfx/sprites/ball')).drawBall;

function shoot(scenario: string, path: string): void {
  const { state, warmup } = SCENARIOS[scenario]();
  const renderer = createMatchRenderer(sprites, { drawBall });
  const { ball } = state;
  const end = { ...ball.pos };
  for (let i = 0; i < warmup; i++) {
    if (ball.mode === 'shot') {
      const back = (warmup - 1 - i) / 60;
      ball.pos = { x: end.x - ball.vel.x * back, y: end.y - ball.vel.y * back, z: end.z - ball.vel.z * back };
    }
    renderer.onTick(state);
    state.events = [];
    state.tick++;
  }
  const { canvas, ctx } = createCanvas(480, 270);
  renderer.render(ctx, state, 1);
  savePng(canvas, path, 3);
}

function bench(): void {
  for (const arena of ['royal', 'rooftop', 'lunar', 'volcano'] as const) {
    const state = mockState(arena);
    for (const p of state.players) p.onFire = true;
    const renderer = createMatchRenderer(sprites, { drawBall });
    const { ctx } = createCanvas(480, 270);
    const start = performance.now();
    renderer.onTick(state);
    renderer.render(ctx, state, 1);
    const first = performance.now() - start;
    const frames = 600;
    const t0 = performance.now();
    for (let i = 0; i < frames; i++) {
      state.tick++;
      state.ball.pos.x = 47 + Math.sin(i / 60) * 40;
      renderer.onTick(state);
      renderer.render(ctx, state, 0.5);
    }
    ctx.getImageData(0, 0, 1, 1);
    console.log(`${arena}: first frame ${first.toFixed(0)} ms, then ${((performance.now() - t0) / frames).toFixed(2)} ms per frame`);
  }
}

if (name === 'bench') bench();
else if (name === 'all') for (const s of Object.keys(SCENARIOS)) shoot(s, `${out}/${s}.png`);
else if (SCENARIOS[name]) shoot(name, out);
else {
  console.error(`Unknown scenario "${name}". Use one of: ${Object.keys(SCENARIOS).join(', ')}, all, bench.`);
  process.exit(1);
}
