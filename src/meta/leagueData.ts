import type { Archetype, ArenaId, HeadId, LogoSpec } from '../shared/types';

export type TeamTier = 1 | 2 | 3 | 4 | 5;

/**
 * [name, nickname, archetype, ratings, species, plumage, jerseyNumber].
 * Ratings follow the ATTR_KEYS order: height weight speed power shooting dunking stealing blocking.
 * They are final values that already include the species modifiers.
 */
export type AthleteRow = [string, string, Archetype, string, HeadId, number, number];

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
    id: 'lowerpuddle', city: 'Lower Puddle', name: 'Dabblers', abbr: 'PUD', tier: 1,
    colors: ['#1f7a33', '#ffd43b', '#14361c'], logo: { shape: 'shield', icon: 'gator' }, arenaId: 'royal',
    blurb: 'They share the pond with a gator. It shows.',
    roster: [
      ['SOGGY BILL', 'Swampfoot', 'bruiser', '9 8 1 9 2 5 3 7', 'pelican', 1, 28],
      ['DABBLES', '', 'playmaker', '4 6 7 4 6 6 6 4', 'mallard', 5, 73],
      ['PINK SLIP', 'Fired Up', 'sharpshooter', '6 3 6 4 7 4 5 3', 'flamingo', 4, 76],
      ['MUCKLEY', '', 'defender', '6 6 6 7 2 3 7 5', 'goose', 3, 22],
      ['LONGNECK LOU', '', 'rimProtector', '7 6 2 6 2 7 3 7', 'swan', 2, 33],
    ],
  },
  {
    id: 'dustbath', city: 'Dustbath Flats', name: 'Scratchers', abbr: 'DUS', tier: 1,
    colors: ['#d9a441', '#1f5c3a', '#fff3d0'], logo: { shape: 'diamond', icon: 'cactus' }, arenaId: 'rooftop',
    blurb: 'Forty percent feathers, sixty percent sand.',
    roster: [
      ['SANDY BEAKS', 'Grit', 'sharpshooter', '6 5 7 3 9 4 7 1', 'toucan', 1, 98],
      ['SCRATCHIT', '', 'playmaker', '1 6 7 7 6 6 6 4', 'rooster', 1, 96],
      ['HEDDA SAND', 'Out Of Sight', 'wing', '6 4 7 3 6 4 6 3', 'ostrich', 0, 27],
      ['GRAVEL GUS', '', 'bruiser', '6 7 4 7 2 6 2 6', 'emu', 5, 89],
      ['GRITTY COO', '', 'defender', '5 6 7 5 1 5 7 5', 'pigeon', 4, 26],
    ],
  },
  {
    id: 'breadcrumb', city: 'Breadcrumb Park', name: 'Beggars', abbr: 'BRD', tier: 1,
    colors: ['#ffd000', '#1a1a1a', '#ffffff'], logo: { shape: 'hex', icon: 'bee' }, arenaId: 'royal',
    blurb: 'Will play for toast.',
    roster: [
      ['CRUMBLES', 'Day Old', 'playmaker', '1 4 9 6 7 5 8 3', 'pigeon', 3, 62],
      ['TOASTY', '', 'dunker', '6 6 6 6 5 7 4 3', 'peacock', 2, 53],
      ['LOAFER', '', 'rimProtector', '7 6 3 7 2 6 4 7', 'pelican', 1, 81],
      ['SOURDOUGH', 'Extra Tangy', 'sharpshooter', '6 6 6 4 7 5 3 3', 'eagle', 0, 4],
      ['BAGEL BANDIT', '', 'defender', '6 4 6 5 1 4 7 5', 'crow', 5, 68],
    ],
  },
  {
    id: 'twigwick', city: 'Twigwick', name: 'Nestlings', abbr: 'TWG', tier: 1,
    colors: ['#1b5e3a', '#b8f08a', '#6b3f1d'], logo: { shape: 'banner', icon: 'tree' }, arenaId: 'royal',
    blurb: 'Most of them still live at home.',
    roster: [
      ['BRANCHLEY', 'Upper Canopy', 'rimProtector', '8 8 1 6 2 6 4 9', 'owl', 4, 60],
      ['TWIGLET', '', 'playmaker', '4 5 7 2 6 6 7 4', 'puffin', 2, 97],
      ['HATCH BACK', '', 'sharpshooter', '4 5 5 5 7 4 5 3', 'mallard', 2, 18],
      ['KNOTHOLE', '', 'bruiser', '6 7 4 7 3 6 3 6', 'emu', 0, 38],
      ['PERCHIVAL', '', 'wing', '6 4 7 3 4 7 4 4', 'swan', 5, 91],
    ],
  },
  {
    id: 'pepperperch', city: 'Pepper Perch', name: 'Hot Wings', abbr: 'PEP', tier: 1,
    colors: ['#d62828', '#80ed62', '#fff1c1'], logo: { shape: 'circle', icon: 'pepper' }, arenaId: 'volcano',
    blurb: 'A brave name for a team of birds.',
    roster: [
      ['HOT WINGSTON', 'Extra Sauce', 'dunker', '6 5 7 8 3 9 3 3', 'rooster', 4, 7],
      ['SPICY BEAK', '', 'playmaker', '5 3 7 3 7 5 7 4', 'toucan', 4, 84],
      ['PEPPER PINK', 'Slow Burn', 'sharpshooter', '6 5 6 2 7 6 6 5', 'flamingo', 3, 99],
      ['MILD MANNER', '', 'defender', '4 5 5 5 4 5 7 7', 'penguin', 1, 86],
      ['DRUMSTICK', '', 'bruiser', '6 6 4 7 4 6 4 3', 'goose', 1, 94],
    ],
  },
  {
    id: 'gullmouth', city: 'Gullmouth Pier', name: 'Chip Thieves', abbr: 'GUL', tier: 1,
    colors: ['#1d3557', '#f1faee', '#e63946'], logo: { shape: 'shield', icon: 'anchor' }, arenaId: 'royal',
    blurb: 'Guard your lunch, then guard the lane.',
    roster: [
      ['CHIP SWIPER', 'Yoink', 'defender', '6 3 7 6 3 2 9 7', 'crow', 5, 44],
      ['SALTY SAM', '', 'sharpshooter', '4 4 7 3 7 2 7 5', 'puffin', 5, 29],
      ['FRY THIEF', '', 'wing', '4 4 7 5 4 5 5 4', 'pigeon', 3, 66],
      ['BALLAST', '', 'bruiser', '7 6 1 7 3 6 3 6', 'pelican', 2, 53],
      ['MASTHEAD', '', 'rimProtector', '7 6 3 6 5 7 3 7', 'swan', 1, 43],
    ],
  },
  {
    id: 'portpaddle', city: 'Port Paddle', name: 'Splashers', abbr: 'PAD', tier: 2,
    colors: ['#0077b6', '#caf0f8', '#ff9f1c'], logo: { shape: 'circle', icon: 'wave' }, arenaId: 'rooftop',
    blurb: 'Calm on top, frantic underneath.',
    roster: [
      ['PADDLEFOOT', 'Undertow', 'defender', '5 5 7 7 3 3 9 8', 'penguin', 1, 44],
      ['DUCK DIVER', '', 'playmaker', '3 5 8 3 7 5 7 5', 'mallard', 0, 84],
      ['CANNON BILL', '', 'dunker', '7 6 7 5 5 8 3 5', 'peacock', 5, 38],
      ['WINGSPAN', '', 'wing', '7 5 8 6 7 5 5 5', 'ostrich', 4, 52],
      ['DEEP POUCH', 'No Entry', 'rimProtector', '8 7 1 7 2 7 6 8', 'pelican', 3, 68],
    ],
  },
  {
    id: 'hootenholm', city: 'Hootenholm', name: 'Night Shift', abbr: 'HOO', tier: 2,
    colors: ['#5a2a82', '#ffcf56', '#f4ecff'], logo: { shape: 'hex', icon: 'owl' }, arenaId: 'royal',
    blurb: 'Wide awake in the fourth quarter.',
    roster: [
      ['HOO DAT', 'Midnight', 'sharpshooter', '5 5 7 2 9 8 8 4', 'owl', 1, 15],
      ['NOCTURNO', '', 'defender', '6 5 7 7 4 3 8 6', 'crow', 1, 72],
      ['INSOMNIO', '', 'playmaker', '3 5 8 2 7 4 8 5', 'puffin', 5, 56],
      ['FEATHERBY', '', 'dunker', '7 7 7 7 4 8 2 5', 'eagle', 5, 70],
      ['GRAVEYARD', '', 'rimProtector', '8 6 4 7 3 5 1 8', 'swan', 4, 41],
    ],
  },
  {
    id: 'cuckooworks', city: 'Cuckoo Works', name: 'Clockbeaks', abbr: 'CUC', tier: 2,
    colors: ['#b5762a', '#1c2b3a', '#ffe0a3'], logo: { shape: 'hex', icon: 'gear' }, arenaId: 'royal',
    blurb: 'They pop out every hour, on the hour.',
    roster: [
      ['CUCKOO CLEO', 'Overdrive', 'playmaker', '3 2 9 6 9 6 9 2', 'toucan', 2, 90],
      ['TICK FLOCK', '', 'wing', '3 5 8 8 6 7 6 5', 'rooster', 2, 65],
      ['PENDULUM', '', 'dunker', '7 7 7 5 3 8 3 4', 'peacock', 0, 52],
      ['WINDUP', 'Lug Nut', 'bruiser', '7 8 3 8 1 7 4 7', 'emu', 0, 60],
      ['GRANDFEATHER', '', 'rimProtector', '7 7 3 6 3 6 2 8', 'owl', 5, 35],
    ],
  },
  {
    id: 'buttonbill', city: 'Buttonbill Ridge', name: 'Headbobs', abbr: 'BUT', tier: 2,
    colors: ['#7a1f3d', '#f2d7b6', '#c99b3f'], logo: { shape: 'shield', icon: 'ram' }, arenaId: 'royal',
    blurb: 'They agree with every play call.',
    roster: [
      ['HEAD BOBBY', 'Full Tilt', 'bruiser', '8 9 3 9 3 8 2 6', 'emu', 3, 78],
      ['NODSWORTH', '', 'dunker', '8 5 6 6 4 8 2 5', 'swan', 3, 60],
      ['CRAGBEAK', '', 'defender', '6 5 6 7 1 5 8 6', 'goose', 1, 86],
      ['BOBBLES', 'Yes Yes Yes', 'playmaker', '4 6 8 5 6 6 7 2', 'pigeon', 0, 28],
      ['FLUFFINGTON', '', 'sharpshooter', '7 4 7 3 8 5 5 3', 'flamingo', 0, 84],
    ],
  },
  {
    id: 'luckyroost', city: 'Lucky Roost', name: 'High Rollers', abbr: 'LUC', tier: 2,
    colors: ['#0b7a4b', '#ffffff', '#e01e37'], logo: { shape: 'diamond', icon: 'dice' }, arenaId: 'rooftop',
    blurb: 'They bet the nest egg every night.',
    roster: [
      ['SNAKE EYEZ', 'Seven Out', 'sharpshooter', '8 5 7 3 9 7 6 3', 'eagle', 5, 97],
      ['HEN HOUSE', '', 'dunker', '5 6 8 8 2 8 4 5', 'rooster', 4, 8],
      ['ANTE UP', '', 'playmaker', '5 4 8 7 7 4 8 5', 'crow', 3, 62],
      ['BLUFF DUCK', 'Poker Face', 'wing', '4 4 8 5 6 7 5 4', 'mallard', 1, 36],
      ['CHIP STACKS', '', 'rimProtector', '8 7 1 8 2 5 4 8', 'pelican', 0, 11],
    ],
  },
  {
    id: 'palefeather', city: 'Palefeather', name: 'Phantoms', abbr: 'PAL', tier: 2,
    colors: ['#c9d6ff', '#3a0ca3', '#7bf1a8'], logo: { shape: 'banner', icon: 'ghost' }, arenaId: 'lunar',
    blurb: 'You felt the steal. You found one feather.',
    roster: [
      ['BOO JAY', 'Now You See', 'defender', '7 4 8 7 3 2 9 7', 'crow', 0, 55],
      ['WHISPERWING', '', 'playmaker', '5 4 8 6 8 6 7 4', 'owl', 4, 32],
      ['POLTERGOOSE', 'Moves Furniture', 'bruiser', '7 7 5 8 3 7 5 6', 'goose', 4, 3],
      ['HAUNT PLUME', '', 'rimProtector', '8 7 2 6 4 7 6 8', 'swan', 3, 90],
      ['PALE PINK', '', 'sharpshooter', '6 3 7 3 8 5 7 3', 'flamingo', 2, 33],
    ],
  },
  {
    id: 'grizzlebeak', city: 'Grizzlebeak Bay', name: 'Maulers', abbr: 'GRZ', tier: 3,
    colors: ['#6f4518', '#ffd6a5', '#d00000'], logo: { shape: 'shield', icon: 'bear' }, arenaId: 'royal',
    blurb: 'Do not wake them before the tip.',
    roster: [
      ['GRUMBLEBEAK', 'Nap Time', 'bruiser', '6 10 3 10 5 8 2 6', 'emu', 1, 74],
      ['HONEY BILL', '', 'sharpshooter', '6 6 7 5 8 3 8 4', 'toucan', 5, 94],
      ['DEN MOTHER', 'House Rules', 'rimProtector', '8 7 1 8 4 6 3 8', 'pelican', 5, 14],
      ['CLAWDIA', '', 'dunker', '7 7 7 7 4 8 3 6', 'eagle', 4, 80],
      ['SCRUFFLES', '', 'wing', '6 6 8 6 6 7 6 5', 'pigeon', 2, 56],
    ],
  },
  {
    id: 'windsock', city: 'Windsock', name: 'Twisters', abbr: 'WND', tier: 3,
    colors: ['#4a5568', '#9ef01a', '#e2e8f0'], logo: { shape: 'circle', icon: 'tornado' }, arenaId: 'rooftop',
    blurb: 'They fly in circles on purpose.',
    roster: [
      ['FUNNEL CAKE', 'Spin Cycle', 'dunker', '9 8 9 7 2 10 2 4', 'peacock', 1, 74],
      ['GUST BUSTER', '', 'playmaker', '4 7 8 4 7 7 8 4', 'puffin', 1, 7],
      ['SQUAWKALL', '', 'defender', '5 5 7 8 3 4 8 7', 'rooster', 5, 46],
      ['JET STREAM', '', 'wing', '7 5 8 6 7 5 7 5', 'ostrich', 4, 55],
      ['DEBRIS', 'Flying Object', 'bruiser', '7 7 3 8 5 7 3 5', 'goose', 4, 22],
    ],
  },
  {
    id: 'saltmarsh', city: 'Saltmarsh Bottom', name: 'Deep Enders', abbr: 'SLT', tier: 3,
    colors: ['#00707a', '#ffb4a2', '#e5fff9'], logo: { shape: 'hex', icon: 'kraken' }, arenaId: 'royal',
    blurb: 'Something down there taught them defense.',
    roster: [
      ['DEEP ENDLEY', 'Holds Breath', 'defender', '8 5 7 5 3 3 10 10', 'penguin', 2, 93],
      ['GULPER', '', 'rimProtector', '8 7 3 8 5 7 2 8', 'pelican', 1, 7],
      ['BRINEY', '', 'playmaker', '5 6 8 5 7 4 7 4', 'mallard', 0, 14],
      ['BARGE IN', '', 'bruiser', '7 8 3 8 4 7 1 7', 'emu', 5, 80],
      ['KRILL BILL', 'Shrimp Diet', 'sharpshooter', '6 4 7 3 8 6 7 5', 'flamingo', 5, 1],
    ],
  },
  {
    id: 'loonharbor', city: 'Loon Harbor', name: 'Moonlighters', abbr: 'LOO', tier: 3,
    colors: ['#22223b', '#f9e79f', '#8d99ff'], logo: { shape: 'circle', icon: 'moon' }, arenaId: 'lunar',
    blurb: 'Day jobs all week, buckets all night.',
    roster: [
      ['LOONATIC', 'Lights Out', 'sharpshooter', '8 5 8 2 10 6 6 4', 'owl', 4, 77],
      ['GIBBOUS', '', 'bruiser', '8 7 3 8 4 7 5 7', 'pelican', 3, 7],
      ['TIDELOCK', '', 'defender', '6 5 6 6 3 3 8 8', 'penguin', 1, 25],
      ['CRATER TOTS', '', 'rimProtector', '8 7 4 7 2 8 6 8', 'swan', 1, 90],
      ['WANE WADDLE', 'Night Shift', 'playmaker', '5 4 8 3 7 7 7 5', 'mallard', 5, 33],
    ],
  },
  {
    id: 'timberwing', city: 'Timberwing', name: 'Choppers', abbr: 'TMB', tier: 3,
    colors: ['#c1440e', '#fbe8c8', '#2b2b2b'], logo: { shape: 'diamond', icon: 'axe' }, arenaId: 'royal',
    blurb: 'They cut down the tree they live in.',
    roster: [
      ['TIMBERDUCK', 'Look Out Below', 'dunker', '8 6 8 6 3 10 3 5', 'mallard', 5, 8],
      ['CHOPWING', '', 'bruiser', '7 8 5 8 5 6 1 6', 'emu', 3, 36],
      ['SPLINTERS', 'Ouch', 'sharpshooter', '7 4 7 5 8 5 8 4', 'toucan', 3, 26],
      ['OLD GROWTH', '', 'rimProtector', '7 7 4 6 3 7 5 8', 'owl', 2, 59],
      ['BUZZSAW', '', 'playmaker', '3 6 8 6 7 7 7 2', 'rooster', 0, 45],
    ],
  },
  {
    id: 'talonbluff', city: 'Talon Bluff', name: 'Divebombers', abbr: 'TAL', tier: 3,
    colors: ['#8b0000', '#e9ecef', '#f4a300'], logo: { shape: 'banner', icon: 'hawk' }, arenaId: 'rooftop',
    blurb: 'Your windshield is not safe either.',
    roster: [
      ['PLUMMET', 'Free Fall', 'dunker', '8 6 7 7 4 10 1 7', 'eagle', 5, 87],
      ['UPDRAFTY', '', 'playmaker', '4 7 8 5 7 7 8 5', 'puffin', 5, 64],
      ['KEEN EYE', 'Eye Exam', 'sharpshooter', '7 6 6 4 8 5 6 5', 'owl', 4, 92],
      ['THERMALO', '', 'wing', '6 5 8 6 7 5 4 5', 'ostrich', 2, 52],
      ['NESTINGER', '', 'rimProtector', '8 7 3 7 4 8 3 8', 'swan', 2, 22],
    ],
  },
  {
    id: 'ironbill', city: 'Ironbill', name: 'Anvils', abbr: 'IRO', tier: 4,
    colors: ['#343a40', '#ff7b00', '#ced4da'], logo: { shape: 'hex', icon: 'hammer' }, arenaId: 'volcano',
    blurb: 'Too heavy to migrate. Too mean to care.',
    roster: [
      ['CLANGBEAK', 'Dinner Bell', 'bruiser', '9 10 3 10 3 8 2 9', 'emu', 0, 14],
      ['SMELTER', '', 'rimProtector', '9 7 3 8 2 7 5 9', 'pelican', 5, 72],
      ['RIVET BILL', '', 'sharpshooter', '8 7 8 5 9 7 8 3', 'toucan', 5, 18],
      ['FORGEFOWL', '', 'dunker', '6 5 9 8 5 9 5 5', 'rooster', 4, 34],
      ['TONGS', 'Tight Grip', 'defender', '8 5 6 8 4 3 9 6', 'goose', 3, 65],
    ],
  },
  {
    id: 'frostfeather', city: 'Frostfeather', name: 'Abominables', abbr: 'FRO', tier: 4,
    colors: ['#a2e3ff', '#12355b', '#ffffff'], logo: { shape: 'shield', icon: 'yeti' }, arenaId: 'royal',
    blurb: 'They forgot to fly south. On purpose.',
    roster: [
      ['AVALANCHO', 'Snow Day', 'rimProtector', '10 7 2 9 1 7 7 10', 'swan', 1, 54],
      ['CHILLY BILL', '', 'sharpshooter', '6 6 8 4 9 7 8 5', 'flamingo', 1, 16],
      ['BLACK TIE', 'Formal Handles', 'playmaker', '4 4 9 7 8 6 9 6', 'penguin', 5, 44],
      ['PERMAFLOCK', 'Never Thaws', 'defender', '8 5 8 8 5 4 9 8', 'crow', 5, 42],
      ['FLURRIO', '', 'dunker', '8 6 8 7 5 9 3 6', 'peacock', 4, 55],
    ],
  },
  {
    id: 'powerline', city: 'Power Line', name: 'Sitters', abbr: 'PWR', tier: 4,
    colors: ['#ffea00', '#5f0fff', '#101010'], logo: { shape: 'diamond', icon: 'bolt' }, arenaId: 'rooftop',
    blurb: 'Nobody knows why they never get shocked.',
    roster: [
      ['LIVE WIRE', 'Zero Ohms', 'playmaker', '2 8 10 9 6 7 9 3', 'pigeon', 3, 65],
      ['VOLTAIL', '', 'dunker', '8 6 7 8 5 9 4 7', 'peacock', 2, 94],
      ['AMPLER', '', 'sharpshooter', '8 5 5 4 9 5 6 6', 'owl', 1, 74],
      ['STATICK', 'Carpet Shock', 'defender', '7 4 8 8 4 3 9 7', 'crow', 0, 24],
      ['WATT A BIRD', '', 'wing', '6 5 9 7 7 8 4 4', 'eagle', 5, 66],
    ],
  },
  {
    id: 'foxhollow', city: 'Fox Hollow', name: 'Survivors', abbr: 'FOX', tier: 4,
    colors: ['#3d405b', '#f2f2f2', '#e07a5f'], logo: { shape: 'banner', icon: 'wolf' }, arenaId: 'lunar',
    blurb: 'There used to be more of them.',
    roster: [
      ['LAST HEN', 'Still Here', 'wing', '5 3 10 8 6 9 9 3', 'rooster', 4, 53],
      ['HEAD COUNT', '', 'defender', '6 8 8 7 1 4 9 5', 'goose', 2, 65],
      ['COOP DOOR', '', 'bruiser', '8 9 5 9 4 8 1 5', 'emu', 2, 33],
      ['RUN FOWL', '', 'sharpshooter', '8 5 8 5 9 7 9 4', 'toucan', 1, 93],
      ['PLUCKY', 'Mostly Feathers', 'dunker', '9 5 7 7 5 9 2 6', 'swan', 0, 27],
    ],
  },
  {
    id: 'coppermarsh', city: 'Copper Marsh', name: 'Egg Guard', abbr: 'EGG', tier: 4,
    colors: ['#588b1f', '#f5ff90', '#7b2cbf'], logo: { shape: 'circle', icon: 'viper' }, arenaId: 'royal',
    blurb: 'The snakes stopped trying years ago.',
    roster: [
      ['HARD BOILED', 'Cold Blood', 'defender', '7 7 7 10 2 3 10 8', 'goose', 4, 71],
      ['OVER EASY', '', 'playmaker', '4 8 9 5 8 5 8 3', 'mallard', 3, 97],
      ['SCRAMBLER', '', 'dunker', '5 7 9 7 3 9 4 5', 'rooster', 2, 44],
      ['YOLKTOWER', 'Sunny Side Down', 'bruiser', '8 9 5 9 7 6 2 8', 'emu', 1, 53],
      ['POACHER', '', 'sharpshooter', '6 4 8 5 9 6 9 5', 'crow', 1, 74],
    ],
  },
  {
    id: 'reefroost', city: 'Reef Roost', name: 'Frenzy', abbr: 'REE', tier: 4,
    colors: ['#0a4d8c', '#ff5d73', '#d9f3ff'], logo: { shape: 'shield', icon: 'shark' }, arenaId: 'royal',
    blurb: 'One loose fish and the water boils.',
    roster: [
      ['BELLY FLOP', 'Feeding Time', 'dunker', '7 9 9 9 3 10 1 6', 'eagle', 5, 6],
      ['FLIPPERTON', '', 'playmaker', '4 7 9 4 8 4 9 6', 'penguin', 4, 51],
      ['GULLET', '', 'rimProtector', '9 8 1 7 2 7 5 9', 'pelican', 3, 83],
      ['GNASHBEAK', 'Second Row', 'bruiser', '8 8 5 9 4 8 5 6', 'goose', 2, 21],
      ['REMORAN', '', 'defender', '5 6 8 6 3 5 9 7', 'puffin', 1, 60],
    ],
  },
  {
    id: 'greatflyway', city: 'Great Flyway', name: 'Meteors', abbr: 'FLY', tier: 5,
    colors: ['#4361ee', '#ffffff', '#f72585'], logo: { shape: 'star', icon: 'comet' }, arenaId: 'rooftop',
    blurb: 'Look up. Too late.',
    roster: [
      ['CRATERBILL', 'Big Impact', 'dunker', '9 8 9 9 4 10 1 9', 'eagle', 0, 69],
      ['V FORMATION', '', 'playmaker', '5 6 9 7 7 6 9 4', 'goose', 5, 72],
      ['TAILWIND', '', 'sharpshooter', '8 8 8 5 9 7 7 5', 'mallard', 4, 41],
      ['SKYBLOCK', 'No Fly Zone', 'rimProtector', '9 8 3 9 3 7 6 9', 'pelican', 3, 25],
      ['LAYOVER', '', 'wing', '8 5 9 7 8 6 4 5', 'ostrich', 2, 3],
    ],
  },
  {
    id: 'drakemoor', city: 'Drakemoor', name: 'Fire Drakes', abbr: 'DRA', tier: 5,
    colors: ['#7a0019', '#5dfdcb', '#ffcc4d'], logo: { shape: 'shield', icon: 'dragon' }, arenaId: 'volcano',
    blurb: 'They nest on gold and guard the rim like it.',
    roster: [
      ['SMOKEBILL', 'Old Smoky', 'rimProtector', '10 9 2 9 3 8 7 10', 'swan', 2, 94],
      ['SCALEFEATHER', '', 'dunker', '8 6 8 8 6 9 3 7', 'eagle', 0, 79],
      ['HOARDER', 'Mine Mine', 'defender', '6 5 8 8 4 4 9 8', 'crow', 0, 61],
      ['EMBERBEAK', '', 'bruiser', '6 8 6 9 8 8 5 8', 'rooster', 4, 50],
      ['SIR QUACKS', '', 'sharpshooter', '8 6 6 5 9 7 7 5', 'mallard', 3, 98],
    ],
  },
  {
    id: 'launchperch', city: 'Launch Perch', name: 'Boosters', abbr: 'LAU', tier: 5,
    colors: ['#e5e5e5', '#d00036', '#14213d'], logo: { shape: 'banner', icon: 'rocket' }, arenaId: 'lunar',
    blurb: 'They can fly. They prefer rockets.',
    roster: [
      ['COUNTDOWN', 'T Minus Zero', 'playmaker', '3 8 10 9 9 7 10 3', 'crow', 3, 59],
      ['THRUSTER', '', 'dunker', '9 6 7 8 5 9 4 7', 'swan', 1, 80],
      ['PAYLOAD', 'Heavy Lift', 'bruiser', '8 9 5 9 6 8 4 7', 'emu', 0, 14],
      ['APOGEE', '', 'rimProtector', '8 8 3 4 6 7 7 9', 'owl', 0, 60],
      ['TELEMETRY', '', 'sharpshooter', '7 7 9 4 9 5 9 5', 'puffin', 4, 22],
    ],
  },
  {
    id: 'dawnchorus', city: 'Dawn Chorus', name: 'Early Birds', abbr: 'DWN', tier: 5,
    colors: ['#ffb700', '#3b0a57', '#fff8e1'], logo: { shape: 'diamond', icon: 'sun' }, arenaId: 'royal',
    blurb: 'Up at four. Up by twenty.',
    roster: [
      ['EARLY BILL', 'Gets The Worm', 'defender', '8 9 10 7 3 3 10 9', 'puffin', 3, 41],
      ['CORONIX', '', 'sharpshooter', '8 8 8 5 9 9 6 5', 'eagle', 3, 64],
      ['DAWN PATROL', '', 'rimProtector', '9 8 3 6 3 8 6 9', 'pelican', 2, 61],
      ['SNOOZE ALARM', '', 'dunker', '6 7 9 9 5 9 4 8', 'rooster', 0, 11],
      ['HIGH NOON', 'No Shade', 'wing', '8 5 9 5 8 6 8 5', 'ostrich', 0, 44],
    ],
  },
  {
    id: 'newplumage', city: 'New Plumage', name: 'Novas', abbr: 'NPL', tier: 5,
    colors: ['#10002b', '#ffd60a', '#e0aaff'], logo: { shape: 'star', icon: 'star' }, arenaId: 'lunar',
    blurb: 'Every night is somebody\'s highlight. Ask them.',
    roster: [
      ['SHOWBOATER', 'Eyes Up Here', 'wing', '9 3 10 7 9 10 7 2', 'peacock', 5, 64],
      ['PULSARI', '', 'playmaker', '4 6 9 8 9 5 9 4', 'toucan', 3, 20],
      ['NEBULON', '', 'rimProtector', '8 8 4 6 6 7 8 9', 'owl', 3, 68],
      ['LONG VIEW', 'Far Out', 'sharpshooter', '8 7 8 4 9 5 8 5', 'flamingo', 1, 89],
      ['RED GIANT', '', 'bruiser', '8 9 5 9 6 8 3 7', 'emu', 0, 87],
    ],
  },
  {
    id: 'fryerheights', city: 'Fryer Heights', name: 'Extra Crispy', abbr: 'FRY', tier: 5,
    colors: ['#ff4800', '#2b0a0a', '#ffba08'], logo: { shape: 'circle', icon: 'flame' }, arenaId: 'volcano',
    blurb: 'They play every game ON FRYER.',
    roster: [
      ['DEEP FRYER', 'Well Done', 'sharpshooter', '9 9 9 3 10 8 7 3', 'eagle', 5, 82],
      ['BLAZEWING', '', 'dunker', '8 8 8 8 5 9 4 6', 'peacock', 4, 0],
      ['HOT GREASE', '', 'defender', '8 5 8 9 3 5 9 7', 'goose', 4, 60],
      ['BATTERSBY', 'Golden Brown', 'bruiser', '6 8 6 9 4 7 4 8', 'rooster', 3, 55],
      ['NUGGET', 'Quick Bite', 'playmaker', '4 6 9 7 7 8 8 4', 'pigeon', 1, 8],
    ],
  },
];

