// Simulation state contract. The sim owns and mutates it; AI, renderers and audio only read it.
// Player indices: 0 and 1 play for team 0, 2 and 3 play for team 1. The teammate of i is (i ^ 1).

import type { MatchSetup, PlayerSlot } from '../shared/types';

export type TeamId = 0 | 1;

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type Phase =
  /** Jump ball at center court. */
  | 'tipoff'
  | 'live'
  /** A player holds the ball out of bounds and must pass it in. Game clock is stopped. */
  | 'inbound'
  /** Short pause after a basket or a violation, before the inbound is set. */
  | 'deadball'
  /** A period ended. The sim waits for startNextPeriod(). */
  | 'periodEnd'
  | 'final';

/** What a player is doing, for rules and AI. */
export type ActionKind =
  | 'free' // standing, running, dribbling, defending: full movement control
  | 'jumpShot'
  | 'layup'
  | 'hook'
  | 'dunk'
  | 'oopJump' // airborne without the ball, calling for an alley-oop or double-dunk pass
  | 'pass'
  | 'catch'
  | 'pumpFake'
  | 'spin'
  | 'steal'
  | 'shove'
  | 'blockJump' // also the rebound jump
  | 'stagger' // pushed, still on feet
  | 'fall' // knocked down
  | 'getUp'
  | 'hang' // hanging on the rim after a dunk
  | 'land'
  | 'tipJump'
  | 'inbounder'
  | 'celebrate';

/** Which animation the sprite system shows. The sim sets it together with animT and animDur. */
export type AnimId =
  | 'stand'
  | 'defend'
  | 'run'
  | 'runTurbo'
  | 'dribbleStand'
  | 'dribbleRun'
  | 'dribbleTurbo'
  | 'jumpShot'
  | 'fadeaway'
  | 'leaner'
  | 'hook'
  | 'layup'
  | 'dunk' // animVariant picks the style, see DUNK_VARIANTS
  | 'oopReach'
  | 'pass'
  | 'passOverhead'
  | 'catch'
  | 'pumpFake'
  | 'spin'
  | 'steal'
  | 'shove'
  | 'blockJump'
  | 'stagger'
  | 'fall'
  | 'getUp'
  | 'hang'
  | 'land'
  | 'holdBall' // inbounder and held-ball idle
  | 'celebrate'
  | 'dejected';

export const DUNK_VARIANTS = [
  'oneHand',
  'twoHand',
  'tomahawk',
  'windmill',
  'spin360',
  'frontFlip',
  'cannonball',
  'superman',
] as const;

export interface BoxLine {
  points: number;
  fgm: number;
  fga: number;
  tpm: number;
  tpa: number;
  dunks: number;
  assists: number;
  rebounds: number;
  steals: number;
  blocks: number;
  shoves: number;
  turnovers: number;
}

export interface PlayerState {
  idx: number;
  team: TeamId;
  slot: PlayerSlot;
  pos: Vec3;
  vel: Vec3;
  /** Unit heading on the floor plane, for movement and passes. */
  dirX: number;
  dirY: number;
  /** Sprite facing: 1 looks toward +x, -1 toward -x. */
  facing: 1 | -1;
  action: ActionKind;
  /** Ticks since the current action started. */
  actionTick: number;
  /** Planned action length in ticks. 0 means open-ended. */
  actionDur: number;
  anim: AnimId;
  /** Seconds since the current animation started. */
  animT: number;
  /** Planned animation length in seconds. 0 means a loop. */
  animDur: number;
  /** Style index for dunks (DUNK_VARIANTS), 0 for other animations. */
  animVariant: number;
  /** Turbo meter, 0..1. */
  turbo: number;
  /** True while turbo is held and the meter is not empty. */
  turboOn: boolean;
  hasBall: boolean;
  /** Consecutive made baskets with no basket by the other team in between. */
  streak: number;
  /** Individual hot streak active. */
  onFire: boolean;
  /** True while airborne and ready to receive an alley-oop or double-dunk pass. */
  oopReady: boolean;
  /** Ticks left during which this player cannot pick up or steal the ball. */
  noBallTicks: number;
  stats: BoxLine;
}

export type BallMode =
  | 'held'
  | 'shot' // flying to the rim, outcome already decided
  | 'pass'
  | 'loose' // bouncing free: rebounds, deflections, strips
  | 'dead'; // between plays

