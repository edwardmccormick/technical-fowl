// Plays full CPU-vs-CPU matches and prints balance averages.
// Usage: npx tsx tools/aimatch.ts --games 50 --difficulty pro [--vs legend] [--seed 1] [--home id] [--away id] [--tiers] [--attrs]
import { createAi } from '../src/ai/index';
import { bestPair, getTeam, LEAGUE, BOSS_TEAM, SECRET_TEAMS, makeTeamSetup, type Team } from '../src/meta/index';
import { ATTR_KEYS, DEFAULT_RULES, type AttrKey, type Difficulty, type MatchSetup, type TeamSetup } from '../src/shared/types';
import { createMatch, startNextPeriod, stepMatch } from '../src/sim/index';
import type { GameState } from '../src/sim/types';

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
function arg(name: string, fallback: string): string {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : fallback;
}

type Tally = Record<string, number>;

interface Result {
  state: GameState;
  /** One tally per team. */
  t: [Tally, Tally];
  ticks: number;
}

function cpuTeam(team: Team): TeamSetup {
  const [a, b] = bestPair(team);
  return makeTeamSetup(team, [a.id, b.id], [{ kind: 'cpu' }, { kind: 'cpu' }]);
}

function play(home: TeamSetup, away: TeamSetup, seed: number, diffs: [Difficulty, Difficulty]): Result {
  const setup = (d: Difficulty): MatchSetup => ({
    teams: [home, away],
    rules: DEFAULT_RULES,
    seed,
    difficulty: d,
    arenaId: 'royal',
    modifiers: {},
  });
  const state = createMatch(setup(diffs[0]));
  const ais = diffs.map((d) => createAi(setup(d)));
  const t: [Tally, Tally] = [{}, {}];
  const add = (team: number, key: string, n = 1) => (t[team][key] = (t[team][key] ?? 0) + n);
  let ticks = 0;
  let lastTeam = -1;
  while (state.phase !== 'final' && ticks < 300000) {
    if (state.phase === 'periodEnd') {
      startNextPeriod(state);
      lastTeam = -1;
    }
    stepMatch(state, state.players.map((p) => ais[p.team].input(state, p.idx)));
    ticks++;
    if (state.possession >= 0 && state.possession !== lastTeam) {
      lastTeam = state.possession;
      add(lastTeam, 'possessions');
    }
    for (const e of state.events) {
      if (e.type === 'score') {
        add(e.team, `made:${e.kind}`);
        lastTeam = -1;
      } else if (e.type === 'shotReleased') add(e.player >> 1, `try:${e.kind}`);
      else if ('player' in e) add(e.player >> 1, e.type);
      else if ('team' in e && e.team >= 0) add(e.team, e.type);
      if (e.type === 'shove') {
        if (e.knockdown) add(e.player >> 1, 'knockdown');
      }
    }
  }
  for (const p of state.players) for (const [k, v] of Object.entries(p.stats)) add(p.team, `box:${k}`, v);
  t.forEach((_, i) => add(i, 'points', state.score[i]));
  return { state, t, ticks };
}

function report(label: string, results: Tally[], games: number): void {
  const sum: Tally = {};
  for (const r of results) for (const [k, v] of Object.entries(r)) sum[k] = (sum[k] ?? 0) + v;
  const n = results.length;
  const per = (k: string) => ((sum[k] ?? 0) / n).toFixed(1);
  const pct = (a: string, b: string) => `${((100 * (sum[a] ?? 0)) / (sum[b] || 1)).toFixed(0)}%`;
  const scores = results.map((r) => r.points).sort((a, b) => a - b);
  console.log(`${label} (${games} games, per team per game)`);
  console.log(`  score ${per('points')} (p10 ${scores[Math.floor(n * 0.1)]}, p90 ${scores[Math.floor(n * 0.9)]})  possessions ${per('possessions')}`);
  console.log(`  FG ${pct('box:fgm', 'box:fga')} of ${per('box:fga')}  3P ${pct('box:tpm', 'box:tpa')} of ${per('box:tpa')}  dunks ${per('box:dunks')}  assists ${per('box:assists')}`);
  console.log(`  oop ${per('made:alleyOop')} of ${per('oopCall')} calls  doubleDunk ${per('made:doubleDunk')}  putback ${per('made:putback')}`);
  console.log(`  steals ${per('box:steals')} (swipes ${per('swipe')})  blocks ${per('box:blocks')}  shoves ${per('box:shoves')} (down ${per('knockdown')})  turnovers ${per('box:turnovers')}  rebounds ${per('box:rebounds')}`);
  console.log(`  fire ${per('onFire')}  teamFire ${per('teamFire')}  shotClock ${per('shotClockViolation')}  out ${per('outOfBounds')}  goaltend ${per('goaltend')}`);
  const kinds = ['jumpShot', 'layup', 'hook', 'dunk'].map((k) => `${k} ${per(`made:${k}`)}/${per(`try:${k}`)}`);
  console.log(`  ${kinds.join('  ')}`);
}

