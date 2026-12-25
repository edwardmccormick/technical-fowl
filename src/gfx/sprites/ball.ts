import { asImage, createCanvas, type Ctx2D, type Surface } from '../canvas';
import { OUTLINE, col } from './color';

export const BALL_ART = {
  spinSteps: 16,
  normal: { hi: col('#ffb45a'), base: col('#f07820'), sh: col('#b8481a'), seam: col('#5a2410') },
  flaming: { hi: col('#fff6b0'), base: col('#ffd02a'), sh: col('#ff7a1a'), seam: col('#c8301a') },
  seamArc: 0.62,
};

const cache = new Map<string, Surface>();

function render(r: number, step: number, flaming: boolean): Surface {
  const size = r * 2 + 1;
  const { canvas, ctx } = createCanvas(size, size);
  const img = ctx.createImageData(size, size);
  const px = new Uint32Array(img.data.buffer);
  const pal = flaming ? BALL_ART.flaming : BALL_ART.normal;
  const a = (step / BALL_ART.spinSteps) * Math.PI;
  const cs = Math.cos(a);
  const sn = Math.sin(a);
  const R = r + 0.35;
  const inner = r - 0.75;
  const seamW = 0.55 / R;
  for (let j = -r; j <= r; j++) {
    for (let i = -r; i <= r; i++) {
      const d2 = i * i + j * j;
      if (d2 > R * R) continue;
      let c: number;
      if (d2 > inner * inner && r >= 3) {
        c = OUTLINE;
      } else {
        const X = i / R;
        const Y = j / R;
        const u = X * cs + Y * sn;
        const v = -X * sn + Y * cs;
        const arc = BALL_ART.seamArc + 0.3 * u * u;
        const seam = Math.abs(u) < seamW || (r >= 4 && Math.abs(Math.abs(v) - arc) < seamW);
        const light = X * 0.45 - Y * 0.75;
        c = seam ? pal.seam : light > 0.38 ? pal.hi : light < -0.3 ? pal.sh : pal.base;
      }
      px[(j + r) * size + (i + r)] = c;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** Sprite of the ball: a square of side 2 * radius + 1 with the ball centered. */
export function getBallSprite(radiusPx: number, spin: number, flaming = false): Surface {
  const r = Math.max(1, Math.round(radiusPx));
  const steps = BALL_ART.spinSteps;
  const step = ((Math.round((spin / Math.PI) * steps) % steps) + steps) % steps;
  const key = `${r}|${step}|${flaming ? 1 : 0}`;
  let s = cache.get(key);
  if (!s) {
    s = render(r, step, flaming);
    cache.set(key, s);
  }
  return s;
}

/** Draw the ball centered on (x, y). spin is in radians. */
export function drawBall(ctx: Ctx2D, x: number, y: number, radiusPx: number, spin: number, flaming = false): void {
  const r = Math.max(1, Math.round(radiusPx));
  ctx.drawImage(asImage(getBallSprite(r, spin, flaming)), Math.round(x) - r, Math.round(y) - r);
}
