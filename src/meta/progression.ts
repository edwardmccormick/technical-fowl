import type { BoxLine } from '../sim/types';
import {
  ATTR_KEYS,
  HUMAN_HEAD_IDS,
  type ArenaId,
  type AttrKey,
  type Attributes,
  type Difficulty,
  type HeadId,
  type Modifiers,
  type PerkId,
} from '../shared/types';
import { BOSS_TEAM, LEAGUE, SECRET_TEAMS, attrTotal, getTeam, ladderOrder, type Team } from './league';
import type { Profile } from './profile';
import { SPECIES } from './species';

export type Ruleset = 'arcade' | 'console';

export const PROGRESSION_CONFIG = {
  startPoints: 40,
  attrMin: 0,
  attrMax: 10,
  maxPerks: 2,
  pointAwards: {
    arcade: { points: 2, perWins: 3 },
    console: { points: 2, perWins: 4 },
  } as Record<Ruleset, { points: number; perWins: number }>,
  /** Each entry applies from its ladder position (0-based) upward. */
  difficultySteps: [
    { from: 0, difficulty: 'rookie' },
    { from: 8, difficulty: 'pro' },
    { from: 18, difficulty: 'allstar' },
    { from: 26, difficulty: 'legend' },
  ] as { from: number; difficulty: Difficulty }[],
  cpuStrength: { first: 0.15, last: 1 },
};

export const START_POINTS = PROGRESSION_CONFIG.startPoints;

/** Points beyond this have no attribute left to fill. */
export const MAX_EARNED_POINTS =
  ATTR_KEYS.length * PROGRESSION_CONFIG.attrMax - PROGRESSION_CONFIG.startPoints;

export interface GameSummary {
  mode: 'career' | 'exhibition';
  won: boolean;
  teamScore: number;
  oppScore: number;
  opponentTeamId: string;
  teammateAthleteId: string;
  /** The created player's line. */
  box: BoxLine;
  /** ISO date string. */
  date: string;
}

export interface Validation {
  ok: boolean;
  errors: string[];
}

export interface BuildValidation extends Validation {
  total: number;
  remaining: number;
}

export function budgetFor(profile: Pick<Profile, 'earnedPoints'>): number {
  return PROGRESSION_CONFIG.startPoints + profile.earnedPoints;
}

export function validateBuild(attrs: Attributes, budget: number): BuildValidation {
  const { attrMin, attrMax } = PROGRESSION_CONFIG;
  const errors = ATTR_KEYS.filter(
    (key) => !Number.isInteger(attrs[key]) || attrs[key] < attrMin || attrs[key] > attrMax,
  ).map((key) => `${key} must be a whole number from ${attrMin} to ${attrMax}`);
  const total = attrTotal(attrs);
  if (total > budget) errors.push(`Build uses ${total} points but the budget is ${budget}`);
  return { ok: errors.length === 0, errors, total, remaining: budget - total };
}

/** Returns the new attributes, or null if the change breaks a cap or the budget. */
export function adjustAttr(
  attrs: Attributes,
  key: AttrKey,
  delta: number,
  budget: number,
): Attributes | null {
  const next = { ...attrs, [key]: attrs[key] + delta };
  return validateBuild(next, budget).ok ? next : null;
}

type PerkRule =
  | { kind: 'start' }
  | { kind: 'wins'; count: number }
  | { kind: 'teamsDefeated'; count: number }
  | { kind: 'budget'; count: number };

export interface PerkInfo {
  id: PerkId;
  label: string;
  description: string;
  rule: PerkRule;
  hint: string;
}

export const PERKS: readonly PerkInfo[] = [
  {
    id: 'bigHead',
    label: 'BIG HEAD',
    description: 'Your bird plays with an oversized head.',
    rule: { kind: 'start' },
    hint: 'Available from the start',
  },
  {
    id: 'hideIndicator',
    label: 'NO MARKER',
    description: 'Hides the marker that shows your position.',
    rule: { kind: 'start' },
    hint: 'Available from the start',
  },
  {
    id: 'hideTurbo',
    label: 'SECRET TANK',
    description: 'Hides your turbo meter from everyone.',
    rule: { kind: 'wins', count: 1 },
    hint: 'Win 1 career game',
  },
  {
    id: 'bigTeammateHead',
    label: 'BIG BIRDBRAIN',
    description: 'Your wingman plays with an oversized head.',
    rule: { kind: 'wins', count: 3 },
    hint: 'Win 3 career games',
  },
  {
    id: 'hideAttributes',
    label: 'MYSTERY BIRD',
    description: 'Opponents cannot see your ratings.',
    rule: { kind: 'teamsDefeated', count: 5 },
    hint: 'Defeat 5 teams',
  },
  {
    id: 'superRebounder',
    label: 'GLASS MAGNET',
    description: 'You reach more rebounds.',
    rule: { kind: 'teamsDefeated', count: 10 },
    hint: 'Defeat 10 teams',
  },
  {
    id: 'smartTeammate',
    label: 'WISE WINGMAN',
    description: 'Your CPU wingman makes better decisions.',
    rule: { kind: 'budget', count: 70 },
    hint: 'Raise your attribute budget to 70',
  },
];

