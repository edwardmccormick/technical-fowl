import { describe, expect, it } from 'vitest';
import { makeSetup, playBotMatch } from './helpers';

describe('full bot match', () => {
  it('completes with a plausible score and a sane box score', () => {
    for (const seed of [7, 21, 99]) {
      const r = playBotMatch(makeSetup({ seed }));
      const s = r.state;
      expect(r.finished).toBe(true);
      expect(s.period).toBeGreaterThanOrEqual(4);
      for (let t = 0; t < 2; t++) {
        expect(s.score[t]).toBeGreaterThanOrEqual(20);
        expect(s.score[t]).toBeLessThanOrEqual(85);
        expect(s.periodScores[t].reduce((a, b) => a + b, 0)).toBe(s.score[t]);
        const players = s.players.filter((p) => p.team === t);
        expect(players.reduce((a, p) => a + p.stats.points, 0)).toBe(s.score[t]);
      }
      expect(s.score[0]).not.toBe(s.score[1]);
      let fgm = 0;
      let rebounds = 0;
      let steals = 0;
      let turnovers = 0;
      for (const p of s.players) {
        const b = p.stats;
        expect(b.fgm).toBeLessThanOrEqual(b.fga);
        expect(b.tpm).toBeLessThanOrEqual(b.tpa);
        expect(b.tpa).toBeLessThanOrEqual(b.fga);
        expect(b.dunks).toBeLessThanOrEqual(b.fgm);
        expect(b.points).toBe(2 * b.fgm + b.tpm);
        expect(b.assists).toBeLessThanOrEqual(s.players[p.idx ^ 1].stats.fgm);
        fgm += b.fgm;
        rebounds += b.rebounds;
        steals += b.steals;
        turnovers += b.turnovers;
      }
      expect(fgm).toBe(r.counts.score);
      expect(rebounds).toBe(r.counts.rebound ?? 0);
      expect(rebounds).toBeLessThanOrEqual(r.counts.miss ?? 0);
      expect(steals).toBe(r.counts.steal ?? 0);
      expect(turnovers).toBeGreaterThanOrEqual(steals);
      expect(r.counts.periodEnd).toBe(s.period);
      expect(r.counts.final).toBe(1);
      expect((r.kinds.dunk ?? 0) + (r.kinds.alleyOop ?? 0) + (r.kinds.doubleDunk ?? 0)).toBeGreaterThan(8);
      expect(r.counts.steal ?? 0).toBeGreaterThan(3);
      expect(r.counts.steal ?? 0).toBeLessThan(60);
      expect(r.counts.block ?? 0).toBeGreaterThan(2);
      expect(r.counts.block ?? 0).toBeLessThan(50);
    }
  });

  it('watchdog: 200 seeded matches reach final and the ball never stalls', () => {
    let total = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const r = playBotMatch(makeSetup({ seed }), 120000);
      expect(r.finished, `seed ${seed} did not finish`).toBe(true);
      expect(r.longestBallMode, `seed ${seed} ball stalled`).toBeLessThan(1100);
      expect(Number.isFinite(r.state.ball.pos.x + r.state.ball.pos.y + r.state.ball.pos.z)).toBe(true);
      for (const p of r.state.players) expect(Number.isFinite(p.pos.x + p.pos.y + p.pos.z + p.turbo)).toBe(true);
      total += r.state.score[0] + r.state.score[1];
    }
    const avg = total / 400;
    expect(avg).toBeGreaterThan(35);
    expect(avg).toBeLessThan(70);
  }, 120000);

  it('modifiers and odd builds do not break a match', () => {
    const r = playBotMatch(
      makeSetup({
        seed: 4,
        modifiers: { moonGravity: true, unlimitedTurbo: true, alwaysOnFire: true },
        attrs: [
          { height: 10, weight: 10, speed: 0, power: 10, shooting: 0, dunking: 10, stealing: 0, blocking: 0 },
          { height: 0, weight: 0, speed: 10, power: 0, shooting: 10, dunking: 0, stealing: 10, blocking: 10 },
          {},
          {},
        ],
        perks: [['superRebounder'], [], [], []],
      }),
    );
    expect(r.finished).toBe(true);
  });
});
