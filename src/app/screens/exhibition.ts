import type { DeviceId } from '../../input';
import {
  BOSS_TEAM,
  LEAGUE,
  SECRET_TEAMS,
  availableArenas,
  availableModifiers,
  availableTeams,
  makeTeamSetup,
  type SaveFile,
  type Team,
} from '../../meta';
import { ARENA_IDS, type ArenaId, type AthleteDef, type ControlSource, type Difficulty, type MatchSetup, type Modifiers, type Rules } from '../../shared/types';
import type { App } from '../context';
import { clashFreeUniforms } from './common';
import { JoinScene } from './join';

export type Pair<T> = [T, T];

/** What the exhibition screens collect. Each screen fills its part. */
export interface ExhibitionDraft {
  /** Input slots of the humans on each side, left team first. At most two per side. */
  humans: Pair<number[]>;
  teams: Pair<Team>;
  /** Two distinct birds per side. Humans of the side take the first slots. */
  picks: Pair<Pair<AthleteDef>>;
}

export interface ExhibitionOptions {
  arenaId: ArenaId;
  difficulty: Difficulty;
  rules: Rules;
  modifiers: Modifiers;
  seed: number;
}

/** Unlocks count across all profiles, because an exhibition belongs to nobody. */
export function exhibitionTeams(save: SaveFile): Team[] {
  const extra = new Set(save.profiles.flatMap((p) => availableTeams(p)));
  return [...LEAGUE, ...[BOSS_TEAM, ...SECRET_TEAMS].filter((team) => extra.has(team))];
}

export function exhibitionArenas(save: SaveFile): ArenaId[] {
  const open = new Set<ArenaId>(['royal', ...save.profiles.flatMap((p) => availableArenas(p))]);
  return ARENA_IDS.filter((id) => open.has(id));
}

export function exhibitionModifiers(save: SaveFile): Set<keyof Modifiers> {
  return new Set(save.profiles.flatMap((p) => availableModifiers(p)));
}

export function buildExhibitionSetup(draft: ExhibitionDraft, options: ExhibitionOptions): MatchSetup {
  const uniforms = clashFreeUniforms(draft.teams);
  const side = (s: 0 | 1) => {
    const control = (i: number): ControlSource =>
      draft.humans[s][i] === undefined ? { kind: 'cpu' } : { kind: 'human', pad: draft.humans[s][i] };
    const ids = draft.picks[s].map((a) => a.id) as Pair<string>;
    return { ...makeTeamSetup(draft.teams[s], ids, [control(0), control(1)]), uniform: uniforms[s] };
  };
  return {
    teams: [side(0), side(1)],
    rules: { ...options.rules },
    seed: options.seed,
    difficulty: options.difficulty,
    arenaId: options.arenaId,
    modifiers: { ...options.modifiers },
  };
}

/** The device that opens the exhibition joins as player 1. */
export function openExhibition(app: App, device: DeviceId): void {
  app.scenes.push(new JoinScene(app, device));
}
