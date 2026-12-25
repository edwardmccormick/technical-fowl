import type { Ctx2D, Surface } from './canvas';
import { PixelBuffer, blit, ramp, rgb } from './pixels';

export type BallPainter = (ctx: Ctx2D, x: number, y: number, radiusPx: number, spin: number, flaming?: boolean) => void;

const SPIN_FRAMES = 8;
const frames = new Map<string, Surface>();

function build(r: number, step: number, flaming: boolean): Surface {
  const pad = 3;
  const size = r * 2 + 1 + pad * 2;
  const b = new PixelBuffer(size, size);
  const skin = (flaming ? ['#fff6c0', '#ffd850', '#ff9a24', '#f0601a', '#b8320e'] : ['#ffb870', '#ff9038', '#ee6c1e', '#c44a14', '#8c2e0c']).map(rgb);
  const seam = rgb(flaming ? '#a02808' : '#4a1808');
  const angle = (step / SPIN_FRAMES) * Math.PI;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const mid = r + pad;
  for (let y = -r; y <= r; y++) {
    for (let x = -r; x <= r; x++) {
      const d = Math.hypot(x, y);
      if (d > r + 0.25) continue;
      const u = x * c + y * s;
      const v = -x * s + y * c;
      const onSeam = Math.abs(u) < 0.6 || (r >= 5 && Math.abs(Math.abs(v) - (r * 0.55 + (u * u) / (r * 3))) < 0.5);
      const shade = Math.hypot(x + r * 0.4, y + r * 0.45) / r;
      b.set(mid + x, mid + y, onSeam ? seam : ramp(skin, shade * 2.5, x + 32, y + 32));
    }
  }
  b.outline(rgb('#1a0a0c'));
  return b.toSurface();
}

/** Used until the integrator passes the sprites module's drawBall to createMatchRenderer. */
export const drawFallbackBall: BallPainter = (ctx, x, y, radiusPx, spin, flaming = false) => {
  const r = Math.max(2, Math.round(radiusPx));
  const turn = Math.round((spin / Math.PI) * SPIN_FRAMES);
  const step = ((turn % SPIN_FRAMES) + SPIN_FRAMES) % SPIN_FRAMES;
  const key = `${r}|${step}|${flaming}`;
  let frame = frames.get(key);
  if (!frame) {
    frame = build(r, step, flaming);
    frames.set(key, frame);
  }
  blit(ctx, frame, Math.round(x) - r - 3, Math.round(y) - r - 3);
};
