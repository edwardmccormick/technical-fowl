import { emptyBoxLine, type BoxLine } from '../sim/types';
import {
  ATTR_KEYS,
  DEFAULT_RULES,
  type Appearance,
  type AthleteDef,
  type Attributes,
  type ControlSource,
  type Difficulty,
  type HeadId,
  type PerkId,
  type Rules,
  type TeamSetup,
  type Uniform,
} from '../shared/types';
import { getAthlete, getTeam, type Team } from './league';
import {
  MAX_EARNED_POINTS,
  PROGRESSION_CONFIG,
  UNLOCKS,
  availableHeads,
  budgetFor,
  checkUnlocks,
  validateBuild,
  validatePerks,
  type Ruleset,
} from './progression';
import { applySpecies, speciesTraits } from './species';

export const SCHEMA_VERSION = 2;

export const PROFILE_CONFIG = {
  nameMax: 8,
  nicknameMax: 12,
  defaultName: 'DUCKY',
  defaultHeadId: 'mallard' as HeadId,
  defaultUniform: { primary: '#5b2a9d', secondary: '#ffc629', trim: '#ffc629' } as Uniform,
  plumages: 6,
  maxJerseyNumber: 99,
  storageKey: 'technicalfowl.save',
};

export interface WinLoss {
  wins: number;
  losses: number;
}

export interface DefeatedEntry {
  /** ISO date string of the first win. */
  date: string;
  teamScore: number;
  oppScore: number;
}

export interface Profile {
  schemaVersion: number;
  id: string;
  /** ISO date string. */
  createdAt: string;
  name: string;
  nickname: string;
  appearance: Appearance;
  /** 'team' wears the colors of the team that the player joins. */
  uniform: Uniform | 'team';
  /** Base allocation from the point budget, without the species modifiers. */
  attrs: Attributes;
  perks: PerkId[];
  ruleset: Ruleset;
  earnedPoints: number;
  /** Career wins since the last point award. */
  winsTowardPoints: number;
  record: WinLoss;
  streaks: { current: number; best: number };
  totals: BoxLine;
  exhibition: WinLoss & { totals: BoxLine };
  opponents: Record<string, WinLoss>;
  teammates: Record<string, WinLoss>;
  defeated: Record<string, DefeatedEntry>;
  unlocks: string[];
}

export interface Settings {
  difficulty: Difficulty;
  rules: Rules;
  /** Volumes from 0 to 1. */
  audio: { master: number; music: number; sfx: number };
  /** Free-form values that other modules own, such as control bindings. */
  extra: Record<string, unknown>;
}

export interface SaveFile {
  schemaVersion: number;
  profiles: Profile[];
  lastProfileId: string | null;
  settings: Settings;
}

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const asObject = (value: unknown): Json => (isObject(value) ? value : {});

function asCount(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : fallback;
}

function oneOf<T extends string>(value: unknown, options: readonly T[], fallback: T): T {
  return options.includes(value as T) ? (value as T) : fallback;
}

export function checksum(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function cleanText(raw: unknown, max: number): string {
  return String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9 ]/g, '')
    .trimStart()
    .slice(0, max)
    .trimEnd();
}

export function sanitizeName(raw: unknown): string {
  return cleanText(raw, PROFILE_CONFIG.nameMax) || PROFILE_CONFIG.defaultName;
}

export function sanitizeNickname(raw: unknown): string {
  return cleanText(raw, PROFILE_CONFIG.nicknameMax);
}

function defaultAttrs(): Attributes {
  const even = PROGRESSION_CONFIG.startPoints / ATTR_KEYS.length;
  return Object.fromEntries(ATTR_KEYS.map((key) => [key, even])) as Attributes;
}

/** `now` is an ISO date string. */
export function createProfile(name: string, now: string): Profile {
  const cleanName = sanitizeName(name);
  return {
    schemaVersion: SCHEMA_VERSION,
    id: `p-${checksum(`${cleanName}|${now}`)}`,
    createdAt: now,
    name: cleanName,
    nickname: '',
    appearance: { headId: PROFILE_CONFIG.defaultHeadId, skinTone: 2, jerseyNumber: 0 },
    uniform: { ...PROFILE_CONFIG.defaultUniform },
    attrs: defaultAttrs(),
    perks: [],
    ruleset: 'arcade',
    earnedPoints: 0,
    winsTowardPoints: 0,
    record: { wins: 0, losses: 0 },
    streaks: { current: 0, best: 0 },
    totals: emptyBoxLine(),
    exhibition: { wins: 0, losses: 0, totals: emptyBoxLine() },
    opponents: {},
    teammates: {},
    defeated: {},
    unlocks: [],
  };
}

