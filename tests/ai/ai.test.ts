import { describe, expect, it } from 'vitest';
import { AI_CONFIG, createAi } from '../../src/ai/index';
import { NEUTRAL_PAD, type Difficulty, type MatchSetup, type PadInput } from '../../src/shared/types';
import { createMatch, debugGiveBall, debugPlace, startNextPeriod, stepMatch, type SimState } from '../../src/sim/index';
import type { GameEvent, GameState } from '../../src/sim/types';
import { makeSetup } from '../sim/helpers';

function setupFor(seed: number, difficulty: Difficulty = 'pro', human?: number): MatchSetup {
  const setup = { ...makeSetup({ seed }), difficulty };
  if (human !== undefined) setup.teams[human >> 1].players[human & 1].control = { kind: 'human', pad: 0 };
  return setup;
}

type Hook = (state: GameState, inputs: PadInput[]) => void;

function playMatch(setup: MatchSetup, diffs?: [Difficulty, Difficulty], hook?: Hook): SimState {
  const state = createMatch(setup) as SimState;
  const ais = (diffs ?? [setup.difficulty, setup.difficulty]).map((difficulty) => createAi({ ...setup, difficulty }));
  for (let i = 0; i < 100000 && state.phase !== 'final'; i++) {
    if (state.phase === 'periodEnd') startNextPeriod(state);
    const inputs = state.players.map((p) => ais[p.team].input(state, p.idx));
    hook?.(state, inputs);
    stepMatch(state, inputs);
  }
  return state;
}

function winRate(strong: Difficulty, weak: Difficulty, games: number): number {
  let wins = 0;
  for (let g = 0; g < games; g++) {
    const flip = g % 2 === 1;
    const s = playMatch(setupFor(500 + g), flip ? [weak, strong] : [strong, weak]).score;
    if (flip ? s[1] > s[0] : s[0] > s[1]) wins++;
  }
  return wins / games;
}

describe('determinism', () => {
  it('replays the same match from the same seed', () => {
    const a = playMatch(setupFor(42));
    const b = playMatch(setupFor(42));
    expect(JSON.stringify(b)).toBe(JSON.stringify(a));
    expect(JSON.stringify(playMatch(setupFor(43)))).not.toBe(JSON.stringify(a));
  });

  it('replays after reset and does not write to the game state', () => {
    const setup = setupFor(7);
    const ai = createAi(setup);
    const run = () => {
      const state = createMatch(setup);
      const log: string[] = [];
      for (let i = 0; i < 1500; i++) {
        const before = i % 50 === 0 ? JSON.stringify(state) : '';
        const inputs = state.players.map((p) => ai.input(state, p.idx));
        if (before) expect(JSON.stringify(state)).toBe(before);
        log.push(JSON.stringify(inputs));
        stepMatch(state, inputs);
      }
      return log.join();
    };
    const first = run();
    ai.reset();
    expect(run()).toBe(first);
  });
});

describe('match flow', () => {
  it('finishes 100 matches without a stalled tip-off, inbound or ball', { timeout: 120000 }, () => {
    const tiers: Difficulty[] = ['rookie', 'pro', 'allstar', 'legend'];
    for (let seed = 1; seed <= 100; seed++) {
      const setup = setupFor(seed, tiers[seed % 4]);
      setup.rules = { ...setup.rules, periodSeconds: 60 };
      let worstInbound = 0;
      let worstTip = 0;
      let worstMode = 0;
      const state = playMatch(setup, undefined, (s) => {
        if (s.phase === 'inbound') worstInbound = Math.max(worstInbound, s.phaseTick);
        if (s.phase === 'tipoff') worstTip = Math.max(worstTip, s.phaseTick);
        const x = (s as SimState).x;
        if (s.phase === 'live' && s.ball.mode !== 'held' && x.lastMode === s.ball.mode) worstMode = Math.max(worstMode, x.modeTicks);
      });
      expect(state.phase).toBe('final');
      expect(worstInbound).toBeLessThan(90);
      expect(worstTip).toBeLessThan(130);
      expect(worstMode).toBeLessThan(300);
    }
  });

  it('inbounds to an idle human teammate', () => {
    const setup = setupFor(3, 'rookie', 0);
    const state = createMatch(setup);
    const ai = createAi(setup);
    let worst = 0;
    for (let i = 0; i < 12000 && state.phase !== 'periodEnd'; i++) {
      stepMatch(state, state.players.map((p) => (p.idx === 0 ? { ...NEUTRAL_PAD } : ai.input(state, p.idx))));
      if (state.phase === 'inbound' && state.players[1].action === 'inbounder') worst = Math.max(worst, state.phaseTick);
    }
    expect(worst).toBeGreaterThan(0);
    expect(worst).toBeLessThan(90);
  });

  it('keeps shot clock violations rare', () => {
    let violations = 0;
    for (let seed = 1; seed <= 10; seed++) {
      playMatch(setupFor(seed), undefined, (s) => {
        violations += s.events.filter((e) => e.type === 'shotClockViolation').length;
      });
    }
    expect(violations).toBeLessThanOrEqual(5);
  });
});

