// Sprite system contract. The sprites module implements it in ./index.ts.

import type { Appearance, Uniform } from '../../shared/types';
import type { AnimId } from '../../sim/types';
import type { Surface } from '../canvas';

export interface AthleteLook {
  appearance: Appearance;
  uniform: Uniform;
  /** Ratings 0..10. They change the body proportions. */
  height: number;
  weight: number;
  bigHead: boolean;
  /** Scale 0.6 for the "tiny players" modifier, else 1. */
  bodyScale?: number;
}

export interface SpriteFrame {
  /** Pre-rendered frame, already flipped for the facing. */
  canvas: Surface;
  /** Pixel offset from the frame's top-left corner to the anchor (the floor point between the feet). */
  ax: number;
  ay: number;
  /**
   * Where the ball sits in this frame, in pixels relative to the anchor (dy negative = up), or null
   * if the pose has no ball position. For dribbles the point follows the bounce.
   */
  ball: { dx: number; dy: number; behind: boolean } | null;
  /** Top of the head relative to the anchor (negative), for indicators and flames. */
  headTopDy: number;
}

export interface AnimRequest {
  anim: AnimId;
  /** Seconds since the animation started. */
  t: number;
  /** Planned length in seconds, 0 for loops. */
  dur: number;
  variant: number;
  facing: 1 | -1;
  /** True if the athlete holds the ball (some poses differ). */
  hasBall: boolean;
}

export interface HeadInfo {
  id: string;
  label: string;
  kind: 'human' | 'mascot';
  /** True if the head must be unlocked through progression. */
  secret: boolean;
}

export interface SpriteSystem {
  getFrame(look: AthleteLook, req: AnimRequest): SpriteFrame;
  /** Head-and-shoulders portrait for menus, about 40x40 px. */
  getPortrait(look: AthleteLook, size: number): Surface;
  listHeads(): HeadInfo[];
}
