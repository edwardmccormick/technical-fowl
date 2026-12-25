// Plays one full match with the scripted test bots and prints a compact report.
// Usage: npx tsx tools/simrun.ts --seed 7 [--games 20]
import { makeSetup, playBotMatch, type MatchReport } from '../tests/sim/helpers';

function arg(name: string, fallback: number): number {
  const at = process.argv.indexOf(`--${name}`);
  return at >= 0 ? Number(process.argv[at + 1]) : fallback;
}

function printMatch(seed: number, r: MatchReport): void {
  const s = r.state;
  console.log(`seed ${seed}  ticks ${r.ticks}  (${(r.ticks / 60).toFixed(0)} s real)  finished ${r.finished}`);
  for (let t = 0; t < 2; t++) {
    const team = s.setup.teams[t];
    console.log(`${team.abbr}  ${s.periodScores[t].map((v) => String(v).padStart(3)).join(' ')}  = ${s.score[t]}`);
  }
  console.log('player      PTS  FG     3P    DNK AST REB STL BLK SHV TO');
  for (const p of s.players) {
    const b = p.stats;
    console.log(
      `${p.slot.athlete.name.padEnd(10)} ${String(b.points).padStart(4)}  ${`${b.fgm}/${b.fga}`.padEnd(6)} ${`${b.tpm}/${b.tpa}`.padEnd(5)} ${String(b.dunks).padStart(3)} ${String(b.assists).padStart(3)} ${String(b.rebounds).padStart(3)} ${String(b.steals).padStart(3)} ${String(b.blocks).padStart(3)} ${String(b.shoves).padStart(3)} ${String(b.turnovers).padStart(2)}`,
    );
  }
  console.log(`scores by kind: ${JSON.stringify(r.kinds)}`);
  const keys = ['steal', 'block', 'shove', 'rebound', 'outOfBounds', 'shotClockViolation', 'goaltend', 'oopCall', 'onFire', 'teamFire', 'callout', 'miss', 'passThrown'];
  console.log(`events: ${keys.map((k) => `${k} ${r.counts[k] ?? 0}`).join(', ')}`);
  console.log(`longest ball mode: ${r.longestBallMode} ticks`);
}

const seed = arg('seed', 7);
const games = arg('games', 1);
if (games <= 1) {
  printMatch(seed, playBotMatch(makeSetup({ seed })));
} else {
  const sum: Record<string, number> = {};
  let pts = 0;
  let lo = Infinity;
  let hi = 0;
  let unfinished = 0;
  let longest = 0;
  for (let g = 0; g < games; g++) {
    const r = playBotMatch(makeSetup({ seed: seed + g }));
    if (!r.finished) unfinished++;
    longest = Math.max(longest, r.longestBallMode);
    for (const sc of r.state.score) {
      pts += sc;
      lo = Math.min(lo, sc);
      hi = Math.max(hi, sc);
    }
    for (const [k, v] of Object.entries(r.counts)) sum[k] = (sum[k] ?? 0) + v;
    for (const [k, v] of Object.entries(r.kinds)) sum[`score:${k}`] = (sum[`score:${k}`] ?? 0) + v;
  }
  console.log(`${games} games from seed ${seed}: avg team score ${(pts / games / 2).toFixed(1)} (min ${lo}, max ${hi}), unfinished ${unfinished}, longest ball mode ${longest}`);
  const per = Object.entries(sum)
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([k, v]) => `${k} ${(v / games).toFixed(1)}`);
  console.log(`per game: ${per.join(', ')}`);
}