describe('difficulty', () => {
  it('each tier beats the tier below it', { timeout: 120000 }, () => {
    expect(winRate('pro', 'rookie', 20)).toBeGreaterThan(0.6);
    expect(winRate('allstar', 'pro', 20)).toBeGreaterThan(0.6);
    expect(winRate('legend', 'allstar', 20)).toBeGreaterThan(0.55);
    expect(winRate('legend', 'rookie', 20)).toBeGreaterThan(0.85);
  });

  it('a strength override replaces the setup difficulty', () => {
    const run = (difficulty: Difficulty, strength?: number) => {
      const setup = setupFor(11, difficulty);
      const ai = createAi(setup, { strength });
      const state = createMatch(setup);
      for (let i = 0; i < 3000; i++) stepMatch(state, state.players.map((p) => ai.input(state, p.idx)));
      return JSON.stringify(state.players);
    };
    expect(run('rookie', AI_CONFIG.strengthByDifficulty.legend)).toBe(run('legend').replace(/"legend"/g, '"rookie"'));
  });

  it('smartTeammate lifts only the CPU teammate of the human who has it', () => {
    const inputsFor = (perk: boolean, difficulty: Difficulty) => {
      const setup = setupFor(5, 'pro', 0);
      if (perk) setup.teams[0].players[0].perks = ['smartTeammate'];
      const plain = createMatch(setup);
      const ai = createAi({ ...setup, difficulty });
      const logs: [string[], string[]] = [[], []];
      const driver = createAi(setupFor(5, 'pro', 0));
      for (let i = 0; i < 1500; i++) {
        logs[0].push(JSON.stringify(ai.input(plain, 1)));
        logs[1].push(JSON.stringify(ai.input(plain, 2)));
        stepMatch(plain, plain.players.map((p) => (p.idx === 1 ? { ...NEUTRAL_PAD } : driver.input(plain, p.idx))));
      }
      return logs.map((l) => l.join());
    };
    const [mate, foe] = inputsFor(true, 'pro');
    const [plainMate, plainFoe] = inputsFor(false, 'pro');
    expect(foe).toBe(plainFoe);
    expect(mate).not.toBe(plainMate);
    expect(mate).toBe(inputsFor(false, 'allstar')[0]);
  });
});

/** Player 0 is a human who stands with the ball at the top of the key. */
function humanScene(seed: number, difficulty: Difficulty = 'pro') {
  const setup = setupFor(seed, difficulty, 0);
  const state = createMatch(setup) as SimState;
  debugPlace(state, 0, 66, 25);
  debugPlace(state, 1, 72, 40);
  debugPlace(state, 2, 71, 25);
  debugPlace(state, 3, 78, 36);
  debugGiveBall(state, 0);
  return { state, ai: createAi(setup) };
}

describe('teamwork with a human', () => {
  it('calls for lobs that a human who only presses PASS can complete', () => {
    let calls = 0;
    let finished = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { state, ai } = humanScene(seed);
      const seen: GameEvent[] = [];
      let last = false;
      for (let i = 0; i < 700 && state.phase === 'live'; i++) {
        const me = { ...NEUTRAL_PAD };
        me.pass = state.players[0].hasBall && state.players[1].oopReady && !last;
        last = me.pass;
        stepMatch(state, [me, ai.input(state, 1), ai.input(state, 2), ai.input(state, 3)]);
        seen.push(...state.events);
      }
      if (seen.some((e) => e.type === 'oopCall' && e.player === 1)) calls++;
      if (seen.some((e) => e.type === 'score' && e.kind === 'alleyOop' && e.player === 1)) finished++;
    }
    expect(calls).toBeGreaterThanOrEqual(18);
    expect(finished).toBeGreaterThanOrEqual(12);
  });

  it('passes to a human who calls for the ball', () => {
    let passed = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const { state, ai } = humanScene(seed);
      debugPlace(state, 1, 64, 38);
      debugGiveBall(state, 1);
      for (let i = 0; i < 45 && state.phase === 'live'; i++) {
        const me = { ...NEUTRAL_PAD, pass: i === 2 };
        stepMatch(state, [me, ai.input(state, 1), { ...NEUTRAL_PAD }, { ...NEUTRAL_PAD }]);
        if (state.events.some((e) => e.type === 'passThrown' && e.player === 1 && e.to === 0)) {
          passed++;
          break;
        }
      }
    }
    expect(passed).toBeGreaterThanOrEqual(18);
  });
});

describe('species style', () => {
  function tally(headId: string, kind: 'passThrown' | 'shove'): number {
    let n = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const setup = setupFor(seed, 'allstar');
      for (const p of setup.teams[0].players) p.athlete.appearance.headId = headId;
      playMatch(setup, undefined, (s) => {
        n += s.events.filter((e) => e.type === kind && e.player < 2).length;
      });
    }
    return n;
  }

  it('geese shove more than mallards', () => {
    expect(tally('goose', 'shove')).toBeGreaterThan(tally('mallard', 'shove') * 1.4);
  });

  it('peacocks pass less than mallards', () => {
    expect(tally('peacock', 'passThrown')).toBeLessThan(tally('mallard', 'passThrown') * 0.9);
  });
});
