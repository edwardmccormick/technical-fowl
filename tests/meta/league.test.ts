import { describe, expect, it } from 'vitest';
import {
  ARENA_IDS,
  ATTR_KEYS,
  HUMAN_HEAD_IDS,
  LOGO_ICONS,
  SECRET_HEAD_IDS,
  type Archetype,
  type AttrKey,
} from '../../src/shared/types';
import {
  BOSS_TEAM,
  LEAGUE,
  LEAGUE_CONFIG,
  SECRET_TEAMS,
  attrTotal,
  bestPair,
  getAthlete,
  getTeam,
  ladderOrder,
  makeTeamSetup,
  teamRating,
} from '../../src/meta';

const FULL_TEAMS = [...LEAGUE, ...SECRET_TEAMS];
const ALL = [...FULL_TEAMS, BOSS_TEAM];
const ATHLETES = ALL.flatMap((team) => team.roster);
const SIGNATURES: Record<Exclude<Archetype, 'custom'>, AttrKey[]> = {
  playmaker: ['speed', 'stealing'],
  sharpshooter: ['shooting'],
  dunker: ['dunking'],
  defender: ['stealing'],
  bruiser: ['power'],
  rimProtector: ['blocking'],
  wing: ['speed'],
};

const unique = (values: unknown[]) => new Set(values).size === values.length;

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('league', () => {
  it('has 30 league teams, six per tier, and three secret teams', () => {
    expect(LEAGUE).toHaveLength(30);
    expect(SECRET_TEAMS).toHaveLength(3);
    for (const tier of [1, 2, 3, 4, 5]) {
      expect(LEAGUE.filter((team) => team.tier === tier)).toHaveLength(6);
    }
  });

  it('has unique team ids, names, abbreviations, icons and primary colors', () => {
    expect(unique(ALL.map((team) => team.id))).toBe(true);
    expect(unique(ALL.map((team) => team.name))).toBe(true);
    expect(unique(ALL.map((team) => team.abbr))).toBe(true);
    expect(unique(ALL.map((team) => team.logo.icon))).toBe(true);
    expect(unique(ALL.map((team) => team.uniform.primary))).toBe(true);
  });

  it.each(ALL.map((team) => [team.id, team] as const))('%s has valid team data', (_, team) => {
    expect(team.abbr).toMatch(/^[A-Z]{3}$/);
    expect(LOGO_ICONS).toContain(team.logo.icon);
    expect(ARENA_IDS).toContain(team.arenaId);
    expect(team.blurb.length).toBeLessThanOrEqual(60);
    for (const color of [...Object.values(team.uniform), ...Object.values(team.altUniform)]) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/);
    }
    expect(contrast(team.uniform.primary, team.uniform.secondary)).toBeGreaterThan(2.5);
    const size = team.kind === 'boss' ? 2 : 5;
    expect(team.roster).toHaveLength(size);
    expect(new Set(team.roster.map((athlete) => athlete.archetype)).size).toBe(size);
    expect(unique(team.roster.map((athlete) => athlete.appearance.jerseyNumber))).toBe(true);
    if (team.kind !== 'boss') {
      expect(unique(team.roster.map((athlete) => athlete.appearance.headId))).toBe(true);
    }
  });

  it('has unique, legal athletes', () => {
    expect(unique(ATHLETES.map((athlete) => athlete.id))).toBe(true);
    expect(unique(ATHLETES.map((athlete) => athlete.name))).toBe(true);
    expect(unique(ATHLETES.map((athlete) => ATTR_KEYS.map((key) => athlete.attrs[key]).join()))).toBe(true);
    for (const athlete of ATHLETES) {
      expect(athlete.name).toMatch(/^[A-Z ]{1,12}$/);
      expect(athlete.appearance.skinTone).toBeGreaterThanOrEqual(0);
      expect(athlete.appearance.skinTone).toBeLessThanOrEqual(5);
      expect(athlete.appearance.jerseyNumber).toBeLessThanOrEqual(99);
      for (const key of ATTR_KEYS) {
        expect(Number.isInteger(athlete.attrs[key])).toBe(true);
        expect(athlete.attrs[key]).toBeGreaterThanOrEqual(0);
        expect(athlete.attrs[key]).toBeLessThanOrEqual(10);
      }
    }
  });

  it('gives each athlete the top rating in the archetype signature', () => {
    for (const athlete of ATHLETES) {
      const keys = SIGNATURES[athlete.archetype as Exclude<Archetype, 'custom'>];
      const top = Math.max(...Object.values(athlete.attrs));
      expect(keys.some((key) => athlete.attrs[key] === top), athlete.id).toBe(true);
    }
  });

  it('gives each star a signature strength and a real weakness', () => {
    for (const { roster } of FULL_TEAMS) {
      const ratings = Object.values(roster[0].attrs);
      expect(Math.max(...ratings)).toBeGreaterThanOrEqual(9);
      expect(Math.min(...ratings)).toBeLessThanOrEqual(3);
    }
  });

  it('keeps totals in the tier range', () => {
    for (const team of ALL) {
      const [lo, hi] = {
        league: LEAGUE_CONFIG.tierTotals[team.tier],
        boss: LEAGUE_CONFIG.bossTotals,
        secret: LEAGUE_CONFIG.secretTotals,
      }[team.kind];
      for (const athlete of team.roster) {
        expect(attrTotal(athlete.attrs), athlete.id).toBeGreaterThanOrEqual(lo);
        expect(attrTotal(athlete.attrs), athlete.id).toBeLessThanOrEqual(hi);
      }
    }
  });

  it('reserves secret species for secret teams and uses every archetype', () => {
    for (const team of ALL) {
      const heads: readonly string[] = team.kind === 'secret' ? SECRET_HEAD_IDS : HUMAN_HEAD_IDS;
      for (const athlete of team.roster) expect(heads).toContain(athlete.appearance.headId);
    }
    expect(new Set(ATHLETES.map((athlete) => athlete.archetype)).size).toBe(7);
  });

  it('orders the ladder from weakest to strongest, then The Geese, then the secret teams', () => {
    const order = ladderOrder();
    expect(order).toHaveLength(34);
    expect(order.slice(30)).toEqual([BOSS_TEAM, ...SECRET_TEAMS]);
    for (let i = 1; i < 30; i++) {
      const [before, after] = [order[i - 1], order[i]];
      expect(before.tier).toBeLessThanOrEqual(after.tier);
      if (before.tier === after.tier) expect(teamRating(before)).toBeLessThanOrEqual(teamRating(after));
    }
  });

  it('ends the ladder with LARRY MAN, the only athlete with a trait', () => {
    const team = ladderOrder().at(-1)!;
    expect(team).toMatchObject({ id: 'beanharbor', kind: 'secret' });
    expect(team.roster[0]).toMatchObject({
      name: 'LARRY MAN',
      appearance: { headId: 'man', jerseyNumber: 33 },
      traits: ['surePass'],
      attrs: { shooting: 10, dunking: 1 },
    });
    expect(ATHLETES.filter((athlete) => athlete.traits)).toEqual([team.roster[0]]);
  });

  it('always fields the star first', () => {
    for (const team of ALL) {
      const [star, partner] = bestPair(team);
      expect(star).toBe(team.roster[0]);
      expect(partner).not.toBe(star);
    }
  });

  it('dresses The Geese in white and red', () => {
    expect(BOSS_TEAM.uniform.primary).toBe('#ffffff');
    expect(BOSS_TEAM.roster.map((goose) => goose.appearance.jerseyNumber)).toEqual([33, 54]);
  });

  it('finds teams and athletes', () => {
    expect(getTeam('thegeese')).toBe(BOSS_TEAM);
    expect(getTeam('nowhere')).toBeUndefined();
    expect(getAthlete(LEAGUE[0].roster[2].id)).toBe(LEAGUE[0].roster[2]);
  });

  it('builds a team setup and rejects illegal lineups', () => {
    const team = LEAGUE[0];
    const [a, b] = bestPair(team);
    expect(a.id).not.toBe(b.id);
    const setup = makeTeamSetup(team, [a.id, b.id], [{ kind: 'human', pad: 0 }, { kind: 'cpu' }], {
      alt: true,
      perks: [['bigHead'], []],
    });
    expect(setup.uniform).toEqual(team.altUniform);
    expect(setup.players[0]).toEqual({ athlete: a, control: { kind: 'human', pad: 0 }, perks: ['bigHead'] });
    const cpu = { kind: 'cpu' } as const;
    expect(() => makeTeamSetup(team, [a.id, a.id], [cpu, cpu])).toThrow();
    expect(() => makeTeamSetup(team, [a.id, LEAGUE[1].roster[0].id], [cpu, cpu])).toThrow();
  });
});
