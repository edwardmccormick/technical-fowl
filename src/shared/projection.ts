// World (feet) to screen (pixels) projection. One source of truth for the court painter, the sprite
// placer and the camera. The view is an oblique side-on shot: far sideline at the top, near sideline
// at the bottom, with the far edge slightly narrower than the near edge.

import { COURT } from './court';

export const VIEW = {
  width: 480,
  height: 270,
  /** Screen y of the far sideline (y = 0) and near sideline (y = 50) at z = 0. */
  floorFarY: 146,
  floorNearY: 256,
  /** Horizontal pixels per foot at the near sideline. */
  pxPerFtX: 10,
  /** Horizontal scale at the far sideline relative to the near sideline. */
  farScale: 0.86,
  /** Vertical pixels per foot of height. */
  pxPerFtZ: 7.5,
} as const;

export interface Camera {
  /** World x (feet) shown at the horizontal center of the screen. */
  x: number;
  /** Extra pixel offset for screen shake. */
  shakeX: number;
  shakeY: number;
}

export function depthScale(y: number): number {
  const t = y / COURT.width;
  return VIEW.farScale + (1 - VIEW.farScale) * t;
}

export function project(
  x: number,
  y: number,
  z: number,
  cam: Camera,
): { sx: number; sy: number; scale: number } {
  const scale = depthScale(y);
  const sx = VIEW.width / 2 + (x - cam.x) * VIEW.pxPerFtX * scale + cam.shakeX;
  const t = y / COURT.width;
  const floorY = VIEW.floorFarY + (VIEW.floorNearY - VIEW.floorFarY) * t;
  const sy = floorY - z * VIEW.pxPerFtZ * scale + cam.shakeY;
  return { sx, sy, scale };
}

/** Camera x limits so the view never scrolls far past a baseline. */
export function clampCameraX(x: number): number {
  const half = VIEW.width / 2 / VIEW.pxPerFtX;
  const margin = 7;
  return Math.max(half - margin, Math.min(COURT.length - half + margin, x));
}
