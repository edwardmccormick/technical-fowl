import { project, type Camera } from '../../shared/projection';
import type { Ctx2D, Surface } from '../canvas';
import { PixelBuffer, blit, rgb } from '../pixels';

export const SHADOW = {
  playerRx: 15,
  ballRx: 6,
  flatten: 0.3,
  /** Height in feet at which the shadow reaches its smallest size. */
  fadeHeight: 12,
  minShare: 0.45,
  alpha: 112,
  color: '#0a0620',
} as const;

const discs = new Map<string, Surface>();

function disc(rx: number, color: string, alpha: number, ring: boolean): Surface {
  const key = `${rx}|${color}|${alpha}|${ring}`;
  let s = discs.get(key);
  if (!s) {
    const ry = Math.max(2, Math.round(rx * SHADOW.flatten));
    const b = new PixelBuffer(rx * 2 + 2, ry * 2 + 2);
    b.ellipse(rx + 1, ry + 1, rx, ry, rgb(color), alpha);
    if (ring) b.ellipse(rx + 1, ry + 1, rx - 2, ry - 1.2, 0, 0);
    s = b.toSurface();
    discs.set(key, s);
  }
  return s;
}

function radiusAt(base: number, z: number, scale: number): number {
  const lift = Math.min(1, Math.max(0, z) / SHADOW.fadeHeight);
  return Math.max(2, Math.round(base * scale * (1 - lift * (1 - SHADOW.minShare))));
}

export function drawShadow(ctx: Ctx2D, cam: Camera, x: number, y: number, z: number, baseRx: number): void {
  const p = project(x, y, 0, cam);
  const s = disc(radiusAt(baseRx, z, p.scale), SHADOW.color, SHADOW.alpha, false);
  blit(ctx, s, p.sx - s.width / 2, p.sy - s.height / 2);
}

/** Colored floor ring that marks a player. */
export function drawFloorRing(ctx: Ctx2D, cam: Camera, x: number, y: number, rx: number, color: string): void {
  const p = project(x, y, 0, cam);
  const s = disc(Math.max(6, Math.round(rx * p.scale)), color, 255, true);
  blit(ctx, s, p.sx - s.width / 2, p.sy - s.height / 2);
}