export function createSaveFile(): SaveFile {
  return {
    schemaVersion: SCHEMA_VERSION,
    profiles: [],
    lastProfileId: null,
    settings: {
      difficulty: 'pro',
      rules: { ...DEFAULT_RULES },
      audio: { master: 1, music: 0.7, sfx: 1 },
      extra: {},
    },
  };
}

/** Adds the profile, or replaces the one with the same id, and selects it. */
export function upsertProfile(save: SaveFile, profile: Profile): SaveFile {
  const exists = save.profiles.some((entry) => entry.id === profile.id);
  const profiles = exists
    ? save.profiles.map((entry) => (entry.id === profile.id ? profile : entry))
    : [...save.profiles, profile];
  return { ...save, profiles, lastProfileId: profile.id };
}

export function removeProfile(save: SaveFile, profileId: string): SaveFile {
  const profiles = save.profiles.filter((entry) => entry.id !== profileId);
  const lastProfileId =
    save.lastProfileId === profileId ? (profiles[0]?.id ?? null) : save.lastProfileId;
  return { ...save, profiles, lastProfileId };
}

export type ProfileAthlete = AthleteDef & { archetype: 'custom' };

/** The match athlete: its ratings are the base allocation plus the species modifiers. */
export function toAthleteDef(profile: Profile): ProfileAthlete {
  const headId = availableHeads(profile).includes(profile.appearance.headId as HeadId)
    ? profile.appearance.headId
    : PROFILE_CONFIG.defaultHeadId;
  return {
    id: profile.id,
    name: profile.name,
    ...(profile.nickname ? { nickname: profile.nickname } : {}),
    attrs: applySpecies(profile.attrs, headId),
    appearance: { ...profile.appearance, headId },
    archetype: 'custom',
    ...speciesTraits(headId),
  };
}

/** Fields the created player in slot 0 with any league athlete as the teammate. */
export function makeProfileTeamSetup(
  profile: Profile,
  team: Team,
  teammateAthleteId: string,
  controls: [ControlSource, ControlSource],
  opts: { alt?: boolean } = {},
): TeamSetup {
  const teammate = getAthlete(teammateAthleteId);
  if (!teammate) throw new Error(`The league has no athlete ${teammateAthleteId}`);
  const teamUniform = opts.alt ? team.altUniform : team.uniform;
  return {
    teamId: team.id,
    name: team.name,
    abbr: team.abbr,
    uniform: profile.uniform === 'team' ? teamUniform : profile.uniform,
    players: [
      { athlete: toAthleteDef(profile), control: controls[0], perks: [...profile.perks] },
      { athlete: teammate, control: controls[1], perks: [] },
    ],
  };
}

type Migration = (raw: Json) => Json;

/** MIGRATIONS[n] converts a version n save to version n + 1. */
export const MIGRATIONS: Record<number, Migration> = {
  1: (raw) => {
    const { volume, ...settings } = asObject(raw.settings);
    const level = typeof volume === 'number' ? volume : 1;
    const profiles = Array.isArray(raw.profiles) ? raw.profiles : [];
    return {
      ...raw,
      schemaVersion: 2,
      settings: { ...settings, audio: { master: level, music: 0.7, sfx: 1 } },
      profiles: profiles.filter(isObject).map((profile) => {
        const { wins, losses, winStreak, ...rest } = profile;
        const won = asCount(wins);
        const streak = asCount(winStreak);
        return {
          ...rest,
          ruleset: 'arcade',
          record: { wins: won, losses: asCount(losses) },
          streaks: { current: streak, best: streak },
          winsTowardPoints: won % PROGRESSION_CONFIG.pointAwards.arcade.perWins,
        };
      }),
    };
  },
};

function readWinLoss(value: unknown): WinLoss {
  const raw = asObject(value);
  return { wins: asCount(raw.wins), losses: asCount(raw.losses) };
}

function readBox(value: unknown): BoxLine {
  const raw = asObject(value);
  const box = emptyBoxLine();
  for (const key of Object.keys(box) as (keyof BoxLine)[]) box[key] = asCount(raw[key]);
  return box;
}

function readRecords<T>(value: unknown, read: (entry: unknown) => T): Record<string, T> {
  return Object.fromEntries(
    Object.entries(asObject(value))
      .filter(([, entry]) => isObject(entry))
      .map(([key, entry]) => [key, read(entry)]),
  );
}

function readUniform(value: unknown): Uniform | 'team' {
  const { primary, secondary, trim } = asObject(value);
  const isColor = (color: unknown): color is string =>
    typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color);
  return isColor(primary) && isColor(secondary) && isColor(trim)
    ? { primary, secondary, trim }
    : 'team';
}

