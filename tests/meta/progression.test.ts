import { describe, expect, it } from 'vitest';
import {
  ARENA_IDS,
  ATTR_KEYS,
  SECRET_HEAD_IDS,
  type Attributes,
} from '../../src/shared/types';
import { emptyBoxLine, type BoxLine } from '../../src/sim/types';
import {
  LEAGUE,
  MAX_EARNED_POINTS,
  START_POINTS,
  UNLOCKS,
  adjustAttr,
  applyGameResult,
  availableArenas,
  availableHeads,
  availableModifiers,
  availablePerks,
  availableTeams,
  budgetFor,
  careerStage,
  careerStats,
  createProfile,
  exhibitionStats,
  isLeagueChampion,
  ladderOrder,
  nextOpponent,
  opponentChecklist,
  validateBuild,
  validatePerks,
  type GameSummary,
  type Profile,
} from '../../src/meta';

const NOW = '2026-01-02T03:04:05.000Z';

function game(overrides: Partial<Omit<GameSummary, 'box'>> & { box?: Partial<BoxLine> } = {}): GameSummary {
  return {
    mode: 'career',
    won: true,
    teamScore: 50,
    oppScore: 40,
    opponentTeamId: LEAGUE[0].id,
    teammateAthleteId: LEAGUE[1].roster[0].id,
    date: NOW,
    ...overrides,
    box: { ...emptyBoxLine(), ...overrides.box },
  };
}

function winGames(profile: Profile, count: number): { profile: Profile; points: number } {
  let points = 0;
  for (let i = 0; i < count; i++) {
    const result = applyGameResult(profile, game());
    profile = result.profile;
    points += result.pointsAwarded;
  }
  return { profile, points };
}

function defeatTeams(profile: Profile, count: number): Profile {
  for (let i = 0; i < count; i++) {
    const opponent = nextOpponent(profile);
    if (!opponent) throw new Error('The ladder is complete');
    profile = applyGameResult(profile, game({ opponentTeamId: opponent.team.id })).profile;
  }
  return profile;
}

const fill = (value: number) =>
  Object.fromEntries(ATTR_KEYS.map((key) => [key, value])) as Attributes;

describe('builds', () => {
  it('starts with a legal 40-point build', () => {
    const profile = createProfile('ACE', NOW);
    expect(budgetFor(profile)).toBe(START_POINTS);
    expect(validateBuild(profile.attrs, 40)).toEqual({ ok: true, errors: [], total: 40, remaining: 0 });
  });

  it('rejects builds over budget, outside caps or with fractions', () => {
    expect(validateBuild({ ...fill(5), speed: 6 }, 40).ok).toBe(false);
    expect(validateBuild({ ...fill(1), speed: 11 }, 40).ok).toBe(false);
    expect(validateBuild({ ...fill(1), speed: -1 }, 40).ok).toBe(false);
    expect(validateBuild({ ...fill(1), speed: 2.5 }, 40).ok).toBe(false);
    expect(validateBuild({ ...fill(1), speed: 10 }, 40).ok).toBe(true);
  });

  it('adjusts one attribute within the caps and the budget', () => {
    const attrs = fill(5);
    expect(adjustAttr(attrs, 'speed', 1, 40)).toBeNull();
    const lower = adjustAttr(attrs, 'weight', -5, 40)!;
    expect(lower.weight).toBe(0);
    expect(attrs.weight).toBe(5);
    expect(adjustAttr(lower, 'weight', -1, 40)).toBeNull();
    const fast = adjustAttr(lower, 'speed', 5, 40)!;
    expect(fast.speed).toBe(10);
    expect(adjustAttr(fast, 'speed', 1, 99)).toBeNull();
  });
});

