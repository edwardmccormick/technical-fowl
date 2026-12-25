import { COURT } from '../../shared/court';
import { VIEW, type Camera } from '../../shared/projection';
import { asImage, type Ctx2D, type Surface } from '../canvas';

/**
 * A pre-rendered strip. Its horizontal center is world x = midcourt. It scrolls like a plane whose
 * horizontal scale is `scale` (see depthScale), so a small scale gives a distant layer.
 */
export interface Layer {
  surface: Surface;
  scale: number;
  y: number;
}

export function layerScroll(width: number, scale: number, cam: Camera): number {
  return Math.round(VIEW.width / 2 + (COURT.midX - cam.x) * VIEW.pxPerFtX * scale - width / 2 + cam.shakeX);
}

/** Strip width that covers the screen at both camera limits. */
export function layerWidth(scale: number): number {
  const travel = 31;
  return Math.ceil(VIEW.width + travel * 2 * VIEW.pxPerFtX * scale + 24);
}

export function drawLayer(ctx: Ctx2D, layer: Layer, cam: Camera, dy = 0): void {
  const x = layerScroll(layer.surface.width, layer.scale, cam);
  ctx.drawImage(asImage(layer.surface), x, layer.y + dy + cam.shakeY);
}