export function teamsDefeated(profile: Profile): number {
  return Object.keys(profile.defeated).length;
}

function meetsPerkRule(profile: Profile, rule: PerkRule): boolean {
  switch (rule.kind) {
    case 'start':
      return true;
    case 'wins':
      return profile.record.wins >= rule.count;
    case 'teamsDefeated':
      return teamsDefeated(profile) >= rule.count;
    case 'budget':
      return budgetFor(profile) >= rule.count;
  }
}

export function availablePerks(profile: Profile): PerkId[] {
  return PERKS.filter((perk) => meetsPerkRule(profile, perk.rule)).map((perk) => perk.id);
}

export function validatePerks(profile: Profile, perks: readonly PerkId[]): Validation {
  const errors: string[] = [];
  if (perks.length > PROGRESSION_CONFIG.maxPerks) {
    errors.push(`Select at most ${PROGRESSION_CONFIG.maxPerks} perks`);
  }
  if (new Set(perks).size !== perks.length) errors.push('Select each perk only once');
  const available = availablePerks(profile);
  for (const perk of new Set(perks)) {
    if (!available.includes(perk)) errors.push(`Perk ${perk} is locked`);
  }
  return { ok: errors.length === 0, errors };
}

export type UnlockKind = 'head' | 'arena' | 'modifier' | 'team';

export interface Unlock {
  /** `${kind}:${target}` */
  id: string;
  kind: UnlockKind;
  target: string;
  label: string;
  hint: string;
  test: (profile: Profile, lastGame?: GameSummary) => boolean;
}

type UnlockTest = Unlock['test'];

const wins = (count: number): UnlockTest => (profile) => profile.record.wins >= count;
const losses = (count: number): UnlockTest => (profile) => profile.record.losses >= count;
const careerPoints = (count: number): UnlockTest => (profile) => profile.totals.points >= count;
const gamesPlayed = (count: number): UnlockTest => (profile) =>
  profile.record.wins + profile.record.losses >= count;
const defeated = (count: number): UnlockTest => (profile) => teamsDefeated(profile) >= count;
const beat = (teamId: string): UnlockTest => (profile) => Object.hasOwn(profile.defeated, teamId);
const winStreak = (count: number): UnlockTest => (profile) => profile.streaks.best >= count;
const inOneGame = (stat: keyof BoxLine, count: number): UnlockTest => (_, lastGame) =>
  lastGame !== undefined && lastGame.box[stat] >= count;

function unlock(
  kind: UnlockKind,
  target: string,
  label: string,
  hint: string,
  test: UnlockTest,
): Unlock {
  return { id: `${kind}:${target}`, kind, target, label, hint, test };
}

const head = (target: HeadId, hint: string, test: UnlockTest) =>
  unlock('head', target, SPECIES[target].label, hint, test);
const arena = (target: ArenaId, label: string, hint: string, test: UnlockTest) =>
  unlock('arena', target, label, hint, test);
const modifier = (target: keyof Modifiers, label: string, hint: string, test: UnlockTest) =>
  unlock('modifier', target, label, hint, test);

