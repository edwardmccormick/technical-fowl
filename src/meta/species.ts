import { ATTR_KEYS, type AthleteDef, type AthleteTrait, type Attributes, type HeadId } from '../shared/types';

export interface AiStyle {
  /** -1 never passes, 0 is neutral, 1 always looks for the pass. */
  passBias?: number;
  /** 0..1: how often the bird goes for shoves and steals. */
  aggression?: number;
  /** 0..1: how often the bird takes the shot alone. */
  heroBall?: number;
}

export interface SpeciesInfo {
  label: string;
  blurb: string;
  specialty: string;
  /** Added to the base ratings. Base species sum to 0; secret species can sum higher. */
  mods: Partial<Attributes>;
  aiStyle?: AiStyle;
  traits?: AthleteTrait[];
}

export const SPECIES: Record<HeadId, SpeciesInfo> = {
  mallard: {
    label: 'Mallard',
    specialty: 'Balanced all-rounder',
    blurb: 'Good at everything. Smug about it.',
    mods: {},
  },
  goose: {
    label: 'Canada Goose',
    specialty: 'Aggression, steals, criminal behavior',
    blurb: 'The goose is loose, and there are witnesses.',
    mods: { stealing: 1, power: 1, shooting: -1, blocking: -1 },
    aiStyle: { aggression: 1 },
  },
  ostrich: {
    label: 'Ostrich',
    specialty: 'Speed, absolutely zero hangtime',
    blurb: 'First down the court. Last off the ground.',
    mods: { speed: 2, dunking: -2 },
  },
  flamingo: {
    label: 'Flamingo',
    specialty: 'Three-point shooting, questionable durability',
    blurb: 'Shoots on one leg. Falls on both.',
    mods: { shooting: 2, weight: -1, power: -1 },
    aiStyle: { aggression: 0.1 },
  },
  penguin: {
    label: 'Penguin',
    specialty: 'Defense, inexplicably good handles',
    blurb: 'No knees. No turnovers. No explanation.',
    mods: { blocking: 1, stealing: 1, height: -1, speed: -1 },
    aiStyle: { passBias: 0.3 },
  },
  pelican: {
    label: 'Pelican',
    specialty: 'Rebounding',
    blurb: 'If it fits in the pouch, it is a rebound.',
    mods: { height: 1, power: 1, speed: -2 },
  },
  peacock: {
    label: 'Peacock',
    specialty: 'Style points, refuses to pass',
    blurb: 'Has seen the open teammate. Has chosen glory.',
    mods: { dunking: 2, stealing: -1, blocking: -1 },
    aiStyle: { passBias: -1, heroBall: 0.6 },
  },
  emu: {
    label: 'Emu',
    specialty: 'Physicality',
    blurb: 'Undefeated against Australians.',
    mods: { power: 1, weight: 1, shooting: -1, stealing: -1 },
    aiStyle: { aggression: 0.8 },
  },
  eagle: {
    label: 'Bald Eagle',
    specialty: 'Hero ball',
    blurb: 'Down two, triple-teamed, already shooting.',
    mods: { shooting: 1, dunking: 1, stealing: -2 },
    aiStyle: { passBias: -0.6, heroBall: 1 },
  },
  owl: {
    label: 'Owl',
    specialty: 'Reads every play',
    blurb: 'Watches the whole court without turning around.',
    mods: { blocking: 1, shooting: 1, speed: -1, power: -1 },
    aiStyle: { passBias: 0.4, aggression: 0.2 },
  },
  rooster: {
    label: 'Rooster',
    specialty: 'Small bird, large opinions',
    blurb: 'Starts talking at dawn. Never stops.',
    mods: { speed: 1, power: 1, height: -2 },
    aiStyle: { aggression: 0.8, heroBall: 0.4 },
  },
  toucan: {
    label: 'Toucan',
    specialty: 'Long reach, soft touch',
    blurb: 'Half bill, half jump shot.',
    mods: { shooting: 1, stealing: 1, weight: -1, blocking: -1 },
    aiStyle: { passBias: 0.2 },
  },
  puffin: {
    label: 'Puffin',
    specialty: 'Quick hands, great teammate',
    blurb: 'Everybody likes the puffin. Check your pockets.',
    mods: { speed: 1, stealing: 1, height: -1, power: -1 },
    aiStyle: { passBias: 0.6, aggression: 0.3 },
  },
  pigeon: {
    label: 'Pigeon',
    specialty: 'Street ball, fueled by bread',
    blurb: 'Learned the game under a bridge.',
    mods: { speed: 1, weight: 1, height: -1, shooting: -1 },
    aiStyle: { aggression: 0.5 },
  },
  swan: {
    label: 'Swan',
    specialty: 'Graceful until provoked',
    blurb: 'Beautiful form. Terrible temper.',
    mods: { height: 1, dunking: 1, speed: -1, stealing: -1 },
    aiStyle: { aggression: 0.6 },
  },
  crow: {
    label: 'Crow',
    specialty: 'Theft, grudges',
    blurb: 'Remembers your face and your crossover.',
    mods: { stealing: 2, weight: -1, dunking: -1 },
    aiStyle: { passBias: 0.2, aggression: 0.7 },
  },
  kiwi: {
    label: 'Kiwi',
    specialty: 'Unlockable nightmare with a 99 vertical',
    blurb: 'Cannot fly. Has not been told.',
    mods: { dunking: 3, blocking: 2, height: -3 },
    aiStyle: { aggression: 0.6, heroBall: 0.6 },
  },
  dodo: {
    label: 'Dodo',
    specialty: 'Size, no sense of danger',
    blurb: 'Back from extinction for one more run.',
    mods: { weight: 2, power: 2, speed: -1, stealing: -1 },
    aiStyle: { passBias: -0.2 },
  },
  turkey: {
    label: 'Turkey',
    specialty: 'Stuffing people',
    blurb: 'Plays every November game like the last one.',
    mods: { weight: 2, power: 1, dunking: 1, speed: -2 },
    aiStyle: { aggression: 0.6 },
  },
  vulture: {
    label: 'Vulture',
    specialty: 'Putbacks and loose balls',
    blurb: 'Your miss is a free meal.',
    mods: { height: 2, stealing: 1, shooting: -1 },
    aiStyle: { aggression: 0.4 },
  },
  chick: {
    label: 'Chick',
    specialty: 'Tiny, fast, impossible to be mad at',
    blurb: 'Hatched on Tuesday. Starting on Friday.',
    mods: { speed: 3, stealing: 2, height: -2, weight: -2 },
    aiStyle: { passBias: 0.5 },
  },
  rubberduck: {
    label: 'Rubber Duck',
    specialty: 'Bounces back',
    blurb: 'Squeaks on contact. Feels nothing.',
    mods: { shooting: 2, speed: 1, blocking: 1, weight: -2 },
    aiStyle: { passBias: 0.3, aggression: 0 },
  },
  phoenix: {
    label: 'Phoenix',
    specialty: 'Permanently close to ON FRYER',
    blurb: 'Burned out twice. Came back both times.',
    mods: { shooting: 2, dunking: 2, weight: -1 },
    aiStyle: { heroBall: 0.7 },
  },
  robobird: {
    label: 'Robobird',
    specialty: 'Calculated jumpers',
    blurb: 'Charging on a power line near you.',
    mods: { shooting: 2, blocking: 2, dunking: -1 },
    aiStyle: { passBias: 0.2, aggression: 0.2 },
  },
  shoebill: {
    label: 'Shoebill',
    specialty: 'Blocks shots by staring',
    blurb: 'Has not blinked since the tip.',
    mods: { height: 2, blocking: 2, speed: -1 },
    aiStyle: { aggression: 0.5 },
  },
  cassowary: {
    label: 'Cassowary',
    specialty: 'Legally a weapon',
    blurb: 'The referee has asked for more distance.',
    mods: { power: 2, speed: 1, dunking: 1, shooting: -1 },
    aiStyle: { aggression: 1 },
  },
  hummingbird: {
    label: 'Hummingbird',
    specialty: 'Top speed at all times',
    blurb: 'Runs on sugar and poor decisions.',
    mods: { speed: 3, stealing: 2, weight: -2, power: -1 },
    aiStyle: { passBias: 0.6 },
  },
  pirateparrot: {
    label: 'Pirate Parrot',
    specialty: 'Plunder',
    blurb: 'Repeats your play call, then steals it.',
    mods: { stealing: 3, shooting: 1, height: -1 },
    aiStyle: { aggression: 0.8 },
  },
  kingduck: {
    label: 'King Duck',
    specialty: 'Rules the paint',
    blurb: 'Every shot is a royal decree.',
    mods: { height: 1, power: 1, shooting: 1, dunking: 2 },
    aiStyle: { passBias: -0.4, heroBall: 0.8 },
  },
  bonebird: {
    label: 'Bonebird',
    specialty: 'Nothing to grab, nothing to lose',
    blurb: 'All wingspan. Only wingspan.',
    mods: { stealing: 2, blocking: 2, speed: 1, weight: -3 },
    aiStyle: { aggression: 0.5 },
  },
  dinobird: {
    label: 'Dinobird',
    specialty: 'Original dunk ancestor',
    blurb: 'Sixty-six million years of trash talk.',
    mods: { power: 2, dunking: 2, height: 1, shooting: -2 },
    aiStyle: { aggression: 0.9 },
  },
  decoy: {
    label: 'Decoy',
    specialty: 'Standing in the lane',
    blurb: 'Solid oak. Excellent positioning.',
    mods: { blocking: 3, weight: 2, speed: -2 },
    aiStyle: { passBias: 0.5, aggression: 0 },
  },
  man: {
    label: 'MAN',
    specialty: 'THREES, PASSING, REBOUNDING',
    blurb: 'The only human in the league. Nobody knows how he got in.',
    mods: { shooting: 3, height: 2, power: 2, speed: -1, dunking: -3 },
    aiStyle: { passBias: 0.6, aggression: 0.3 },
    traits: ['surePass'],
  },
};

