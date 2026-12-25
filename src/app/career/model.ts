import { colorDistance } from '../../gfx/pixels';
import {
  BOSS_TEAM,
  LEAGUE,
  PROFILE_CONFIG,
  PROGRESSION_CONFIG,
  adjustAttr,
  applySpecies,
  availableHeads,
  availableTeams,
  bestPair,
  budgetFor,
  getTeam,
  isLeagueChampion,
  teamsDefeated,
  toAthleteDef,
  validateBuild,
  validatePerks,
  type Profile,
  type SaveFile,
  type Team,
  type Unlock,
} from '../../meta';
import { ATTR_KEYS, type AttrKey, type Attributes, type HeadId, type PerkId, type Uniform } from '../../shared/types';

export const CAREER_CONFIG = {
  maxProfiles: 8,
  /** Below this distance two primary colors look alike on the court. */
  minColorDistance: 0.24,
  starterNames: ['DUCKY', 'WADDLES', 'BILLIAM', 'QUACKERS', 'FEATHERS', 'DRUMMY', 'EGGBERT', 'NESTOR'],
  customUniform: { primary: '#e8252f', secondary: '#ffd22e', trim: '#ffffff' } as Uniform,
};

export const SWATCHES = [
  '#e8252f', '#ff6a1f', '#ffb01f', '#ffe23a', '#9be22d', '#1f9e4b', '#13c7a8', '#38c6ff',
  '#2463e8', '#1b2a7a', '#7a35e0', '#d63bd0', '#ff6fae', '#8a4b22', '#f6f4ec', '#17141f',
] as const;

export const ATTR_INFO: Record<AttrKey, { label: string; short: string; effect: string }> = {
  height: { label: 'HEIGHT', short: 'HGT', effect: 'REACH FOR BLOCKS AND BOARDS. SHOTS OVER THE TOP.' },
  weight: { label: 'WEIGHT', short: 'WGT', effect: 'SHRUGS OFF SHOVES, BOXES OUT. SLOWER TAKEOFF.' },
  speed: { label: 'SPEED', short: 'SPD', effect: 'TOP SPEED, QUICK FEET AND A THRIFTY TURBO TANK.' },
  power: { label: 'POWER', short: 'PWR', effect: 'HARDER SHOVES, KNOCKDOWNS, STRONGER REBOUNDS.' },
  shooting: { label: 'SHOOTING', short: 'SHT', effect: 'JUMPERS AND THREES DROP. EASIER RELEASE TIMING.' },
  dunking: { label: 'DUNKING', short: 'DNK', effect: 'TAKE OFF FROM FARTHER OUT. FINISH THROUGH BODIES.' },
  stealing: { label: 'STEALING', short: 'STL', effect: 'LONGER SWIPES. PICKS OFF PASSES LIKE BREADCRUMBS.' },
  blocking: { label: 'BLOCKING', short: 'BLK', effect: 'HIGHER BLOCK JUMPS AND A WIDER SWAT WINDOW.' },
};

const SOLO_LABELS: Record<AttrKey, string> = {
  height: 'SKYSCRAPER',
  weight: 'BIG POULTRY',
  speed: 'JET STREAM',
  power: 'ENFORCER',
  shooting: 'SNIPER',
  dunking: 'RIM WRECKER',
  stealing: 'PICKPOCKET',
  blocking: 'SHOT EATER',
};

const PAIR_LABELS: Record<string, string> = {
  'height+weight': 'BARN DOOR',
  'height+speed': 'LONG STRIDER',
  'height+power': 'PAINT BOSS',
  'height+shooting': 'STRETCH BIRD',
  'height+dunking': 'RIM TENANT',
  'height+stealing': 'LONG CLAW',
  'height+blocking': 'NO-FLY ZONE',
  'weight+speed': 'GRAVY TRAIN',
  'weight+power': 'BULLDOZER',
  'weight+shooting': 'HEAVY ARTILLERY',
  'weight+dunking': 'CANNONBALL',
  'weight+stealing': 'SNEAKY TANK',
  'weight+blocking': 'BRICK COOP',
  'speed+power': 'BATTERING BIRD',
  'speed+shooting': 'RUN AND GUN',
  'speed+dunking': 'HIGH FLYER',
  'speed+stealing': 'GETAWAY BIRD',
  'speed+blocking': 'CHASEDOWN BIRD',
  'power+shooting': 'HEAT CANNON',
  'power+dunking': 'RIM WRECKER',
  'power+stealing': 'SMASH AND GRAB',
  'power+blocking': 'BOUNCER',
  'shooting+dunking': 'BUCKET GETTER',
  'shooting+stealing': 'THREE AND THIEF',
  'shooting+blocking': 'TWO-WAY SNIPER',
  'dunking+stealing': 'FAST BREAKER',
  'dunking+blocking': 'RIM LANDLORD',
  'stealing+blocking': 'LOCKDOWN BIRD',
};

