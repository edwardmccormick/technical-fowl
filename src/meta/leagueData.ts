import type { Appearance, Archetype, ArenaId, LogoSpec } from '../shared/types';

export type TeamTier = 1 | 2 | 3 | 4 | 5;

/**
 * [name, nickname, archetype, ratings, headId, skinTone, jerseyNumber].
 * Ratings follow the ATTR_KEYS order: height weight speed power shooting dunking stealing blocking.
 */
export type AthleteRow = [string, string, Archetype, string, Appearance['headId'], number, number];

export interface TeamRow {
  id: string;
  city: string;
  name: string;
  abbr: string;
  tier: TeamTier;
  /** Primary, secondary, trim. */
  colors: [string, string, string];
  logo: LogoSpec;
  arenaId: ArenaId;
  blurb: string;
  roster: AthleteRow[];
}

export const TEAM_ROWS: TeamRow[] = [
  {
    id: 'soggyhollow', city: 'Soggy Hollow', name: 'Chompers', abbr: 'SOG', tier: 1,
    colors: ['#1f7a33', '#ffd43b', '#14361c'], logo: { shape: 'shield', icon: 'gator' }, arenaId: 'royal',
    blurb: 'They practice in a swamp. It shows.',
    roster: [
      ['MUDGE', 'Swampfoot', 'bruiser', '8 8 3 9 2 5 3 6', 'fade', 1, 28],
      ['TADWELL', '', 'playmaker', '4 7 7 3 7 5 7 3', 'locs', 0, 79],
      ['CROAKER', 'Long Tongue', 'sharpshooter', '7 5 7 3 7 4 7 3', 'flattop', 4, 23],
      ['PONDLY', '', 'defender', '7 5 7 6 2 3 7 7', 'curly', 4, 69],
      ['BOGSWORTH', '', 'rimProtector', '7 7 5 7 2 4 3 7', 'beard', 3, 52],
    ],
  },
  {
    id: 'dustfall', city: 'Dustfall', name: 'Prickles', abbr: 'DUS', tier: 1,
    colors: ['#d9a441', '#1f5c3a', '#fff3d0'], logo: { shape: 'diamond', icon: 'cactus' }, arenaId: 'rooftop',
    blurb: 'Hard to hug and easy to outscore.',
    roster: [
      ['SPINDLE', 'Needles', 'sharpshooter', '5 5 6 3 9 4 7 3', 'bald', 1, 6],
      ['ARIDSON', '', 'wing', '6 5 7 6 6 6 3 2', 'ponytail', 0, 77],
      ['TUMBLE', 'Dry Roller', 'playmaker', '2 6 7 7 7 6 7 2', 'goggles', 0, 99],
      ['SAGEBY', '', 'defender', '6 2 6 5 3 3 7 7', 'bun', 4, 15],
      ['CACTON', '', 'bruiser', '7 7 2 7 4 7 1 5', 'buzz', 3, 64],
    ],
  },
  {
    id: 'lowertibble', city: 'Lower Tibble', name: 'Bumblers', abbr: 'TIB', tier: 1,
    colors: ['#ffd000', '#1a1a1a', '#ffffff'], logo: { shape: 'hex', icon: 'bee' }, arenaId: 'royal',
    blurb: 'All buzz, some sting.',
    roster: [
      ['BUZZBY', 'Bizzy', 'playmaker', '2 6 9 2 8 5 7 3', 'headband', 3, 95],
      ['HUMBLETON', '', 'dunker', '5 6 7 6 3 7 1 4', 'mullet', 1, 5],
      ['DRONEY', '', 'rimProtector', '7 7 2 6 4 6 2 7', 'fade', 1, 27],
      ['NECTARO', 'Sweet Drip', 'sharpshooter', '6 4 6 3 7 6 5 4', 'locs', 0, 84],
      ['WAXLEY', '', 'wing', '4 3 7 6 6 6 4 4', 'flattop', 4, 49],
    ],
  },
  {
    id: 'fernwick', city: 'Fernwick', name: 'Saplings', abbr: 'FER', tier: 1,
    colors: ['#1b5e3a', '#b8f08a', '#6b3f1d'], logo: { shape: 'banner', icon: 'tree' }, arenaId: 'royal',
    blurb: 'Rooted to the floor, in every sense.',
    roster: [
      ['SAPWOOD', 'The Trunk', 'rimProtector', '8 6 2 6 2 6 3 9', 'topknot', 4, 63],
      ['TWIGGLE', '', 'playmaker', '5 4 7 3 6 7 7 2', 'afro', 3, 58],
      ['BIRCHEM', '', 'sharpshooter', '6 4 7 4 7 1 6 4', 'bald', 1, 1],
      ['LOGMORE', '', 'bruiser', '7 7 2 7 4 7 3 7', 'ponytail', 0, 31],
      ['MOSSBURY', '', 'wing', '5 5 7 5 7 7 5 3', 'goggles', 5, 96],
    ],
  },
  {
    id: 'pepperflats', city: 'Pepper Flats', name: 'Scorchers', abbr: 'PEP', tier: 1,
    colors: ['#d62828', '#80ed62', '#fff1c1'], logo: { shape: 'circle', icon: 'pepper' }, arenaId: 'volcano',
    blurb: 'Mild on the road, extra hot at home.',
    roster: [
      ['JALOPO', 'Extra Hot', 'dunker', '6 4 8 6 3 9 3 5', 'mohawk', 5, 96],
      ['CAYENNO', '', 'playmaker', '4 5 7 2 7 4 7 2', 'cornrows', 4, 3],
      ['SCOVILLO', 'Off The Scale', 'sharpshooter', '4 4 6 5 7 5 4 5', 'headband', 3, 67],
      ['PIQUANT', '', 'defender', '7 4 4 6 3 4 7 6', 'mullet', 1, 94],
      ['RELLENOR', '', 'bruiser', '7 7 3 7 3 6 4 5', 'fade', 1, 98],
    ],
  },
  {
    id: 'gullmouth', city: 'Gullmouth', name: 'Drifters', abbr: 'GUL', tier: 1,
    colors: ['#1d3557', '#f1faee', '#e63946'], logo: { shape: 'shield', icon: 'anchor' }, arenaId: 'royal',
    blurb: 'No map, no plan, no fear.',
    roster: [
      ['BILGEWATER', 'Low Tide', 'bruiser', '6 8 3 9 2 6 2 6', 'curly', 5, 43],
      ['SEXTANT', '', 'sharpshooter', '6 4 7 3 7 3 7 4', 'beard', 5, 84],
      ['DRIFTON', '', 'wing', '7 4 7 3 5 7 6 5', 'topknot', 4, 29],
      ['FLOTSUM', '', 'defender', '6 3 7 6 2 5 7 6', 'afro', 3, 23],
      ['MIZZENOR', '', 'rimProtector', '7 7 2 5 1 6 3 7', 'bald', 2, 63],
    ],
  },
  {
    id: 'portcalder', city: 'Port Calder', name: 'Breakers', abbr: 'CAL', tier: 2,
    colors: ['#0077b6', '#caf0f8', '#ff9f1c'], logo: { shape: 'circle', icon: 'wave' }, arenaId: 'rooftop',
    blurb: 'They come in sets of two.',
    roster: [
      ['RIPTIDE', 'Undertow', 'defender', '5 5 7 7 3 3 9 8', 'bun', 1, 4],
      ['TIDEWELL', '', 'playmaker', '2 6 8 5 8 7 8 1', 'buzz', 0, 42],
      ['CRESTLEY', '', 'dunker', '7 7 8 7 3 8 3 3', 'mohawk', 4, 5],
      ['SWELLMAN', '', 'wing', '6 5 8 6 6 8 4 5', 'cornrows', 4, 1],
      ['BREAKWALL', 'No Entry', 'rimProtector', '8 8 2 6 1 6 3 8', 'headband', 3, 66],
    ],
  },
  {
    id: 'oakhollow', city: 'Oakhollow', name: 'Night Hoots', abbr: 'OAK', tier: 2,
    colors: ['#5a2a82', '#ffcf56', '#f4ecff'], logo: { shape: 'hex', icon: 'owl' }, arenaId: 'royal',
    blurb: 'Wide awake in the fourth quarter.',
    roster: [
      ['HOOTIGAN', 'Midnight', 'sharpshooter', '6 6 8 3 9 3 8 3', 'locs', 2, 22],
      ['TALONEY', '', 'defender', '6 6 7 6 3 5 8 7', 'flattop', 0, 33],
      ['DUSKIN', '', 'playmaker', '5 6 8 3 8 6 7 5', 'curly', 0, 13],
      ['FEATHERBY', '', 'dunker', '6 5 8 7 2 8 3 3', 'beard', 5, 90],
      ['PERCHLEY', '', 'rimProtector', '8 7 4 6 5 7 3 8', 'topknot', 4, 82],
    ],
  },
  {
    id: 'brasston', city: 'Brasston', name: 'Cogs', abbr: 'BRA', tier: 2,
    colors: ['#b5762a', '#1c2b3a', '#ffe0a3'], logo: { shape: 'hex', icon: 'gear' }, arenaId: 'royal',
    blurb: 'Every part moves. Most parts squeak.',
    roster: [
      ['SPROCKET', 'Overdrive', 'playmaker', '3 4 9 4 8 7 8 3', 'curly', 2, 95],
      ['RATCHETT', '', 'wing', '7 5 8 3 5 8 5 5', 'beard', 2, 75],
      ['FLYWHEEL', '', 'dunker', '8 5 6 7 3 8 4 2', 'topknot', 0, 87],
      ['TORQUEMAN', 'Lug Nut', 'bruiser', '8 8 3 8 2 8 3 7', 'afro', 0, 91],
      ['GASKETT', '', 'rimProtector', '8 8 3 8 3 5 3 8', 'bald', 4, 71],
    ],
  },
  {
    id: 'kettleridge', city: 'Kettle Ridge', name: 'Headbutts', abbr: 'KET', tier: 2,
    colors: ['#7a1f3d', '#f2d7b6', '#c99b3f'], logo: { shape: 'shield', icon: 'ram' }, arenaId: 'royal',
    blurb: 'They use their heads. Only their heads.',
    roster: [
      ['BATTERAM', 'Full Tilt', 'bruiser', '8 8 3 9 4 6 3 6', 'bun', 4, 38],
      ['HOOFMAN', '', 'dunker', '7 5 7 7 3 8 4 4', 'buzz', 3, 34],
      ['CRAGLEY', '', 'defender', '6 4 8 7 3 5 8 6', 'mohawk', 1, 59],
      ['FLEECER', 'Sticky Hands', 'playmaker', '5 6 8 5 8 3 8 5', 'cornrows', 0, 72],
      ['WOOLCOTT', '', 'sharpshooter', '6 5 8 2 8 4 5 4', 'headband', 0, 92],
    ],
  },
  {
    id: 'luckymesa', city: 'Lucky Mesa', name: 'High Rollers', abbr: 'LUC', tier: 2,
    colors: ['#0b7a4b', '#ffffff', '#e01e37'], logo: { shape: 'diamond', icon: 'dice' }, arenaId: 'rooftop',
    blurb: 'They never met a bad shot.',
    roster: [
      ['SNAKEYES', 'Seven Out', 'sharpshooter', '8 8 8 3 9 2 7 3', 'locs', 5, 9],
      ['JACKPOTTS', '', 'dunker', '7 5 7 7 5 8 5 4', 'flattop', 3, 3],
      ['ANTEUPP', '', 'playmaker', '4 5 8 6 8 5 8 3', 'curly', 3, 38],
      ['BLUFFORD', 'Poker Face', 'wing', '7 5 8 5 6 8 5 4', 'beard', 2, 50],
      ['HIGHSTACK', '', 'rimProtector', '8 7 3 7 4 6 4 8', 'topknot', 0, 54],
    ],
  },
  {
    id: 'palegate', city: 'Palegate', name: 'Phantoms', abbr: 'PAL', tier: 2,
    colors: ['#c9d6ff', '#3a0ca3', '#7bf1a8'], logo: { shape: 'banner', icon: 'ghost' }, arenaId: 'lunar',
    blurb: 'You felt the steal. You saw nobody.',
    roster: [
      ['SPECTRELL', 'Now You See', 'defender', '7 5 8 6 3 3 9 5', 'ponytail', 0, 84],
      ['WISPER', '', 'playmaker', '4 3 8 3 8 7 8 5', 'goggles', 5, 54],
      ['POLTERMAN', '', 'bruiser', '8 8 3 8 5 7 4 4', 'bun', 3, 98],
      ['HAUNTLEY', '', 'rimProtector', '8 6 4 6 2 6 2 8', 'buzz', 2, 42],
      ['BOOLEY', 'Jump Scare', 'sharpshooter', '6 7 8 4 8 3 6 5', 'mohawk', 1, 26],
    ],
  },
  {
    id: 'grizzlebay', city: 'Grizzle Bay', name: 'Maulers', abbr: 'GRI', tier: 3,
    colors: ['#6f4518', '#ffd6a5', '#d00000'], logo: { shape: 'shield', icon: 'bear' }, arenaId: 'royal',
    blurb: 'Do not wake them before the tip.',
    roster: [
      ['GROWLER', 'Nap Time', 'bruiser', '9 9 3 10 3 6 2 7', 'mullet', 0, 17],
      ['HONEYPAW', '', 'sharpshooter', '8 4 8 5 8 8 6 4', 'fade', 0, 14],
      ['DENMOTHER', 'House Rules', 'rimProtector', '8 8 3 7 2 5 5 8', 'locs', 4, 95],
      ['SALMONDO', '', 'dunker', '8 6 6 7 3 8 3 5', 'flattop', 3, 52],
      ['SCRATCHLEY', '', 'wing', '8 5 8 6 6 8 5 5', 'curly', 3, 3],
    ],
  },
  {
    id: 'windmere', city: 'Windmere', name: 'Twisters', abbr: 'WIN', tier: 3,
    colors: ['#4a5568', '#9ef01a', '#e2e8f0'], logo: { shape: 'circle', icon: 'tornado' }, arenaId: 'rooftop',
    blurb: 'The spin move is the whole playbook.',
    roster: [
      ['FUNNELO', 'Spin Cycle', 'dunker', '9 5 8 7 3 10 3 5', 'afro', 2, 18],
      ['GUSTAVIO', '', 'playmaker', '5 6 8 5 8 6 8 4', 'bald', 0, 23],
      ['SQUALLER', '', 'defender', '4 5 8 7 2 4 8 7', 'ponytail', 0, 51],
      ['VORTIGAN', '', 'wing', '6 4 8 6 5 7 6 5', 'goggles', 4, 70],
      ['DEBRIS', 'Flying Object', 'bruiser', '8 8 5 8 3 7 2 5', 'bun', 4, 9],
    ],
  },
  {
    id: 'saltspire', city: 'Saltspire', name: 'Tentacles', abbr: 'SAL', tier: 3,
    colors: ['#00707a', '#ffb4a2', '#e5fff9'], logo: { shape: 'hex', icon: 'kraken' }, arenaId: 'royal',
    blurb: 'Eight arms between two players, somehow.',
    roster: [
      ['INKWELLER', 'Eight Arms', 'defender', '7 7 8 6 3 3 10 7', 'cornrows', 2, 43],
      ['TENTACULO', '', 'rimProtector', '8 7 3 8 1 6 4 8', 'headband', 2, 87],
      ['BRINEY', '', 'playmaker', '5 8 8 4 7 8 8 3', 'mullet', 1, 77],
      ['ABYSSLER', '', 'bruiser', '8 8 5 8 3 8 5 6', 'fade', 0, 12],
      ['CORALTON', '', 'sharpshooter', '5 5 8 3 8 6 6 4', 'locs', 5, 88],
    ],
  },
  {
    id: 'halfmoon', city: 'Halfmoon Harbor', name: 'Moonlighters', abbr: 'HAL', tier: 3,
    colors: ['#22223b', '#f9e79f', '#8d99ff'], logo: { shape: 'circle', icon: 'moon' }, arenaId: 'lunar',
    blurb: 'Day jobs all week, buckets all night.',
    roster: [
      ['CRESCENTI', 'Lights Out', 'sharpshooter', '9 6 6 3 10 3 9 3', 'beard', 3, 27],
      ['GIBBOUS', '', 'bruiser', '7 8 4 8 3 8 3 4', 'topknot', 2, 41],
      ['TIDELOCK', '', 'defender', '5 4 7 6 5 5 8 6', 'afro', 1, 35],
      ['CRATERSON', '', 'rimProtector', '8 8 2 7 4 4 8 8', 'bald', 1, 74],
      ['WANEWRITE', 'Night Shift', 'playmaker', '3 5 8 5 8 6 8 3', 'ponytail', 0, 29],
    ],
  },
  {
    id: 'timberfell', city: 'Timberfell', name: 'Choppers', abbr: 'TMB', tier: 3,
    colors: ['#c1440e', '#fbe8c8', '#2b2b2b'], logo: { shape: 'diamond', icon: 'axe' }, arenaId: 'royal',
    blurb: 'The rim always falls their way.',
    roster: [
      ['KINDLER', 'Timber', 'dunker', '9 4 6 9 2 10 3 7', 'afro', 5, 96],
      ['CHOPWELL', '', 'bruiser', '8 8 5 8 5 8 2 5', 'bald', 3, 87],
      ['SPLINTERS', 'Ouch', 'sharpshooter', '6 7 7 5 8 3 5 5', 'ponytail', 2, 14],
      ['RINGCOUNT', '', 'rimProtector', '8 8 5 6 4 8 3 8', 'goggles', 1, 11],
      ['BUZZSAWYER', '', 'playmaker', '3 4 8 5 8 6 8 5', 'bun', 1, 27],
    ],
  },
  {
    id: 'talonbluff', city: 'Talon Bluff', name: 'Divebombers', abbr: 'TAL', tier: 3,
    colors: ['#8b0000', '#e9ecef', '#f4a300'], logo: { shape: 'banner', icon: 'hawk' }, arenaId: 'rooftop',
    blurb: 'Gravity is their sixth man.',
    roster: [
      ['PLUMMET', 'Free Fall', 'dunker', '7 5 9 6 3 10 3 6', 'cornrows', 0, 96],
      ['UPDRAFTY', '', 'playmaker', '5 4 8 3 8 8 8 1', 'headband', 4, 72],
      ['KEENEYE', 'Eye Exam', 'sharpshooter', '6 8 7 3 8 4 6 4', 'mullet', 4, 55],
      ['THERMALO', '', 'wing', '7 5 8 5 6 6 5 3', 'fade', 2, 25],
      ['NESTINGER', '', 'rimProtector', '8 8 5 7 1 8 5 8', 'locs', 2, 90],
    ],
  },
  {
    id: 'ironvale', city: 'Ironvale', name: 'Anvils', abbr: 'IRO', tier: 4,
    colors: ['#343a40', '#ff7b00', '#ced4da'], logo: { shape: 'hex', icon: 'hammer' }, arenaId: 'volcano',
    blurb: 'Three hours of practice, all of it shoving.',
    roster: [
      ['ANVILLE', 'Clang', 'bruiser', '8 9 3 10 4 9 3 9', 'beard', 0, 40],
      ['SMELTER', '', 'rimProtector', '9 8 5 7 5 5 5 9', 'topknot', 5, 9],
      ['RIVETTA', '', 'sharpshooter', '7 6 9 5 9 7 5 4', 'afro', 4, 94],
      ['FORGEMAN', '', 'dunker', '7 6 9 9 4 9 3 3', 'bald', 3, 83],
      ['TONGSLEY', 'Tight Grip', 'defender', '7 5 8 5 3 5 9 6', 'ponytail', 3, 75],
    ],
  },
  {
    id: 'frostholm', city: 'Frostholm', name: 'Abominables', abbr: 'FRO', tier: 4,
    colors: ['#a2e3ff', '#12355b', '#ffffff'], logo: { shape: 'shield', icon: 'yeti' }, arenaId: 'royal',
    blurb: 'Cold hands, colder stares.',
    roster: [
      ['AVALANCHO', 'Snow Day', 'rimProtector', '9 9 3 8 3 6 5 10', 'buzz', 1, 84],
      ['ICICLER', '', 'sharpshooter', '5 5 9 5 9 7 6 3', 'mohawk', 0, 22],
      ['SLEDDERLY', '', 'playmaker', '5 6 9 6 9 7 9 3', 'cornrows', 5, 35],
      ['PERMAFROST', 'Never Thaws', 'defender', '7 6 7 8 5 5 9 8', 'headband', 4, 56],
      ['FLURRIO', '', 'dunker', '9 6 9 7 5 9 5 4', 'mullet', 4, 52],
    ],
  },
  {
    id: 'sundercity', city: 'Sunder City', name: 'Voltage', abbr: 'SND', tier: 4,
    colors: ['#ffea00', '#5f0fff', '#101010'], logo: { shape: 'diamond', icon: 'bolt' }, arenaId: 'rooftop',
    blurb: 'The arena bill is enormous.',
    roster: [
      ['OHMSTEAD', 'Zero Ohms', 'playmaker', '3 6 10 6 9 7 9 3', 'flattop', 3, 92],
      ['VOLTAINE', '', 'dunker', '9 8 8 6 5 9 3 5', 'curly', 1, 64],
      ['AMPLER', '', 'sharpshooter', '8 7 9 5 9 3 7 5', 'beard', 1, 20],
      ['STATICK', 'Carpet Shock', 'defender', '9 5 6 8 5 4 9 9', 'topknot', 0, 39],
      ['WATTLEY', '', 'wing', '5 5 9 5 7 9 7 4', 'afro', 4, 28],
    ],
  },
  {
    id: 'fanghorn', city: 'Fanghorn', name: 'Howlers', abbr: 'FAN', tier: 4,
    colors: ['#3d405b', '#f2f2f2', '#e07a5f'], logo: { shape: 'banner', icon: 'wolf' }, arenaId: 'lunar',
    blurb: 'They hunt in pairs. Only pairs.',
    roster: [
      ['HOWLSTEN', 'Full Moon', 'wing', '9 3 10 9 6 9 6 3', 'goggles', 4, 18],
      ['PACKARDO', '', 'defender', '7 7 7 8 5 5 9 7', 'bun', 2, 19],
      ['SNARLOW', '', 'bruiser', '9 9 4 9 8 7 2 5', 'buzz', 1, 50],
      ['MOONBAY', '', 'sharpshooter', '9 3 9 5 9 5 8 4', 'mohawk', 0, 80],
      ['ALPHONZO', 'Top Dog', 'dunker', '7 5 9 7 5 9 2 7', 'cornrows', 5, 68],
    ],
  },
  {
    id: 'copperhead', city: 'Copper Coil', name: 'Venom Club', abbr: 'COP', tier: 4,
    colors: ['#588b1f', '#f5ff90', '#7b2cbf'], logo: { shape: 'circle', icon: 'viper' }, arenaId: 'royal',
    blurb: 'Your dribble is their dinner.',
    roster: [
      ['SLITHERS', 'Cold Blood', 'defender', '7 7 9 9 3 3 10 6', 'fade', 4, 88],
      ['HISSOP', '', 'playmaker', '5 6 9 6 9 6 9 3', 'locs', 3, 82],
      ['COILTON', '', 'dunker', '9 5 8 9 4 9 4 7', 'flattop', 2, 89],
      ['RATTLEBY', 'Fair Warning', 'bruiser', '9 9 3 9 4 7 3 7', 'curly', 1, 58],
      ['SHEDSKIN', '', 'sharpshooter', '6 6 7 4 9 8 6 4', 'beard', 0, 40],
    ],
  },
  {
    id: 'reefside', city: 'Reefside', name: 'Frenzy', abbr: 'REE', tier: 4,
    colors: ['#0a4d8c', '#ff5d73', '#d9f3ff'], logo: { shape: 'shield', icon: 'shark' }, arenaId: 'royal',
    blurb: 'One loose ball and the water boils.',
    roster: [
      ['CHUMSLEY', 'Feeding Time', 'dunker', '9 6 9 9 3 10 3 6', 'bald', 0, 89],
      ['FINNERTON', '', 'playmaker', '5 5 9 7 9 5 9 5', 'ponytail', 4, 94],
      ['JAWBONER', '', 'rimProtector', '9 7 4 7 3 5 4 9', 'goggles', 4, 32],
      ['GNASHER', 'Second Row', 'bruiser', '9 8 4 9 4 8 4 7', 'bun', 3, 6],
      ['REMORAN', '', 'defender', '8 6 7 7 2 4 9 7', 'buzz', 2, 34],
    ],
  },
  {
    id: 'newvesper', city: 'New Vesper', name: 'Novas', abbr: 'NVE', tier: 5,
    colors: ['#10002b', '#ffd60a', '#e0aaff'], logo: { shape: 'star', icon: 'star' }, arenaId: 'lunar',
    blurb: 'Every night is somebody\'s highlight.',
    roster: [
      ['QUASARIO', 'Brightest', 'wing', '8 3 10 8 9 9 9 3', 'goggles', 0, 27],
      ['PULSARI', '', 'playmaker', '5 4 9 7 9 6 9 5', 'bun', 0, 79],
      ['NEBULON', '', 'rimProtector', '9 9 5 7 5 5 9 9', 'buzz', 4, 10],
      ['PARALLAX', 'Long View', 'sharpshooter', '7 6 7 5 9 7 6 5', 'mohawk', 4, 28],
      ['REDGIANT', '', 'bruiser', '7 9 5 9 6 7 5 7', 'cornrows', 2, 56],
    ],
  },
  {
    id: 'cinderheights', city: 'Cinder Heights', name: 'Blazewalk', abbr: 'CDR', tier: 5,
    colors: ['#ff4800', '#2b0a0a', '#ffba08'], logo: { shape: 'circle', icon: 'flame' }, arenaId: 'volcano',
    blurb: 'The nets are on their third set tonight.',
    roster: [
      ['EMBERLY', 'Third Degree', 'sharpshooter', '9 9 9 3 10 6 9 3', 'fade', 1, 22],
      ['BLAZEWELL', '', 'dunker', '8 5 9 9 5 9 5 7', 'locs', 0, 97],
      ['ASHFALL', '', 'defender', '6 9 8 9 5 5 9 6', 'flattop', 5, 68],
      ['KILNMAN', '', 'bruiser', '9 9 5 9 6 9 5 7', 'curly', 5, 77],
      ['TINDERLY', 'Quick Strike', 'playmaker', '5 8 9 7 9 7 9 5', 'beard', 4, 21],
    ],
  },
  {
    id: 'skyhaven', city: 'Skyhaven', name: 'Meteors', abbr: 'SKY', tier: 5,
    colors: ['#4361ee', '#ffffff', '#f72585'], logo: { shape: 'star', icon: 'comet' }, arenaId: 'rooftop',
    blurb: 'Look up. Too late.',
    roster: [
      ['SKYFALLER', 'Crater Maker', 'dunker', '9 9 9 9 3 10 3 6', 'bald', 2, 77],
      ['ORBITELL', '', 'playmaker', '5 4 9 6 9 6 9 5', 'ponytail', 1, 72],
      ['PERSEID', '', 'sharpshooter', '6 8 9 2 9 6 9 5', 'goggles', 0, 12],
      ['TUNGUSKO', 'Big Impact', 'rimProtector', '9 9 5 9 4 6 5 9', 'bun', 0, 39],
      ['TAILGLOW', '', 'wing', '8 5 9 7 8 9 6 3', 'buzz', 4, 49],
    ],
  },
  {
    id: 'launchpoint', city: 'Launchpoint', name: 'Boosters', abbr: 'LAU', tier: 5,
    colors: ['#e5e5e5', '#d00036', '#14213d'], logo: { shape: 'banner', icon: 'rocket' }, arenaId: 'lunar',
    blurb: 'Ten seconds is a long countdown for them.',
    roster: [
      ['COUNTDOWN', 'T Minus Zero', 'playmaker', '3 6 10 9 9 8 9 3', 'headband', 4, 55],
      ['THRUSTER', '', 'dunker', '9 6 9 7 5 9 4 6', 'mullet', 2, 79],
      ['PAYLOAD', 'Heavy Lift', 'bruiser', '9 9 5 9 4 9 3 8', 'fade', 2, 93],
      ['APOGEE', '', 'rimProtector', '9 9 4 7 5 9 4 9', 'locs', 1, 58],
      ['TELEMETRY', '', 'sharpshooter', '7 8 9 4 9 3 8 5', 'flattop', 5, 8],
    ],
  },
  {
    id: 'drakemoor', city: 'Drakemoor', name: 'Wyrms', abbr: 'DRA', tier: 5,
    colors: ['#7a0019', '#5dfdcb', '#ffcc4d'], logo: { shape: 'shield', icon: 'dragon' }, arenaId: 'volcano',
    blurb: 'They guard the rim like it is gold.',
    roster: [
      ['WYRMWOOD', 'Old Smoky', 'rimProtector', '9 8 3 9 3 9 6 10', 'topknot', 5, 99],
      ['SCALEFACE', '', 'dunker', '7 7 9 6 4 9 2 8', 'afro', 3, 76],
      ['HOARDER', 'Mine Mine', 'defender', '7 6 9 9 5 5 9 8', 'bald', 3, 95],
      ['EMBERJAW', '', 'bruiser', '9 9 5 9 3 8 5 5', 'ponytail', 2, 96],
      ['TALEFIRE', '', 'sharpshooter', '9 7 8 5 9 5 8 4', 'goggles', 1, 61],
    ],
  },
  {
    id: 'solara', city: 'Solara', name: 'Eclipse', abbr: 'SOL', tier: 5,
    colors: ['#ffb700', '#3b0a57', '#fff8e1'], logo: { shape: 'diamond', icon: 'sun' }, arenaId: 'royal',
    blurb: 'The title runs through here, and it is dark.',
    roster: [
      ['UMBRAL', 'Totality', 'defender', '9 9 9 7 3 3 10 7', 'mohawk', 5, 19],
      ['CORONIX', '', 'sharpshooter', '9 9 9 5 9 4 9 5', 'cornrows', 4, 17],
      ['PENUMBRO', '', 'rimProtector', '9 9 5 7 5 8 6 9', 'headband', 3, 41],
      ['FLARECAST', '', 'dunker', '9 8 9 7 5 9 5 6', 'mullet', 3, 37],
      ['ZENITHAR', 'High Noon', 'wing', '5 5 9 9 7 8 6 4', 'fade', 2, 80],
    ],
  },
];

