// Contract between the front-end screens (src/app/screens) and the career screens (src/app/career).

import type { AthleteDef, MatchSetup } from '../shared/types';
import type { GameState, TeamId } from '../sim/types';
import type { App } from './context';

export interface MatchRequest {
  setup: MatchSetup;
  mode: 'exhibition' | 'career';
  /** Full rosters per team, for halftime substitutions. Athletes on the floor are included. */
  rosters: [AthleteDef[], AthleteDef[]];
  /** Slots that halftime substitution must not change (the created bird in career mode). */
  lockedSlots?: [[boolean, boolean], [boolean, boolean]];
  /** Line above the matchup on the versus screen, e.g. "THE PECKING ORDER - GAME 7". */
  title?: string;
  /** If false, the final screen does not offer a rematch. Default true. */
  allowRematch?: boolean;
}

export interface MatchResult {
  /** Final state, or the state at the moment of quitting. */
  state: GameState;
  /** True if the players quit from the pause menu. No winner counts. */
  quit: boolean;
  winner: TeamId | -1;
}

/**
 * Implemented in src/app/screens/matchFlow.ts:
 *   runMatch(app, request, onDone): versus screen, match, pause, halftime, final box score.
 *   onDone runs after the final screen closes (rematches are handled inside and only the last
 *   result is reported... except in career mode, where each finished game calls onGame first).
 */
export type RunMatch = (
  app: App,
  request: MatchRequest,
  handlers: {
    /** Called once per finished game (not on quit), before the final screen shows. May return lines
     * for the final screen's "rewards" panel (points earned, unlocks). */
    onGame?(result: MatchResult): string[] | void;
    /** Called when the flow is over and control returns to the caller's screen. */
    onDone(result: MatchResult): void;
  },
) => void;

/**
 * Implemented in src/app/career/index.ts:
 *   openBuildABird(app): profile list, create, edit (species, plumage, number, colors, attributes, perks).
 *   openCareer(app): pick a profile, The Pecking Order ladder, teammate choice, then runMatch.
 */
export type OpenScreen = (app: App) => void;