const games = Number(arg('games', '20'));
const seed0 = Number(arg('seed', '1'));
const difficulty = arg('difficulty', 'pro') as Difficulty;
const versus = arg('vs', difficulty) as Difficulty;
const teams = [...LEAGUE, BOSS_TEAM, ...SECRET_TEAMS];
const named = (key: string, fallback: Team) => {
  const id = arg(key, '');
  if (!id) return fallback;
  const team = getTeam(id);
  if (!team) throw new Error(`Unknown team ${id}`);
  return team;
};

function margin(r: Result): number {
  return r.state.score[0] - r.state.score[1];
}

function tierLadder(): void {
  for (const [lo, hi] of [[1, 2], [2, 3], [3, 4], [4, 5], [1, 3], [1, 5]]) {
    const low = LEAGUE.filter((t) => t.tier === lo);
    const high = LEAGUE.filter((t) => t.tier === hi);
    let wins = 0;
    let sum = 0;
    for (let g = 0; g < games; g++) {
      const m = margin(play(cpuTeam(high[g % high.length]), cpuTeam(low[(g * 3 + 1) % low.length]), seed0 + g, [difficulty, difficulty]));
      if (m > 0) wins++;
      sum += m;
    }
    console.log(`tier ${hi} beats tier ${lo}: ${((100 * wins) / games).toFixed(0)}%  margin ${(sum / games).toFixed(1)}`);
  }
}

function attributeSweep(): void {
  const base = cpuTeam(LEAGUE[0]);
  const make = (key: AttrKey, value: number): TeamSetup => {
    const attrs = Object.fromEntries(ATTR_KEYS.map((k) => [k, 5])) as Record<AttrKey, number>;
    attrs[key] = value;
    const players = base.players.map((s) => ({
      ...s,
      athlete: { ...s.athlete, attrs, appearance: { ...s.athlete.appearance, headId: 'mallard' } },
    })) as TeamSetup['players'];
    return { ...base, players };
  };
  const only = arg('only', '');
  for (const key of ATTR_KEYS) {
    if (only && key !== only) continue;
    const sides: [Tally[], Tally[]] = [[], []];
    let wins = 0;
    let sum = 0;
    for (let g = 0; g < games; g++) {
      const swap = g % 2 === 1;
      const r = play(make(key, swap ? 2 : 9), make(key, swap ? 9 : 2), seed0 + g, [difficulty, difficulty]);
      const m = swap ? -margin(r) : margin(r);
      sides[0].push(r.t[swap ? 1 : 0]);
      sides[1].push(r.t[swap ? 0 : 1]);
      if (m > 0) wins++;
      sum += m;
    }
    if (only) {
      report(`${key} 9`, sides[0], games);
      report(`${key} 2`, sides[1], games);
    }
    console.log(`${key.padEnd(9)} 9 vs 2: wins ${((100 * wins) / games).toFixed(0)}%  margin ${(sum / games).toFixed(1)}`);
  }
}

if (flag('tiers')) tierLadder();
else if (flag('attrs')) attributeSweep();
else {
  const started = Date.now();
  const all: [Tally[], Tally[]] = [[], []];
  let wins = 0;
  let ticks = 0;
  let unfinished = 0;
  let overtime = 0;
  for (let g = 0; g < games; g++) {
    const matchup = Math.floor(g / 2);
    const a = cpuTeam(named('home', teams[(matchup * 7) % LEAGUE.length]));
    const b = cpuTeam(named('away', teams[(matchup * 11 + 3) % LEAGUE.length]));
    const swap = g % 2 === 1 && !flag('home');
    const r = play(swap ? b : a, swap ? a : b, seed0 + g, [difficulty, versus]);
    all[0].push(r.t[0]);
    all[1].push(r.t[1]);
    ticks += r.ticks;
    if (margin(r) > 0) wins++;
    if (r.state.phase !== 'final') unfinished++;
    if (r.state.period > DEFAULT_RULES.periods) overtime++;
  }
  if (difficulty === versus) report(difficulty, [...all[0], ...all[1]], games);
  else {
    report(difficulty, all[0], games);
    report(versus, all[1], games);
  }
  console.log(`${difficulty} (home) wins ${((100 * wins) / games).toFixed(0)}%  overtime ${overtime}  unfinished ${unfinished}  real minutes ${(ticks / games / 3600).toFixed(1)}  (${((Date.now() - started) / games).toFixed(0)} ms per game)`);
}