export const SECRET_TEAM_ROWS: TeamRow[] = [
  {
    id: 'royalcourt', city: 'Castle Dunk', name: 'Royal Court', abbr: 'RYL', tier: 5,
    colors: ['#6a0dad', '#ffd700', '#ffffff'], logo: { shape: 'shield', icon: 'crown' }, arenaId: 'royal',
    blurb: 'They own the building. And the ball.',
    roster: [
      ['KING SLAMMO', 'Long May He Jam', 'dunker', '9 9 9 9 3 10 3 8', 'king', 0, 62],
      ['SPELLBOUND', 'Abracadunk', 'sharpshooter', '8 8 9 6 9 8 8 6', 'wizard', 0, 85],
      ['MARBLETON', '', 'rimProtector', '9 8 6 9 6 8 7 9', 'statue', 4, 35],
      ['SIR RATTLES', 'No Body', 'defender', '8 6 9 9 4 4 9 9', 'skull', 4, 53],
      ['ROYAL PURR', '', 'playmaker', '6 9 9 7 9 7 9 6', 'cat', 2, 83],
    ],
  },
  {
    id: 'oddities', city: 'Planet Weird', name: 'Oddities', abbr: 'ODD', tier: 5,
    colors: ['#00f5a0', '#2d0a4e', '#ff4dd8'], logo: { shape: 'star', icon: 'robot' }, arenaId: 'lunar',
    blurb: 'Nobody checked the eligibility forms.',
    roster: [
      ['REXINGTON', 'Tiny Arms', 'dunker', '9 8 9 9 3 10 3 9', 'dino', 2, 35],
      ['ZORBLAX', '', 'playmaker', '6 8 9 4 9 9 9 5', 'alien', 1, 19],
      ['CHANNEL SIX', 'Bad Reception', 'sharpshooter', '7 9 9 6 9 7 8 6', 'tv', 5, 77],
      ['OPTICKLE', 'Never Blinks', 'defender', '8 9 9 8 3 6 9 9', 'eyeball', 4, 54],
      ['BLEEP BLOOP', '', 'bruiser', '7 9 6 9 6 8 5 8', 'robot', 4, 61],
    ],
  },
];