export const UNLOCKS: readonly Unlock[] = [
  head('turkey', 'Win 1 career game', wins(1)),
  head('chick', 'Play 3 career games', gamesPlayed(3)),
  head('dodo', 'Lose 3 career games', losses(3)),
  head('rubberduck', 'Defeat 3 teams', defeated(3)),
  head('robobird', 'Defeat 10 teams', defeated(10)),
  head('decoy', 'Defeat 20 teams', defeated(20)),
  head('bonebird', 'Win 5 career games in a row', winStreak(5)),
  head('phoenix', 'Win 10 career games in a row', winStreak(10)),
  head('dinobird', 'Make 10 dunks in one game', inOneGame('dunks', 10)),
  head('hummingbird', 'Make 10 assists in one game', inOneGame('assists', 10)),
  head('vulture', 'Get 12 rebounds in one game', inOneGame('rebounds', 12)),
  head('pirateparrot', 'Make 8 steals in one game', inOneGame('steals', 8)),
  head('shoebill', 'Make 6 blocks in one game', inOneGame('blocks', 6)),
  head('cassowary', 'Make 10 shoves in one game', inOneGame('shoves', 10)),
  head('kingduck', 'Defeat the Royal Quackers', beat('crownroost')),
  head('kiwi', 'Defeat the Oddbirds', beat('lostmigration')),
  head('man', 'Defeat the Lucky Clucks at the top of The Pecking Order', beat('beanharbor')),
  arena('rooftop', 'Rooftop', 'Defeat 5 teams', defeated(5)),
  arena('volcano', 'Volcano', 'Defeat 15 teams', defeated(15)),
  arena('lunar', 'Lunar Base', 'Defeat 25 teams', defeated(25)),
  modifier('bigHeads', 'Big Heads', 'Win 2 career games', wins(2)),
  modifier('tinyPlayers', 'Tiny Birds', 'Defeat 8 teams', defeated(8)),
  modifier('moonGravity', 'Moon Gravity', 'Defeat 12 teams', defeated(12)),
  modifier('unlimitedTurbo', 'Unlimited Turbo', 'Score 500 career points', careerPoints(500)),
  modifier('alwaysOnFire', 'Always On Fryer', 'Defeat The Geese', beat('thegeese')),
  unlock('team', 'thegeese', 'The Geese', 'Defeat all 30 league teams', (profile) => beatWholeLeague(profile)),
  unlock('team', 'crownroost', 'Royal Quackers', 'Defeat The Geese', beat('thegeese')),
  unlock('team', 'lostmigration', 'Oddbirds', 'Defeat the Royal Quackers', beat('crownroost')),
  unlock('team', 'beanharbor', 'Lucky Clucks', 'Defeat the Oddbirds', beat('lostmigration')),
];

/** Returns ids of unlocks that the profile does not hold yet. Exhibition games unlock nothing. */
export function checkUnlocks(profile: Profile, gameSummary?: GameSummary): string[] {
  if (gameSummary?.mode === 'exhibition') return [];
  return UNLOCKS.filter(
    (entry) => !profile.unlocks.includes(entry.id) && entry.test(profile, gameSummary),
  ).map((entry) => entry.id);
}

export function isUnlocked(profile: Profile, kind: UnlockKind, target: string): boolean {
  return profile.unlocks.includes(`${kind}:${target}`);
}

function unlockedTargets(profile: Profile, kind: UnlockKind): string[] {
  return UNLOCKS.filter((entry) => entry.kind === kind && profile.unlocks.includes(entry.id)).map(
    (entry) => entry.target,
  );
}

export function availableHeads(profile: Profile): HeadId[] {
  return [...HUMAN_HEAD_IDS, ...(unlockedTargets(profile, 'head') as HeadId[])];
}

export function availableArenas(profile: Profile): ArenaId[] {
  return ['royal', ...(unlockedTargets(profile, 'arena') as ArenaId[])];
}

export function availableModifiers(profile: Profile): (keyof Modifiers)[] {
  return unlockedTargets(profile, 'modifier') as (keyof Modifiers)[];
}

export function availableTeams(profile: Profile): Team[] {
  return [...LEAGUE, ...[BOSS_TEAM, ...SECRET_TEAMS].filter((team) => isUnlocked(profile, 'team', team.id))];
}

export interface OpponentDifficulty {
  difficulty: Difficulty;
  /** CPU strength, 0..1. */
  strength: number;
}

export function ladderDifficulty(position: number): OpponentDifficulty {
  const { cpuStrength, difficultySteps } = PROGRESSION_CONFIG;
  const last = ladderOrder().length - 1;
  const clamped = Math.min(last, Math.max(0, position));
  const step = difficultySteps.filter((entry) => clamped >= entry.from).at(-1) ?? difficultySteps[0];
  return {
    difficulty: step.difficulty,
    strength: cpuStrength.first + (cpuStrength.last - cpuStrength.first) * (clamped / last),
  };
}

export interface LadderOpponent extends OpponentDifficulty {
  team: Team;
  /** 0-based ladder position. */
  position: number;
}

/** The lowest undefeated ladder team, or null after the player defeats every team. */
export function nextOpponent(profile: Profile): LadderOpponent | null {
  const position = ladderOrder().findIndex((team) => !Object.hasOwn(profile.defeated, team.id));
  if (position < 0) return null;
  return { team: ladderOrder()[position], position, ...ladderDifficulty(position) };
}

export interface ChecklistEntry extends LadderOpponent {
  defeated: Profile['defeated'][string] | null;
  record: { wins: number; losses: number };
  /** True if the player can choose this team: already defeated, or next on the ladder. */
  open: boolean;
}

export function opponentChecklist(profile: Profile): ChecklistEntry[] {
  const next = nextOpponent(profile)?.position ?? -1;
  return ladderOrder().map((team, position) => {
    const win = Object.hasOwn(profile.defeated, team.id) ? profile.defeated[team.id] : null;
    const { wins: won, losses } = profile.opponents[team.id] ?? { wins: 0, losses: 0 };
    return {
      team,
      position,
      ...ladderDifficulty(position),
      defeated: win,
      record: { wins: won, losses },
      open: win !== null || position === next,
    };
  });
}

