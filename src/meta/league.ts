import {
  ATTR_KEYS,
  type ArenaId,
  type AthleteDef,
  type Attributes,
  type ControlSource,
  type LogoSpec,
  type PerkId,
  type TeamSetup,
  type Uniform,
} from '../shared/types';
import { BOSS_TEAM_ROWS, SECRET_TEAM_ROWS, TEAM_ROWS, type AthleteRow, type TeamRow, type TeamTier } from './leagueData';

export type { TeamTier } from './leagueData';

export const GAME_TITLE = 'TECHNICAL FOWL';
export const LADDER_NAME = 'THE PECKING ORDER';
export const CREATE_PLAYER_NAME = 'BUILD-A-BIRD';
export const ON_FIRE_LABEL = 'ON FRYER';

export const LEAGUE_CONFIG = {
  /** Allowed attribute totals per athlete, by team tier. */
  tierTotals: {
    1: [38, 46],
    2: [42, 50],
    3: [45, 54],
    4: [48, 58],
    5: [52, 62],
  } as Record<TeamTier, [number, number]>,
  secretTotals: [56, 64] as [number, number],
  bossTotals: [60, 64] as [number, number],
  /** A pair scores its better rating in each attribute, plus this share of its worse rating. */
  pairOverlapWeight: 0.6,
};

export type TeamKind = 'league' | 'boss' | 'secret';

export interface Team {
  id: string;
  city: string;
  name: string;
  abbr: string;
  uniform: Uniform;
  altUniform: Uniform;
  logo: LogoSpec;
  arenaId: ArenaId;
  tier: TeamTier;
  blurb: string;
  /** Five birds, except the boss team, which has two. */
  roster: AthleteDef[];
  kind: TeamKind;
}

export interface TeamSetupOptions {
  alt?: boolean;
  perks?: [PerkId[], PerkId[]];
}

function buildAthlete(teamId: string, row: AthleteRow): AthleteDef {
  const [name, nickname, archetype, ratings, headId, skinTone, jerseyNumber] = row;
  const values = ratings.split(' ').map(Number);
  const attrs = Object.fromEntries(ATTR_KEYS.map((key, i) => [key, values[i]])) as Attributes;
  return {
    id: `${teamId}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name,
    ...(nickname ? { nickname } : {}),
    attrs,
    appearance: { headId, skinTone, jerseyNumber },
    archetype,
  };
}

function buildTeam(row: TeamRow, kind: TeamKind): Team {
  const [primary, secondary, trim] = row.colors;
  return {
    id: row.id,
    city: row.city,
    name: row.name,
    abbr: row.abbr,
    uniform: { primary, secondary, trim },
    altUniform: { primary: secondary, secondary: primary, trim },
    logo: row.logo,
    arenaId: row.arenaId,
    tier: row.tier,
    blurb: row.blurb,
    roster: row.roster.map((athlete) => buildAthlete(row.id, athlete)),
    kind,
  };
}

export const LEAGUE: readonly Team[] = TEAM_ROWS.map((row) => buildTeam(row, 'league'));
/** The final boss of The Pecking Order. */
export const BOSS_TEAM: Team = buildTeam(BOSS_TEAM_ROWS[0], 'boss');
export const SECRET_TEAMS: readonly Team[] = SECRET_TEAM_ROWS.map((row) => buildTeam(row, 'secret'));

const teamsById = new Map([...LEAGUE, BOSS_TEAM, ...SECRET_TEAMS].map((team) => [team.id, team]));
const athletesById = new Map(
  [...teamsById.values()].flatMap((team) => team.roster.map((athlete) => [athlete.id, athlete])),
);

export function getTeam(id: string): Team | undefined {
  return teamsById.get(id);
}

export function getAthlete(id: string): AthleteDef | undefined {
  return athletesById.get(id);
}

export function attrTotal(attrs: Attributes): number {
  return ATTR_KEYS.reduce((sum, key) => sum + attrs[key], 0);
}

function pairScore(a: AthleteDef, b: AthleteDef): number {
  return ATTR_KEYS.reduce((sum, key) => {
    const high = Math.max(a.attrs[key], b.attrs[key]);
    const low = Math.min(a.attrs[key], b.attrs[key]);
    return sum + high + low * LEAGUE_CONFIG.pairOverlapWeight;
  }, 0);
}

/** The two athletes who cover the most attributes between them, stronger athlete first. */
export function bestPair(team: Team): [AthleteDef, AthleteDef] {
  let best: [AthleteDef, AthleteDef] = [team.roster[0], team.roster[1]];
  let bestScore = -Infinity;
  team.roster.forEach((a, i) => {
    for (const b of team.roster.slice(i + 1)) {
      const score = pairScore(a, b);
      if (score > bestScore) {
        bestScore = score;
        best = attrTotal(b.attrs) > attrTotal(a.attrs) ? [b, a] : [a, b];
      }
    }
  });
  return best;
}

/** Strength of the team's best pair on a 0..100 scale. */
export function teamRating(team: Team): number {
  const perfect = ATTR_KEYS.length * 10 * (1 + LEAGUE_CONFIG.pairOverlapWeight);
  return Math.round((pairScore(...bestPair(team)) / perfect) * 100);
}

const ladder: readonly Team[] = [
  ...[...LEAGUE].sort((a, b) => a.tier - b.tier || teamRating(a) - teamRating(b)),
  BOSS_TEAM,
  ...SECRET_TEAMS,
];

/** Career order: weakest to strongest league team, the boss team, then the secret teams. */
export function ladderOrder(): readonly Team[] {
  return ladder;
}

export function makeTeamSetup(
  team: Team,
  athleteIds: [string, string],
  controls: [ControlSource, ControlSource],
  opts: TeamSetupOptions = {},
): TeamSetup {
  if (athleteIds[0] === athleteIds[1]) {
    throw new Error(`Team ${team.id} cannot field ${athleteIds[0]} twice`);
  }
  const slot = (i: 0 | 1) => {
    const athlete = team.roster.find((candidate) => candidate.id === athleteIds[i]);
    if (!athlete) throw new Error(`Team ${team.id} has no athlete ${athleteIds[i]}`);
    return { athlete, control: controls[i], perks: [...(opts.perks?.[i] ?? [])] };
  };
  return {
    teamId: team.id,
    name: team.name,
    abbr: team.abbr,
    uniform: opts.alt ? team.altUniform : team.uniform,
    players: [slot(0), slot(1)],
  };
}
