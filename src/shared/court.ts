// Court geometry in feet. x runs along the court length, y across it (0 = far sideline, 50 = near
// sideline, toward the camera), z is height above the floor.

export const COURT = {
  length: 94,
  width: 50,
  midX: 47,
  midY: 25,
  rimHeight: 10,
  /** Rim center distance from its baseline. */
  rimInset: 5.25,
  rimRadius: 0.75,
  backboardInset: 4,
  backboardHalfWidth: 3,
  backboardBottom: 9,
  backboardTop: 12.5,
  threePointRadius: 23.75,
  /** Corner three: the line runs straight this far from each sideline. */
  threePointCornerY: 3,
  keyHalfWidth: 8,
  keyLength: 19,
  centerCircleRadius: 6,
  /** Players may step this far past a line before the ball is out of bounds. */
  outMargin: 0.5,
} as const;

/** Rim center for the hoop on the left (side = -1) or right (side = 1) end. */
export function hoopPos(side: 1 | -1): { x: number; y: number; z: number } {
  return {
    x: side === 1 ? COURT.length - COURT.rimInset : COURT.rimInset,
    y: COURT.midY,
    z: COURT.rimHeight,
  };
}

/** Horizontal distance in feet from a floor point to the rim center on the given side. */
export function distToHoop(x: number, y: number, side: 1 | -1): number {
  const h = hoopPos(side);
  return Math.hypot(x - h.x, y - h.y);
}

export function isThreePoint(x: number, y: number, side: 1 | -1): boolean {
  if (y < COURT.threePointCornerY || y > COURT.width - COURT.threePointCornerY) {
    const fromBaseline = side === 1 ? COURT.length - x : x;
    return fromBaseline < 14 ? true : distToHoop(x, y, side) > COURT.threePointRadius;
  }
  return distToHoop(x, y, side) > COURT.threePointRadius;
}