function readProfile(value: unknown): Profile | null {
  if (!isObject(value) || typeof value.id !== 'string' || !value.id) return null;
  const createdAt = typeof value.createdAt === 'string' ? value.createdAt : '';
  const appearance = asObject(value.appearance);
  const attrs = asObject(value.attrs) as Attributes;
  const streaks = asObject(value.streaks);
  const profile: Profile = {
    ...createProfile(sanitizeName(value.name), createdAt),
    id: value.id,
    nickname: sanitizeNickname(value.nickname),
    uniform: readUniform(value.uniform),
    ruleset: oneOf(value.ruleset, ['arcade', 'console'], 'arcade'),
    earnedPoints: Math.min(MAX_EARNED_POINTS, asCount(value.earnedPoints)),
    winsTowardPoints: asCount(value.winsTowardPoints),
    record: readWinLoss(value.record),
    streaks: { current: asCount(streaks.current), best: asCount(streaks.best) },
    totals: readBox(value.totals),
    exhibition: {
      ...readWinLoss(value.exhibition),
      totals: readBox(asObject(value.exhibition).totals),
    },
    opponents: readRecords(value.opponents, readWinLoss),
    teammates: readRecords(value.teammates, readWinLoss),
    defeated: readRecords(value.defeated, (entry) => {
      const raw = asObject(entry);
      return {
        date: typeof raw.date === 'string' ? raw.date : '',
        teamScore: asCount(raw.teamScore),
        oppScore: asCount(raw.oppScore),
      };
    }),
    unlocks: [],
  };
  // Saves from before a roster change can name teams and unlocks that no longer exist.
  for (const teamId of Object.keys(profile.defeated)) {
    if (!getTeam(teamId)) delete profile.defeated[teamId];
  }
  const savedUnlocks = Array.isArray(value.unlocks) ? value.unlocks : [];
  const knownUnlocks = new Set(UNLOCKS.map((entry) => entry.id));
  profile.unlocks = [...new Set(savedUnlocks)].filter((id) => knownUnlocks.has(id));
  profile.unlocks.push(...checkUnlocks(profile));
  profile.appearance = {
    headId: oneOf(appearance.headId, availableHeads(profile), PROFILE_CONFIG.defaultHeadId),
    skinTone: Math.min(PROFILE_CONFIG.plumages - 1, asCount(appearance.skinTone, 2)),
    jerseyNumber: Math.min(PROFILE_CONFIG.maxJerseyNumber, asCount(appearance.jerseyNumber)),
  };
  if (validateBuild(attrs, budgetFor(profile)).ok) {
    profile.attrs = Object.fromEntries(ATTR_KEYS.map((key) => [key, attrs[key]])) as Attributes;
  }
  const perks = Array.isArray(value.perks) ? (value.perks as PerkId[]) : [];
  if (validatePerks(profile, perks).ok) profile.perks = [...perks];
  return profile;
}

function readSettings(value: unknown): Settings {
  const raw = asObject(value);
  const defaults = createSaveFile().settings;
  const rawRules = asObject(raw.rules);
  const rawAudio = asObject(raw.audio);
  const rules = { ...defaults.rules };
  for (const key of Object.keys(rules) as (keyof Rules)[]) {
    const rule = rawRules[key];
    if (typeof rule === 'number' && Number.isFinite(rule) && rule > 0) rules[key] = rule;
  }
  const audio = { ...defaults.audio };
  for (const key of Object.keys(audio) as (keyof Settings['audio'])[]) {
    const level = rawAudio[key];
    if (typeof level === 'number' && Number.isFinite(level)) {
      audio[key] = Math.min(1, Math.max(0, level));
    }
  }
  return {
    difficulty: oneOf(raw.difficulty, ['rookie', 'pro', 'allstar', 'legend'], defaults.difficulty),
    rules,
    audio,
    extra: { ...asObject(raw.extra) },
  };
}

/**
 * Upgrades any known save version and replaces invalid fields with legal values.
 * Throws if the value is not a save or if a newer game version wrote it.
 */
export function migrate(raw: unknown): SaveFile {
  if (!isObject(raw)) throw new Error('The save is not an object');
  let current = raw;
  let version = current.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new Error('The save has no valid schema version');
  }
  if (version > SCHEMA_VERSION) {
    throw new Error(`Save version ${version} is newer than supported version ${SCHEMA_VERSION}`);
  }
  for (; version < SCHEMA_VERSION; version++) current = MIGRATIONS[version](current);

  const profiles = (Array.isArray(current.profiles) ? current.profiles : [])
    .map(readProfile)
    .filter((profile): profile is Profile => profile !== null);
  const lastProfileId = profiles.some((profile) => profile.id === current.lastProfileId)
    ? (current.lastProfileId as string)
    : (profiles[0]?.id ?? null);
  return {
    schemaVersion: SCHEMA_VERSION,
    profiles,
    lastProfileId,
    settings: readSettings(current.settings),
  };
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export class MemoryStore implements KeyValueStore {
  readonly items = new Map<string, string>();

  getItem(key: string): string | null {
    return this.items.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.items.set(key, value);
  }

  removeItem(key: string): void {
    this.items.delete(key);
  }
}