/** Nickname for a build, from its final ratings. */
export function archetypeLabel(attrs: Attributes): string {
  const ranked = [...ATTR_KEYS].sort((a, b) => attrs[b] - attrs[a]);
  const [first, second] = ranked;
  if (attrs[first] - attrs[ranked[ranked.length - 1]] <= 2) return 'ALL-AROUND BIRD';
  if (attrs[first] - attrs[second] >= 2) return SOLO_LABELS[first];
  const pair = ATTR_KEYS.filter((key) => key === first || key === second).join('+');
  return PAIR_LABELS[pair];
}

export function evenBuild(budget: number): Attributes {
  const share = Math.min(PROGRESSION_CONFIG.attrMax, Math.floor(budget / ATTR_KEYS.length));
  const extra = budget - share * ATTR_KEYS.length;
  return Object.fromEntries(
    ATTR_KEYS.map((key, i) => [key, Math.min(PROGRESSION_CONFIG.attrMax, share + (i < extra ? 1 : 0))]),
  ) as Attributes;
}

/** Editable copy of a profile. Career data (points, record, unlocks) stays out of reach of the editor. */
export class Draft {
  readonly profile: Profile;
  private readonly original: string;

  constructor(
    source: Profile,
    readonly isNew: boolean,
  ) {
    this.profile = structuredClone(source);
    this.original = this.fingerprint();
  }

  private fingerprint(): string {
    const { name, nickname, appearance, uniform, attrs, perks } = this.profile;
    return JSON.stringify([name, nickname, appearance, uniform, attrs, perks]);
  }

  get dirty(): boolean {
    return this.isNew || this.fingerprint() !== this.original;
  }

  get budget(): number {
    return budgetFor(this.profile);
  }

  get remaining(): number {
    return validateBuild(this.profile.attrs, this.budget).remaining;
  }

  get finalAttrs(): Attributes {
    return applySpecies(this.profile.attrs, this.profile.appearance.headId);
  }

  adjust(key: AttrKey, delta: number): boolean {
    const next = adjustAttr(this.profile.attrs, key, delta, this.budget);
    if (!next) return false;
    this.profile.attrs = next;
    return true;
  }

  resetToEven(): void {
    this.profile.attrs = evenBuild(this.budget);
  }

  /** Returns false if the perk is locked or the selection is full. */
  togglePerk(id: PerkId): boolean {
    const { perks } = this.profile;
    const next = perks.includes(id) ? perks.filter((perk) => perk !== id) : [...perks, id];
    if (!validatePerks(this.profile, next).ok) return false;
    this.profile.perks = next;
    return true;
  }

  setSpecies(headId: HeadId): boolean {
    if (!availableHeads(this.profile).includes(headId)) return false;
    this.profile.appearance.headId = headId;
    return true;
  }

  errors(): string[] {
    const { profile } = this;
    const errors: string[] = [];
    if (!profile.name.trim()) errors.push('YOUR BIRD NEEDS A NAME.');
    if (!availableHeads(profile).includes(profile.appearance.headId as HeadId)) errors.push('THAT SPECIES IS STILL LOCKED.');
    const build = validateBuild(profile.attrs, this.budget);
    if (build.remaining < 0) errors.push(`${-build.remaining} POINTS OVER BUDGET. TRIM THE BIRD.`);
    else if (!build.ok) errors.push('A RATING IS OUT OF RANGE.');
    if (!validatePerks(profile, profile.perks).ok) errors.push('CHECK YOUR PRIVILEGES. TWO AT MOST, NONE LOCKED.');
    return errors;
  }

  /** The edited fields on top of the newest career data. */
  mergeInto(current: Profile): Profile {
    const { name, nickname, appearance, uniform, attrs, perks } = structuredClone(this.profile);
    return { ...current, name, nickname, appearance, uniform, attrs, perks };
  }
}

export interface WingmanChoice {
  teamId: string;
  athleteId: string;
  human: boolean;
}

const WINGMEN_KEY = 'careerWingmen';