export interface BallState {
  mode: BallMode;
  pos: Vec3;
  vel: Vec3;
  /** Player index of the holder while mode is 'held', else -1. */
  holder: number;
  /** Player index of the shooter or passer for the current flight, else -1. */
  from: number;
  /** Intended receiver of a pass, else -1. */
  to: number;
  /** For a shot: result fixed at release. */
  willScore: boolean;
  /** For a shot: 2 or 3. */
  shotValue: number;
  /** For a shot: which hoop, as the x direction (1 = right hoop, -1 = left hoop). */
  shotSide: 1 | -1;
  /** Last player to touch the ball, or -1. */
  lastTouch: number;
  /** Last team with clear possession, or -1. */
  lastTeam: TeamId | -1;
  /** True when the ball is thrown by a player who is on fire: render a flame trail. */
  flaming: boolean;
  /** Spin angle for rendering, radians. */
  spin: number;
}

export interface TeamFireState {
  /** Consecutive successful alley-oops or double dunks. */
  coopStreak: number;
  active: boolean;
  /** Seconds of own possession left while active. Counts down only while the team has the ball. */
  secondsLeft: number;
}

export interface HoopFx {
  /** Seconds of rim/backboard shake left. */
  shake: number;
  /** Seconds of net swish animation left. */
  net: number;
  /** True while a player hangs on this rim. */
  hung: boolean;
}

export type ShotKind = 'jumpShot' | 'layup' | 'hook' | 'dunk' | 'alleyOop' | 'doubleDunk' | 'putback';

export type GameEvent =
  | { type: 'tipoff' }
  | { type: 'shotReleased'; player: number; kind: ShotKind; value: number }
  | {
      type: 'score';
      player: number;
      team: TeamId;
      points: number;
      kind: ShotKind;
      assist: number;
      swish: boolean;
    }
  | { type: 'miss'; player: number; kind: ShotKind }
  | { type: 'rim' }
  | { type: 'backboard' }
  | { type: 'bounce'; speed: number }
  | { type: 'dribble'; player: number }
  | { type: 'passThrown'; player: number; to: number; lob: boolean }
  | { type: 'catch'; player: number }
  | { type: 'steal'; player: number; from: number }
  | { type: 'swipe'; player: number }
  | { type: 'block'; player: number; shooter: number }
  | { type: 'shove'; player: number; target: number; knockdown: boolean }
  | { type: 'rebound'; player: number; offensive: boolean }
  | { type: 'jump'; player: number }
  | { type: 'land'; player: number }
  | { type: 'turboEmpty'; player: number }
  | { type: 'onFire'; player: number }
  | { type: 'fireOut'; player: number }
  | { type: 'heatingUp'; player: number }
  | { type: 'teamFire'; team: TeamId }
  | { type: 'teamFireOut'; team: TeamId }
  | { type: 'oopCall'; player: number }
  | { type: 'goaltend'; player: number }
  | { type: 'shotClockViolation'; team: TeamId }
  | { type: 'outOfBounds'; team: TeamId }
  | { type: 'shotClockWarn' }
  | { type: 'clockWarn' }
  | { type: 'periodEnd'; period: number }
  | { type: 'final'; winner: TeamId }
  /** Short original callout text for the announcer strip, e.g. "SKY HIGH!". */
  | { type: 'callout'; text: string; team: TeamId | -1 };

export interface GameState {
  setup: MatchSetup;
  tick: number;
  rngState: number;
  phase: Phase;
  /** Ticks since the phase started. */
  phaseTick: number;
  /** 1-based. Above setup.rules.periods means overtime. */
  period: number;
  /** Game-clock seconds left in the period. */
  clock: number;
  shotClock: number;
  score: [number, number];
  /** periodScores[team][period - 1] */
  periodScores: [number[], number[]];
  /** x direction each team attacks. Teams swap ends at halftime. */
  attackDir: [1 | -1, 1 | -1];
  /** Team with the ball, or -1 while it is loose or dead. */
  possession: TeamId | -1;
  players: PlayerState[];
  ball: BallState;
  teamFire: [TeamFireState, TeamFireState];
  /** hoops[0] is the left hoop (x = 5.25), hoops[1] the right hoop. */
  hoops: [HoopFx, HoopFx];
  /** Events raised by the latest step. The sim clears the list at the start of each step. */
  events: GameEvent[];
}

export function emptyBoxLine(): BoxLine {
  return {
    points: 0,
    fgm: 0,
    fga: 0,
    tpm: 0,
    tpa: 0,
    dunks: 0,
    assists: 0,
    rebounds: 0,
    steals: 0,
    blocks: 0,
    shoves: 0,
    turnovers: 0,
  };
}
