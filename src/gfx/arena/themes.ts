import type { ArenaId } from '../../shared/types';

export type FloorKind = 'wood' | 'asphalt' | 'plates' | 'basalt';
export type BackdropKind = 'hall' | 'skyline' | 'space' | 'crater';

export interface ArenaTheme {
  id: ArenaId;
  name: string;
  backdrop: BackdropKind;
  floor: {
    kind: FloorKind;
    /** Dark to light. */
    base: string[];
    inside: string[];
    key: string[];
    apron: string[];
    line: string;
    badge: string[];
    badgeInk: string;
    badgeGold: string;
    apronText: string;
    apronInk: string;
    /** Strength of the light pools on the floor, 0..1. */
    sheen: number;
  };
  hoop: { pad: string; padLight: string; padDark: string; pole: string; poleLight: string; frame: string; glass: string; mark: string };
  boards: { fill: string; fill2: string; ink: string; accent: string; top: string };
  crowd: { shirts: string[]; seat: string; ambient: string; dim: number[]; hats: 'none' | 'helmet' | 'hood' };
  ads: string[];
  ribbon: string;
}

const CROWD_SHIRTS = ['#e8483c', '#ffc83a', '#3f8cff', '#f2ecff', '#45c878', '#c858e0', '#ff8a34', '#38b6d8', '#e8e0d0', '#8a7ce0'];