describe('earned points', () => {
  it.each([
    ['arcade', 3],
    ['console', 4],
  ] as const)('awards 2 points per interval in %s', (ruleset, interval) => {
    let profile: Profile = { ...createProfile('ACE', NOW), ruleset };
    for (let win = 1; win <= 40; win++) {
      const result = applyGameResult(profile, game());
      profile = result.profile;
      expect(result.pointsAwarded).toBe(win % interval === 0 ? 2 : 0);
      expect(profile.earnedPoints).toBe(Math.floor(win / interval) * 2);
    }
  });

  it('stops at the maximum useful budget', () => {
    const { profile, points } = winGames(createProfile('ACE', NOW), 90);
    expect(points).toBe(MAX_EARNED_POINTS);
    expect(validateBuild(fill(10), budgetFor(profile)).ok).toBe(true);
  });

  it('gives nothing for losses or exhibition games', () => {
    let { profile } = winGames(createProfile('ACE', NOW), 2);
    profile = applyGameResult(profile, game({ won: false })).profile;
    profile = applyGameResult(profile, game({ mode: 'exhibition' })).profile;
    expect(profile.earnedPoints).toBe(0);
    expect(applyGameResult(profile, game()).pointsAwarded).toBe(2);
  });

  it('keeps earned points through redistribution', () => {
    const { profile } = winGames(createProfile('ACE', NOW), 6);
    const budget = budgetFor(profile);
    expect(budget).toBe(44);
    let attrs = adjustAttr(profile.attrs, 'dunking', 4, budget)!;
    attrs = adjustAttr(attrs, 'dunking', -9, budget)!;
    attrs = adjustAttr(attrs, 'shooting', 5, budget)!;
    const rebuilt = applyGameResult({ ...profile, attrs }, game({ won: false })).profile;
    expect(budgetFor(rebuilt)).toBe(44);
    expect(rebuilt.attrs).toEqual(attrs);
  });
});

describe('perks', () => {
  it('opens perks at each gate', () => {
    const fresh = createProfile('ACE', NOW);
    expect(availablePerks(fresh)).toEqual(['bigHead', 'hideIndicator']);
    expect(availablePerks(winGames(fresh, 1).profile)).toContain('hideTurbo');
    expect(availablePerks(winGames(fresh, 2).profile)).not.toContain('bigTeammateHead');
    expect(availablePerks(winGames(fresh, 3).profile)).toContain('bigTeammateHead');
    expect(availablePerks(defeatTeams(fresh, 4))).not.toContain('hideAttributes');
    expect(availablePerks(defeatTeams(fresh, 5))).toContain('hideAttributes');
    expect(availablePerks(defeatTeams(fresh, 9))).not.toContain('superRebounder');
    expect(availablePerks(defeatTeams(fresh, 10))).toContain('superRebounder');
    expect(availablePerks(winGames(fresh, 44).profile)).not.toContain('smartTeammate');
    expect(availablePerks(winGames(fresh, 45).profile)).toContain('smartTeammate');
  });

  it('limits the selection to two different unlocked perks', () => {
    const profile = winGames(createProfile('ACE', NOW), 1).profile;
    expect(validatePerks(profile, ['bigHead', 'hideTurbo']).ok).toBe(true);
    expect(validatePerks(profile, ['bigHead', 'hideTurbo', 'hideIndicator']).ok).toBe(false);
    expect(validatePerks(profile, ['bigHead', 'bigHead']).ok).toBe(false);
    expect(validatePerks(profile, ['superRebounder']).ok).toBe(false);
  });
});

describe('unlocks', () => {
  it('has one unlock for each secret head and each non-default arena', () => {
    const targets = (kind: string) =>
      UNLOCKS.filter((entry) => entry.kind === kind).map((entry) => entry.target).sort();
    expect(targets('head')).toEqual([...SECRET_HEAD_IDS].sort());
    expect(targets('arena')).toEqual(ARENA_IDS.filter((id) => id !== 'royal').sort());
    expect(targets('modifier')).toHaveLength(5);
    expect(new Set(UNLOCKS.map((entry) => entry.id)).size).toBe(UNLOCKS.length);
  });

  it('unlocks a feat once, also in a loss, but never in exhibition', () => {
    const fresh = createProfile('ACE', NOW);
    const feat = { won: false, box: { dunks: 10 } };
    expect(applyGameResult(fresh, game({ ...feat, mode: 'exhibition' })).newUnlocks).toEqual([]);
    const first = applyGameResult(fresh, game(feat));
    expect(first.newUnlocks).toEqual(['head:dinobird']);
    expect(availableHeads(first.profile)).toContain('dinobird');
    expect(applyGameResult(first.profile, game(feat)).newUnlocks).not.toContain('head:dinobird');
    expect(applyGameResult(fresh, game({ won: false, box: { dunks: 9 } })).newUnlocks).toEqual([]);
  });

  it('unlocks milestones along the ladder', () => {
    const fresh = createProfile('ACE', NOW);
    expect(availableArenas(fresh)).toEqual(['royal']);
    expect(availableArenas(defeatTeams(fresh, 5))).toEqual(['royal', 'rooftop']);
    expect(defeatTeams(fresh, 5).unlocks).toContain('head:bonebird');
    expect(availableModifiers(defeatTeams(fresh, 12))).toEqual(['bigHeads', 'tinyPlayers', 'moonGravity']);
    const scorer = applyGameResult(fresh, game({ box: { points: 500 } }));
    expect(scorer.newUnlocks).toContain('modifier:unlimitedTurbo');
  });
});

