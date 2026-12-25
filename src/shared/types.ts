// Shared data contracts. Every module imports these; change them only through the integrator.

export const ATTR_KEYS = [
  'height',
  'weight',
  'speed',
  'power',
  'shooting',
  'dunking',
  'stealing',
  'blocking',
] as const;
export type AttrKey = (typeof ATTR_KEYS)[number];
/** Each rating is an integer 0..10. */
export type Attributes = Record<AttrKey, number>;

export type Archetype =
  | 'playmaker'
  | 'sharpshooter'
  | 'dunker'
  | 'defender'
  | 'bruiser'
  | 'rimProtector'
  | 'wing'
  | 'custom';

export interface Appearance {
  /** Key into the head catalog (src/gfx/sprites). Unknown ids fall back to a default head. */
  headId: string;
  /** Index 0..5 into the skin palette. Mascot heads may ignore it. */
  skinTone: number;
  jerseyNumber: number;
}

export const HUMAN_HEAD_IDS = [
  'fade', 'buzz', 'afro', 'locs', 'mohawk', 'bald', 'flattop', 'cornrows',
  'ponytail', 'curly', 'headband', 'goggles', 'beard', 'mullet', 'bun', 'topknot',
] as const;
export const SECRET_HEAD_IDS = [
  'king', 'robot', 'alien', 'pumpkin', 'shark', 'luchador', 'skull', 'astronaut',
  'hotdog', 'eyeball', 'wizard', 'dino', 'cat', 'yeti', 'tv', 'statue',
] as const;
export type HeadId = (typeof HUMAN_HEAD_IDS)[number] | (typeof SECRET_HEAD_IDS)[number];

export const LOGO_ICONS = [
  'crown', 'flame', 'bolt', 'comet', 'wave', 'peak', 'gear', 'skull', 'rocket', 'anchor',
  'cactus', 'wolf', 'hawk', 'viper', 'bear', 'shark', 'bee', 'robot', 'ghost', 'sun',
  'moon', 'star', 'tornado', 'hammer', 'dragon', 'dice', 'axe', 'tree', 'yeti', 'gator',
  'ram', 'owl', 'kraken', 'pepper',
] as const;
export type LogoIcon = (typeof LOGO_ICONS)[number];

export interface LogoSpec {
  shape: 'shield' | 'circle' | 'diamond' | 'star' | 'hex' | 'banner';
  icon: LogoIcon;
}

export const ARENA_IDS = ['royal', 'rooftop', 'lunar', 'volcano'] as const;
export type ArenaId = (typeof ARENA_IDS)[number];

export interface Uniform {
  /** CSS hex colors, e.g. "#d8232a". */
  primary: string;
  secondary: string;
  trim: string;
}

export interface AthleteDef {
  id: string;
  /** Display name, at most 12 characters, upper case. */
  name: string;
  nickname?: string;
  attrs: Attributes;
  appearance: Appearance;
  archetype: Archetype;
}

export type PerkId =
  | 'hideIndicator'
  | 'hideTurbo'
  | 'bigHead'
  | 'bigTeammateHead'
  | 'superRebounder'
  | 'hideAttributes'
  | 'smartTeammate';

export type Difficulty = 'rookie' | 'pro' | 'allstar' | 'legend';

export type ControlSource = { kind: 'human'; pad: number } | { kind: 'cpu' };

export interface PlayerSlot {
  athlete: AthleteDef;
  control: ControlSource;
  perks: PerkId[];
}

export interface TeamSetup {
  teamId: string;
  name: string;
  abbr: string;
  uniform: Uniform;
  players: [PlayerSlot, PlayerSlot];
}

export interface Rules {
  periods: number;
  /** Game-clock seconds per period. */
  periodSeconds: number;
  overtimeSeconds: number;
  /** Game-clock seconds that pass per real second. Arcade default is above 1. */
  clockRate: number;
  shotClockSeconds: number;
}

export interface Modifiers {
  bigHeads?: boolean;
  tinyPlayers?: boolean;
  moonGravity?: boolean;
  unlimitedTurbo?: boolean;
  alwaysOnFire?: boolean;
}

export interface MatchSetup {
  teams: [TeamSetup, TeamSetup];
  rules: Rules;
  seed: number;
  difficulty: Difficulty;
  arenaId: string;
  modifiers: Modifiers;
}

export const DEFAULT_RULES: Rules = {
  periods: 4,
  periodSeconds: 180,
  overtimeSeconds: 60,
  clockRate: 1.5,
  shotClockSeconds: 24,
};

/** One controller's state for one simulation tick. Buttons are held states; the sim derives edges. */
export interface PadInput {
  /** Stick, each axis in [-1, 1]. +mx is screen right (court +x). +my is toward the camera (court +y). */
  mx: number;
  my: number;
  turbo: boolean;
  shoot: boolean;
  pass: boolean;
}

export const NEUTRAL_PAD: Readonly<PadInput> = Object.freeze({
  mx: 0,
  my: 0,
  turbo: false,
  shoot: false,
  pass: false,
});