export const THEMES: Record<ArenaId, ArenaTheme> = {
  royal: {
    id: 'royal',
    name: 'THE ROYAL ROOST',
    backdrop: 'hall',
    floor: {
      kind: 'wood',
      base: ['#a8622c', '#bd7536', '#cf8842', '#dd9a50', '#e9ad62', '#f4c47c'],
      inside: ['#94501f', '#a86128', '#ba7232', '#ca843e', '#d9974d', '#e9b066'],
      key: ['#231560', '#2e1c78', '#38238e', '#4530a6', '#563fbe', '#6d56d4'],
      apron: ['#1d1150', '#261766', '#301e7a', '#3b288e', '#4835a2', '#5946b6'],
      line: '#fff6e2',
      badge: ['#231560', '#2e1c78', '#38238e', '#4530a6'],
      badgeInk: '#140b3a',
      badgeGold: '#ffc83a',
      apronText: 'THE ROYAL ROOST',
      apronInk: '#ffc83a',
      sheen: 1,
    },
    hoop: { pad: '#4530a6', padLight: '#7a64e0', padDark: '#231560', pole: '#6a6f8c', poleLight: '#b4bad4', frame: '#f4f6ff', glass: '#a8e0ff', mark: '#ff4f3a' },
    boards: { fill: '#1c1248', fill2: '#4a1238', ink: '#ffe9a8', accent: '#ffc83a', top: '#c8922c' },
    crowd: { shirts: CROWD_SHIRTS, seat: '#1a1238', ambient: '#150c34', dim: [0.3, 0.42, 0.54, 0.64], hats: 'none' },
    ads: ['DAILY BREAD CO', 'PREMIUM PONDS', 'SEED CAPITAL', 'HONK INSURANCE', 'NEST EGG BANK', 'WORM DELI', 'FLYWAY MOVERS', 'THE CRUST FUND'],
    ribbon: 'RUFFLE SOME FEATHERS  *  NO BREAD ON THE COURT  *  ',
  },
  rooftop: {
    id: 'rooftop',
    name: 'PIGEON HEIGHTS',
    backdrop: 'skyline',
    floor: {
      kind: 'asphalt',
      base: ['#262c44', '#2e3550', '#373f5c', '#424b6a', '#4f597a', '#616c90'],
      inside: ['#1f4a50', '#25585e', '#2c666a', '#357678', '#438a88', '#58a29c'],
      key: ['#7a2340', '#8c2a48', '#a03452', '#b4405c', '#c85068', '#de6a7c'],
      apron: ['#1c2136', '#232942', '#2a314c', '#323a58', '#3c4566', '#4a5476'],
      line: '#eef2ff',
      badge: ['#7a2340', '#8c2a48', '#a03452', '#b4405c'],
      badgeInk: '#1a1028',
      badgeGold: '#ffd650',
      apronText: 'PIGEON HEIGHTS',
      apronInk: '#46d7ff',
      sheen: 0.8,
    },
    hoop: { pad: '#c23a4e', padLight: '#f07a80', padDark: '#6a1c34', pole: '#5a6280', poleLight: '#a0aac8', frame: '#f4f6ff', glass: '#a8c8ff', mark: '#ff8a34' },
    boards: { fill: '#20182e', fill2: '#14303c', ink: '#46f0e0', accent: '#ff5aa0', top: '#7a84a4' },
    crowd: { shirts: ['#c84858', '#e8b04a', '#4a78c8', '#c8c0e0', '#48a078', '#a058c0', '#e07a40', '#40a0b8'], seat: '#141a30', ambient: '#10142c', dim: [0.3, 0.45], hats: 'hood' },
    ads: ['PIGEON POST', 'LEDGE REALTY', 'CRUMB TAXI', 'STATUE CLEANERS', 'ROOST & TOAST', 'NIGHT OWL DINER'],
    ribbon: '',
  },
  lunar: {
    id: 'lunar',
    name: 'THE MOON COOP',
    backdrop: 'space',
    floor: {
      kind: 'plates',
      base: ['#7c84a0', '#8c94b0', '#9ca5c0', '#adb6d0', '#c0c8de', '#d8def0'],
      inside: ['#64708e', '#717d9c', '#7f8cab', '#8f9cba', '#a1adc8', '#b8c4dc'],
      key: ['#0e4a5c', '#125a6c', '#166c7e', '#1c8090', '#2a98a4', '#46b4bc'],
      apron: ['#2c3150', '#353b5e', '#3f466c', '#4a527a', '#585f8a', '#6a729e'],
      line: '#ffffff',
      badge: ['#0e4a5c', '#125a6c', '#166c7e', '#1c8090'],
      badgeInk: '#0a1c30',
      badgeGold: '#ffe470',
      apronText: 'THE MOON COOP',
      apronInk: '#6ff0e0',
      sheen: 0.7,
    },
    hoop: { pad: '#1c8090', padLight: '#5cd0d0', padDark: '#0e3c50', pole: '#8088a4', poleLight: '#d0d6ea', frame: '#ffffff', glass: '#a8f4ff', mark: '#ff4f8a' },
    boards: { fill: '#0e2440', fill2: '#2c1a50', ink: '#8cf4ff', accent: '#ffe470', top: '#9aa4c4' },
    crowd: { shirts: ['#e8ecf8', '#ffb84a', '#58c8e0', '#c8d0e8', '#f07a6a', '#a898f0'], seat: '#1c2240', ambient: '#0c1030', dim: [0.3, 0.42, 0.54], hats: 'helmet' },
    ads: ['EGGSTRA OXYGEN', 'CRATER CAFE', 'MOON MIGRATION', 'LOW-G GEESE', 'STARLING TRAVEL', 'ORBITAL BREAD'],
    ribbon: '',
  },
  volcano: {
    id: 'volcano',
    name: 'THE DEEP FRYER',
    backdrop: 'crater',
    floor: {
      kind: 'basalt',
      base: ['#3a2a38', '#463342', '#523d4c', '#604958', '#705766', '#866c78'],
      inside: ['#2e2030', '#38283a', '#433144', '#503c50', '#5f4a5e', '#745e70'],
      key: ['#7a1a10', '#902414', '#a83018', '#c0401e', '#d85628', '#f0763a'],
      apron: ['#1e141e', '#281a26', '#32222e', '#3e2c38', '#4c3844', '#5e4854'],
      line: '#ffe9c0',
      badge: ['#7a1a10', '#902414', '#a83018', '#c0401e'],
      badgeInk: '#24080c',
      badgeGold: '#ffd650',
      apronText: 'THE DEEP FRYER',
      apronInk: '#ff8a34',
      sheen: 0.6,
    },
    hoop: { pad: '#a83018', padLight: '#f0763a', padDark: '#4a1210', pole: '#5c4c58', poleLight: '#a08c94', frame: '#ffeccc', glass: '#ffc890', mark: '#ff4f1a' },
    boards: { fill: '#2a0e14', fill2: '#3a1c0c', ink: '#ffc83a', accent: '#ff5a1c', top: '#8a5a48' },
    crowd: { shirts: ['#e86a3c', '#ffc04a', '#b84838', '#e0c8a8', '#7a5aa0', '#48889a', '#d84a5a'], seat: '#1e0e16', ambient: '#26080c', dim: [0.32, 0.45, 0.56], hats: 'none' },
    ads: ['COOL POND SPA', 'NOT A CHICKEN INC', 'PHOENIX REPAIRS', 'ASH & GANDER', 'HARD BOILED INN', 'MOLTEN MOLTING'],
    ribbon: '',
  },
};