export function beatWholeLeague(profile: Profile): boolean {
  return LEAGUE.every((team) => Object.hasOwn(profile.defeated, team.id));
}

/** True after the player defeats The Geese, the final boss of The Pecking Order. */
export function isLeagueChampion(profile: Profile): boolean {
  return Object.hasOwn(profile.defeated, BOSS_TEAM.id);
}

export type CareerStage = 'league' | 'boss' | 'secret' | 'complete';

export function careerStage(profile: Profile): CareerStage {
  return nextOpponent(profile)?.team.kind ?? 'complete';
}

export interface GameResult {
  profile: Profile;
  pointsAwarded: number;
  newUnlocks: string[];
  /** Ladder teams defeated for the first time by this game: 0 or 1. */
  laddersAdvanced: number;
}

function addBox(totals: BoxLine, box: BoxLine): BoxLine {
  const sum = { ...totals };
  for (const key of Object.keys(totals) as (keyof BoxLine)[]) sum[key] += box[key];
  return sum;
}

function addResult<T extends { wins: number; losses: number }>(record: T, won: boolean): T {
  return { ...record, wins: record.wins + (won ? 1 : 0), losses: record.losses + (won ? 0 : 1) };
}

function awardPoints(profile: Profile): number {
  const { points, perWins } = PROGRESSION_CONFIG.pointAwards[profile.ruleset];
  profile.winsTowardPoints += 1;
  if (profile.winsTowardPoints < perWins) return 0;
  profile.winsTowardPoints = 0;
  const awarded = Math.min(points, MAX_EARNED_POINTS - profile.earnedPoints);
  profile.earnedPoints += awarded;
  return awarded;
}

/** Pure: returns an updated copy and leaves the input profile unchanged. */
export function applyGameResult(profile: Profile, summary: GameSummary): GameResult {
  const { won, box, opponentTeamId, teammateAthleteId } = summary;
  if (summary.mode === 'exhibition') {
    const exhibition = {
      ...addResult(profile.exhibition, won),
      totals: addBox(profile.exhibition.totals, box),
    };
    return { profile: { ...profile, exhibition }, pointsAwarded: 0, newUnlocks: [], laddersAdvanced: 0 };
  }

  const noGames = { wins: 0, losses: 0 };
  const current = won ? profile.streaks.current + 1 : 0;
  const next: Profile = {
    ...profile,
    record: addResult(profile.record, won),
    streaks: { current, best: Math.max(profile.streaks.best, current) },
    totals: addBox(profile.totals, box),
    opponents: {
      ...profile.opponents,
      [opponentTeamId]: addResult(profile.opponents[opponentTeamId] ?? noGames, won),
    },
    teammates: {
      ...profile.teammates,
      [teammateAthleteId]: addResult(profile.teammates[teammateAthleteId] ?? noGames, won),
    },
  };

  const firstWin =
    won && getTeam(opponentTeamId) !== undefined && !Object.hasOwn(profile.defeated, opponentTeamId);
  if (firstWin) {
    next.defeated = {
      ...profile.defeated,
      [opponentTeamId]: {
        date: summary.date,
        teamScore: summary.teamScore,
        oppScore: summary.oppScore,
      },
    };
  }

  const pointsAwarded = won ? awardPoints(next) : 0;
  const newUnlocks = checkUnlocks(next, summary);
  next.unlocks = [...profile.unlocks, ...newUnlocks];
  return { profile: next, pointsAwarded, newUnlocks, laddersAdvanced: firstWin ? 1 : 0 };
}

export interface DerivedStats {
  games: number;
  winPct: number;
  fgPct: number;
  tpPct: number;
  perGame: BoxLine;
}

const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : 0);

/** Percentages are fractions from 0 to 1. */
export function derivedStats(record: { wins: number; losses: number }, totals: BoxLine): DerivedStats {
  const games = record.wins + record.losses;
  const perGame = { ...totals };
  for (const key of Object.keys(totals) as (keyof BoxLine)[]) perGame[key] = ratio(totals[key], games);
  return {
    games,
    winPct: ratio(record.wins, games),
    fgPct: ratio(totals.fgm, totals.fga),
    tpPct: ratio(totals.tpm, totals.tpa),
    perGame,
  };
}

export function careerStats(profile: Profile): DerivedStats {
  return derivedStats(profile.record, profile.totals);
}

export function exhibitionStats(profile: Profile): DerivedStats {
  return derivedStats(profile.exhibition, profile.exhibition.totals);
}