const RATING_MIN = 0;
const RATING_MAX = 10;

function speciesOf(headId: string): SpeciesInfo {
  return Object.hasOwn(SPECIES, headId) ? SPECIES[headId as HeadId] : SPECIES.mallard;
}

/** Adds the species modifiers to a base allocation and clamps each rating. */
export function applySpecies(attrs: Attributes, headId: string): Attributes {
  const { mods } = speciesOf(headId);
  return Object.fromEntries(
    ATTR_KEYS.map((key) => [
      key,
      Math.min(RATING_MAX, Math.max(RATING_MIN, attrs[key] + (mods[key] ?? 0))),
    ]),
  ) as Attributes;
}

/** The traits field for an athlete of this species, or an empty object if the species has none. */
export function speciesTraits(headId: string): Pick<AthleteDef, 'traits'> {
  const { traits } = speciesOf(headId);
  return traits ? { traits: [...traits] } : {};
}

export const NEUTRAL_AI_STYLE: Readonly<Required<AiStyle>> = {
  passBias: 0,
  aggression: 0.4,
  heroBall: 0,
};

/** The full style of the athlete's species, with neutral values for the fields it leaves out. */
export function athleteAiStyle(athlete: Pick<AthleteDef, 'appearance'>): Required<AiStyle> {
  return { ...NEUTRAL_AI_STYLE, ...speciesOf(athlete.appearance.headId).aiStyle };
}