describe('applyGameResult', () => {
  it('tracks the record, streaks, totals and opponents without mutation', () => {
    const fresh = createProfile('ACE', NOW);
    const snapshot = structuredClone(fresh);
    const box = { points: 20, fgm: 8, fga: 16, tpm: 2, tpa: 8, assists: 4 };
    let profile = applyGameResult(fresh, game({ box })).profile;
    expect(fresh).toEqual(snapshot);
    profile = applyGameResult(profile, game({ box })).profile;
    profile = applyGameResult(profile, game({ box, won: false })).profile;
    profile = applyGameResult(profile, game({ box })).profile;
    expect(profile.record).toEqual({ wins: 3, losses: 1 });
    expect(profile.streaks).toEqual({ current: 1, best: 2 });
    expect(profile.totals.points).toBe(80);
    expect(profile.opponents[LEAGUE[0].id]).toEqual({ wins: 3, losses: 1 });
    expect(profile.teammates[LEAGUE[1].roster[0].id]).toEqual({ wins: 3, losses: 1 });
    const stats = careerStats(profile);
    expect(stats).toMatchObject({ games: 4, winPct: 0.75, fgPct: 0.5, tpPct: 0.25 });
    expect(stats.perGame.points).toBe(20);
  });

  it('keeps the first win on the checklist', () => {
    const fresh = createProfile('ACE', NOW);
    const id = LEAGUE[0].id;
    const loss = applyGameResult(fresh, game({ won: false }));
    expect(loss.laddersAdvanced).toBe(0);
    expect(loss.profile.defeated).toEqual({});
    const first = applyGameResult(loss.profile, game({ teamScore: 61 }));
    expect(first.laddersAdvanced).toBe(1);
    const again = applyGameResult(first.profile, game({ teamScore: 99, date: 'later' }));
    expect(again.laddersAdvanced).toBe(0);
    expect(again.profile.defeated[id]).toEqual({ date: NOW, teamScore: 61, oppScore: 40 });
    const entry = opponentChecklist(again.profile).find((row) => row.team.id === id)!;
    expect(entry).toMatchObject({ open: true, record: { wins: 2, losses: 1 } });
  });

  it('separates exhibition games', () => {
    const fresh = createProfile('ACE', NOW);
    const { profile } = applyGameResult(fresh, game({ mode: 'exhibition', box: { points: 9 } }));
    expect(profile).toEqual({ ...fresh, exhibition: profile.exhibition });
    expect(exhibitionStats(profile).perGame.points).toBe(9);
    expect(careerStats(profile)).toMatchObject({ games: 0, fgPct: 0 });
  });
});

describe('career ladder', () => {
  it('climbs to champion, then through the secret teams to completion', () => {
    let profile = createProfile('ACE', NOW);
    let strength = 0;
    for (const [position, team] of ladderOrder().entries()) {
      const next = nextOpponent(profile)!;
      expect(next).toMatchObject({ team, position });
      expect(next.strength).toBeGreaterThan(strength);
      strength = next.strength;
      expect(isLeagueChampion(profile)).toBe(position > 30);
      expect(careerStage(profile)).toBe(position < 30 ? 'league' : position === 30 ? 'boss' : 'secret');
      expect(availableHeads(profile)).not.toContain('man');
      expect(availableHeads(profile).includes('kiwi')).toBe(position === 33);
      expect(availableTeams(profile).some((entry) => entry.id === team.id)).toBe(true);
      profile = defeatTeams(profile, 1);
    }
    expect(strength).toBe(1);
    expect(nextOpponent(profile)).toBeNull();
    expect(careerStage(profile)).toBe('complete');
    expect(profile.unlocks).toEqual(
      expect.arrayContaining(['head:man', 'head:kiwi', 'team:beanharbor', 'head:kingduck', 'team:lostmigration', 'modifier:alwaysOnFire']),
    );
  });

  it('raises difficulty from rookie to legend', () => {
    const levels = opponentChecklist(createProfile('ACE', NOW)).map((entry) => entry.difficulty);
    expect([...new Set(levels)]).toEqual(['rookie', 'pro', 'allstar', 'legend']);
  });
});
