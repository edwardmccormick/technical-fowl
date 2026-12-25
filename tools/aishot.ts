// Plays a CPU-vs-CPU match and renders a contact sheet frame every N ticks.
// Usage: npx tsx tools/aishot.ts <outDir> [--every 90] [--from 0] [--count 12] [--seed 5] [--difficulty pro] [--event alleyOop] [--stub]
// --event keeps only frames 12 ticks before a score of that kind. --stub draws block athletes.
import { savePng, createCanvas, asImage } from './headless';
import { stubSprites } from '../tests/gfx/mockState';
import { createAi } from '../src/ai/index';
import { createMatchRenderer } from '../src/gfx/matchRenderer';
import { bestPair, LEAGUE, makeTeamSetup, type Team } from '../src/meta/index';
import { DEFAULT_RULES, type Difficulty, type MatchSetup } from '../src/shared/types';
import { createMatch, startNextPeriod, stepMatch } from '../src/sim/index';

const args = process.argv.slice(2);
const outDir = args[0] ?? '.';
function arg(name: string, fallback: string): string {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : fallback;
}
const every = Number(arg('every', '90'));
const from = Number(arg('from', '0'));
const count = Number(arg('count', '12'));
const seed = Number(arg('seed', '5'));
const event = arg('event', '');
const LEAD_TICKS = 12;
const COLUMNS = 3;

async function loadSprites() {
  if (args.includes('--stub')) return { sprites: stubSprites(), drawBall: undefined };
  try {
    const sprites = (await import('../src/gfx/sprites/index')).createSpriteSystem();
    return { sprites, drawBall: (await import('../src/gfx/sprites/ball')).drawBall };
  } catch (error) {
    console.warn(`The sprites module did not load, so this run uses stub sprites: ${String(error)}`);
    return { sprites: stubSprites(), drawBall: undefined };
  }
}

function cpuTeam(team: Team) {
  const [a, b] = bestPair(team);
  return makeTeamSetup(team, [a.id, b.id], [{ kind: 'cpu' }, { kind: 'cpu' }]);
}

const setup: MatchSetup = {
  teams: [cpuTeam(LEAGUE[(seed * 7) % LEAGUE.length]), cpuTeam(LEAGUE[(seed * 11 + 3) % LEAGUE.length])],
  rules: DEFAULT_RULES,
  seed,
  difficulty: arg('difficulty', 'pro') as Difficulty,
  arenaId: 'royal',
  modifiers: {},
};

/** First pass without a renderer: find the ticks to draw. */
function ticksToDraw(): Set<number> {
  if (!event) return new Set(Array.from({ length: count }, (_, i) => from + i * every));
  const ticks = new Set<number>();
  run((tick, state) => {
    if (state.events.some((e) => e.type === 'score' && e.kind === event)) ticks.add(tick - LEAD_TICKS);
    return ticks.size < count;
  });
  return ticks;
}

function run(onTick: (tick: number, state: ReturnType<typeof createMatch>) => boolean): void {
  const state = createMatch(setup);
  const ai = createAi(setup);
  while (state.phase !== 'final') {
    if (state.phase === 'periodEnd') startNextPeriod(state);
    stepMatch(state, state.players.map((p) => ai.input(state, p.idx)));
    if (!onTick(state.tick, state)) return;
  }
}

const { sprites, drawBall } = await loadSprites();
const wanted = ticksToDraw();
const last = Math.max(...wanted);
const renderer = createMatchRenderer(sprites, { drawBall });
const sheet = createCanvas(480 * COLUMNS, 270 * Math.ceil(wanted.size / COLUMNS));
const frame = createCanvas(480, 270);
let n = 0;
run((tick, state) => {
  renderer.onTick(state);
  if (wanted.has(tick)) {
    renderer.render(frame.ctx, state, 1);
    sheet.ctx.drawImage(asImage(frame.canvas), 480 * (n % COLUMNS), 270 * Math.floor(n / COLUMNS));
    n++;
  }
  return tick <= last;
});
const path = `${outDir}/ai-${event || 'play'}-${seed}.png`;
savePng(sheet.canvas, path, 1);
console.log(`${path}: ${n} frames`);