/** The last wingman lives in the free-form settings because the profile schema has no field for it. */
export function lastWingman(save: SaveFile, profileId: string): WingmanChoice | null {
  const all = save.settings.extra[WINGMEN_KEY] as Record<string, Partial<WingmanChoice>> | undefined;
  const entry = all && typeof all === 'object' ? all[profileId] : undefined;
  if (!entry || typeof entry.teamId !== 'string' || typeof entry.athleteId !== 'string') return null;
  if (!getTeam(entry.teamId)?.roster.some((athlete) => athlete.id === entry.athleteId)) return null;
  return { teamId: entry.teamId, athleteId: entry.athleteId, human: entry.human === true };
}

export function rememberWingman(save: SaveFile, profileId: string, choice: WingmanChoice): SaveFile {
  const all = (save.settings.extra[WINGMEN_KEY] as Record<string, WingmanChoice> | undefined) ?? {};
  const extra = { ...save.settings.extra, [WINGMEN_KEY]: { ...all, [profileId]: choice } };
  return { ...save, settings: { ...save.settings, extra } };
}

/** Teams that the bird can join for a game against the opponent. */
export function joinableTeams(profile: Profile, opponentId: string): Team[] {
  return availableTeams(profile).filter((team) => team.id !== opponentId);
}

export function defaultWingman(save: SaveFile, profile: Profile, opponentId: string): WingmanChoice {
  const last = lastWingman(save, profile.id);
  const teams = joinableTeams(profile, opponentId);
  if (last && teams.some((team) => team.id === last.teamId)) return last;
  return { teamId: teams[0].id, athleteId: bestPair(teams[0])[0].id, human: false };
}

/** The colors that the bird wears in menus: its own, or the ones of its last team. */
export function menuUniform(save: SaveFile, profile: Profile): Uniform {
  if (profile.uniform !== 'team') return profile.uniform;
  const team = getTeam(lastWingman(save, profile.id)?.teamId ?? '') ?? LEAGUE[0];
  return team.uniform;
}

/** Picks home or alternate colors for each side so that the primaries stay apart. */
export function resolveClash(profile: Profile, side: Team, opponent: Team): { side: boolean; opponent: boolean } {
  const sideColors = (alt: boolean) =>
    (profile.uniform !== 'team' ? profile.uniform : alt ? side.altUniform : side.uniform).primary;
  const oppColors = (alt: boolean) => (alt ? opponent.altUniform : opponent.uniform).primary;
  const options = [
    { side: false, opponent: false },
    { side: false, opponent: true },
    { side: true, opponent: false },
    { side: true, opponent: true },
  ].map((option) => ({ option, distance: colorDistance(sideColors(option.side), oppColors(option.opponent)) }));
  const good = options.find((entry) => entry.distance >= CAREER_CONFIG.minColorDistance);
  return (good ?? options.reduce((a, b) => (b.distance > a.distance ? b : a))).option;
}

/** Progress for the countable unlock hints, or null for one-game feats and single opponents. */
export function unlockProgress(profile: Profile, unlock: Unlock): { have: number; need: number } | null {
  const { wins, losses } = profile.record;
  const rules: [RegExp, number][] = [
    [/^Win (\d+) career games? in a row$/, profile.streaks.best],
    [/^Win (\d+) career games?$/, wins],
    [/^Play (\d+) career games?$/, wins + losses],
    [/^Lose (\d+) career games?$/, losses],
    [/^Defeat (\d+) teams$/, teamsDefeated(profile)],
    [/^Defeat all (\d+) league teams$/, LEAGUE.filter((team) => team.id in profile.defeated).length],
    [/^Score (\d+) career points$/, profile.totals.points],
  ];
  for (const [pattern, value] of rules) {
    const match = pattern.exec(unlock.hint);
    if (match) return { have: Math.min(value, Number(match[1])), need: Number(match[1]) };
  }
  return null;
}

export function winsUntilPoints(profile: Profile): { left: number; perWins: number; points: number } {
  const { perWins, points } = PROGRESSION_CONFIG.pointAwards[profile.ruleset];
  return { left: Math.max(1, perWins - profile.winsTowardPoints), perWins, points };
}

export function newProfileName(save: SaveFile): string {
  const used = new Set(save.profiles.map((profile) => profile.name));
  return CAREER_CONFIG.starterNames.find((name) => !used.has(name)) ?? PROFILE_CONFIG.defaultName;
}

/** Bonus teams stay hidden until The Geese lose. */
export function isTeamRevealed(profile: Profile, team: Team): boolean {
  return team.kind !== 'secret' || isLeagueChampion(profile);
}

export function finalAttrs(profile: Profile): Attributes {
  return toAthleteDef(profile).attrs;
}

export function profileById(save: SaveFile, id: string): Profile | undefined {
  return save.profiles.find((profile) => profile.id === id);
}

export const BOSS_ID = BOSS_TEAM.id;