export const BOSS_TEAM_ROWS: TeamRow[] = [
  {
    id: 'thegeese', city: 'Retention Pond', name: 'The Geese', abbr: 'GSE', tier: 5,
    colors: ['#ffffff', '#d00000', '#d00000'], logo: { shape: 'shield', icon: 'skull' }, arenaId: 'royal',
    blurb: 'No special abilities. They are just jerks.',
    roster: [
      ['GARY', 'Hisses First', 'bruiser', '8 8 8 9 7 8 8 7', 'goose', 1, 33],
      ['DOUG', 'Also Hisses', 'defender', '7 8 8 8 8 7 9 7', 'goose', 5, 54],
    ],
  },
];

export const SECRET_TEAM_ROWS: TeamRow[] = [
  {
    id: 'crownroost', city: 'Crown Roost', name: 'Royal Quackers', abbr: 'RYL', tier: 5,
    colors: ['#6a0dad', '#ffd700', '#ffffff'], logo: { shape: 'shield', icon: 'crown' }, arenaId: 'royal',
    blurb: 'They own the pond. They will mention it.',
    roster: [
      ['KING QUACK', 'Long May He Jam', 'dunker', '10 9 9 10 4 10 3 7', 'kingduck', 2, 85],
      ['ASH FLASH', 'Back Again', 'sharpshooter', '8 7 8 5 9 9 7 3', 'phoenix', 1, 94],
      ['BIG GOBBLE', 'Pardoned Twice', 'bruiser', '8 9 4 9 8 9 6 8', 'turkey', 0, 20],
      ['LAST CALL', 'Circling', 'rimProtector', '9 8 6 8 5 8 8 9', 'vulture', 5, 39],
      ['RATTLEWING', 'No Body', 'defender', '8 4 8 8 6 6 9 9', 'bonebird', 3, 3],
    ],
  },
  {
    id: 'lostmigration', city: 'Lost Migration', name: 'Oddbirds', abbr: 'ODD', tier: 5,
    colors: ['#00f5a0', '#2d0a4e', '#ff4dd8'], logo: { shape: 'star', icon: 'robot' }, arenaId: 'lunar',
    blurb: 'They took one wrong turn, then nine more.',
    roster: [
      ['FLIGHTLESS', 'Vertical 99', 'dunker', '2 6 9 8 3 10 8 10', 'kiwi', 2, 39],
      ['BLEEP TWEET', 'Beta Version', 'sharpshooter', '8 8 8 6 9 3 8 8', 'robobird', 2, 63],
      ['KNOT REAL', 'Is It Alive', 'rimProtector', '8 9 4 8 6 8 5 9', 'decoy', 0, 35],
      ['SQUEAKERS', 'Bath Time', 'playmaker', '6 6 9 7 9 7 8 7', 'rubberduck', 0, 40],
      ['FOSSIL FOOL', 'Pre Extinct', 'bruiser', '9 8 6 9 4 8 6 8', 'dinobird', 4, 83],
    ],
  },
  {
    id: 'beanharbor', city: 'Bean Harbor', name: 'Lucky Clucks', abbr: 'BEN', tier: 5,
    colors: ['#12823b', '#ffffff', '#ffffff'], logo: { shape: 'circle', icon: 'peak' }, arenaId: 'royal',
    blurb: 'Four birds and a man. Nobody has asked about the man.',
    roster: [
      ['LARRY MAN', 'Just A Man', 'sharpshooter', '10 8 4 9 10 1 7 7', 'man', 0, 33],
      ['CHOWDERHEAD', 'Extra Thick', 'bruiser', '8 9 5 9 6 8 4 8', 'dodo', 1, 50],
      ['BEAN COUNTER', 'No Freebies', 'rimProtector', '9 8 4 8 5 7 6 9', 'shoebill', 3, 41],
      ['WICKED FAST', '', 'playmaker', '5 4 10 5 9 6 9 8', 'hummingbird', 4, 7],
      ['TEA TOSSER', 'Overboard', 'defender', '6 7 8 8 7 5 10 7', 'pirateparrot', 2, 73],
    ],
  },
];