/** localStorage, or a memory store if the browser blocks storage. */
export function defaultStore(): KeyValueStore {
  try {
    return globalThis.localStorage ?? new MemoryStore();
  } catch {
    return new MemoryStore();
  }
}

export type Recovered = 'backup' | 'staging' | 'fresh' | null;

export interface LoadResult {
  save: SaveFile;
  /** Source of the save if the primary copy was unusable. Null for a normal load or a first run. */
  recovered: Recovered;
}

export type SaveResult = { ok: true } | { ok: false; error: string };

export interface SaveStorage {
  load(): LoadResult;
  save(data: SaveFile): SaveResult;
}

function seal(payload: string): string {
  return JSON.stringify({ checksum: checksum(payload), payload });
}

/** Returns the sealed JSON value, or undefined if the blob is damaged. */
function unseal(blob: string | null): unknown {
  if (blob === null) return undefined;
  try {
    const { checksum: expected, payload } = asObject(JSON.parse(blob));
    if (typeof payload !== 'string' || checksum(payload) !== expected) return undefined;
    return JSON.parse(payload);
  } catch {
    return undefined;
  }
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function createSaveStorage(
  store: KeyValueStore,
  key: string = PROFILE_CONFIG.storageKey,
): SaveStorage {
  const stagingKey = `${key}.staging`;
  const backupKey = `${key}.backup`;

  const read = (itemKey: string): string | null => {
    try {
      return store.getItem(itemKey);
    } catch {
      return null;
    }
  };

  const decode = (blob: string | null): SaveFile | null => {
    try {
      return migrate(unseal(blob));
    } catch {
      return null;
    }
  };

  const writeVerified = (itemKey: string, blob: string): void => {
    store.setItem(itemKey, blob);
    if (store.getItem(itemKey) !== blob) throw new Error(`Storage did not keep ${itemKey}`);
  };

  const dropStaging = (): void => {
    try {
      store.removeItem(stagingKey);
    } catch {
      // A leftover staging copy is harmless: load() reads it last.
    }
  };

  return {
    load() {
      const blobs = [read(key), read(backupKey), read(stagingKey)];
      const sources: Recovered[] = [null, 'backup', 'staging'];
      for (const [i, blob] of blobs.entries()) {
        const save = decode(blob);
        if (save) return { save, recovered: sources[i] };
      }
      const firstRun = blobs.every((blob) => blob === null);
      return { save: createSaveFile(), recovered: firstRun ? null : 'fresh' };
    },

    save(data) {
      const previous = read(key);
      const previousVersion = asObject(unseal(previous)).schemaVersion;
      if (typeof previousVersion === 'number' && previousVersion > SCHEMA_VERSION) {
        return { ok: false, error: 'A newer version of the game wrote the existing save' };
      }
      try {
        const blob = seal(JSON.stringify(data));
        writeVerified(stagingKey, blob);
        // A damaged primary must not replace a good backup.
        if (previous !== null && decode(previous)) writeVerified(backupKey, previous);
        writeVerified(key, blob);
        dropStaging();
        return { ok: true };
      } catch (error) {
        // If the primary is unusable, the staging copy can be the only good one.
        if (decode(read(key))) dropStaging();
        return { ok: false, error: errorText(error) };
      }
    },
  };
}

const EXPORT_FORMAT = 'technicalfowl-bird';

export function exportProfile(profile: Profile): string {
  const payload = JSON.stringify(profile);
  return JSON.stringify({
    format: EXPORT_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    checksum: checksum(payload),
    payload,
  });
}

export type ImportResult = { ok: true; profile: Profile } | { ok: false; error: string };

export function importProfile(json: string): ImportResult {
  try {
    const file = asObject(JSON.parse(json));
    if (file.format !== EXPORT_FORMAT) return { ok: false, error: 'This is not a Technical Fowl bird' };
    const profile = unseal(json);
    if (profile === undefined) return { ok: false, error: 'The bird data is damaged' };
    const save = migrate({ schemaVersion: file.schemaVersion, profiles: [profile] });
    return save.profiles[0]
      ? { ok: true, profile: save.profiles[0] }
      : { ok: false, error: 'The bird data is incomplete' };
  } catch (error) {
    return { ok: false, error: errorText(error) };
  }
}
