import type { Uniform } from '../../shared/types';
import { createCanvas, type Surface } from '../canvas';
import { ANIMS, BASE_POSE, WITH_BALL, frameOf } from './anims';
import type { AnimRequest, AthleteLook, HeadInfo, SpriteFrame, SpriteSystem } from './api';
import { OUTLINE, ramp } from './color';
import { Grid } from './grid';
import { HEAD_CATALOG, headEntry, paintHead } from './heads';
import { drawBody, makeDims, makePalette, solve, type Dims, type Palette } from './rig';

export { drawBall, getBallSprite, BALL_ART } from './ball';
export { ANIMS } from './anims';
export { BODY } from './rig';

export const SPRITES = {
  frameCacheCap: 1800,
  lookCacheCap: 48,
  portraitCacheCap: 96,
  grid: { w: 208, h: 208, ox: 104, oy: 156 },
  /** Head units that a portrait or a head icon spans. */
  portraitSpan: 44,
  portraitAbove: 28,
  portraitNeck: 3,
};

interface LookData {
  dims: Dims;
  pal: Palette;
  head: Grid;
  headOpen: Grid;
}

function lookKey(look: AthleteLook): string {
  const a = look.appearance;
  const u = look.uniform;
  return `${a.headId}|${a.skinTone}|${a.jerseyNumber}|${u.primary}|${u.secondary}|${u.trim}|${look.height}|${look.weight}|${look.bigHead ? 1 : 0}|${look.bodyScale ?? 1}`;
}

function touch<T>(map: Map<string, T>, key: string, cap: number, make: () => T): T {
  let v = map.get(key);
  if (v !== undefined) {
    map.delete(key);
    map.set(key, v);
    return v;
  }
  v = make();
  map.set(key, v);
  if (map.size > cap) map.delete(map.keys().next().value as string);
  return v;
}

function toSurface(g: Grid, mirror: boolean): { canvas: Surface; ax: number; ay: number } {
  if (g.empty) {
    const { canvas } = createCanvas(1, 1);
    return { canvas, ax: 0, ay: 0 };
  }
  const w = g.maxX - g.minX + 1;
  const h = g.maxY - g.minY + 1;
  const { canvas, ctx } = createCanvas(w, h);
  const img = ctx.createImageData(w, h);
  const px = new Uint32Array(img.data.buffer);
  for (let y = 0; y < h; y++) {
    const row = (g.minY + y) * g.w + g.minX;
    for (let x = 0; x < w; x++) px[y * w + (mirror ? w - 1 - x : x)] = g.data[row + x];
  }
  ctx.putImageData(img, 0, 0);
  const ax = g.ox - g.minX;
  return { canvas, ax: mirror ? w - 1 - ax : ax, ay: g.oy - g.minY };
}

/** Species head with outline on a transparent square, for menus. The uniform colors tint a few accessories. */
export function createHeadSurface(headId: string, skinTone: number, size: number, uniform?: Uniform): Surface {
  const u = uniform ?? { primary: '#d8232a', secondary: '#ffffff', trim: '#f2c230' };
  const f = size / SPRITES.portraitSpan;
  const team = { primary: ramp(u.primary), secondary: ramp(u.secondary), trim: ramp(u.trim) };
  const head = paintHead(headId, skinTone, team, f);
  const out = new Grid(size, size, Math.round(size / 2 - f), Math.round(SPRITES.portraitAbove * f));
  const part = new Grid(size, size, out.ox, out.oy);
  part.blitRot(head, 0, 0, 0);
  part.stamp(out, OUTLINE);
  const { canvas, ctx } = createCanvas(size, size);
  const img = ctx.createImageData(size, size);
  new Uint32Array(img.data.buffer).set(out.data);
  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function createSpriteSystem(): SpriteSystem {
  const frames = new Map<string, SpriteFrame>();
  const looks = new Map<string, LookData>();
  const portraits = new Map<string, Surface>();
  const G = SPRITES.grid;
  const main = new Grid(G.w, G.h, G.ox, G.oy);
  const part = new Grid(G.w, G.h, G.ox, G.oy);

  function lookData(look: AthleteLook, key: string): LookData {
    return touch(looks, key, SPRITES.lookCacheCap, () => {
      const entry = headEntry(look.appearance.headId);
      const dims = makeDims(look.height, look.weight, look.bigHead, look.bodyScale ?? 1, entry.body);
      const pal = makePalette(look, entry.body);
      const head = paintHead(entry.id, look.appearance.skinTone, pal.team, dims.headScale);
      const headOpen = paintHead(entry.id, look.appearance.skinTone, pal.team, dims.headScale, true);
      return { dims, pal, head, headOpen };
    });
  }

  function renderFrame(look: AthleteLook, lk: string, anim: keyof typeof ANIMS, p: number, variant: number, facing: 1 | -1): SpriteFrame {
    const data = lookData(look, lk);
    const pose = ANIMS[anim].at(p, variant);
    const sk = solve(pose, data.dims);
    main.clear();
    part.clear();
    const mirror = (facing === -1) !== pose.flip;
    const headTop = drawBody(main, part, sk, data.dims, data.pal, pose.mouth ? data.headOpen : data.head, {
      showNumber: true,
      mirrorNumber: mirror,
      backNumber: pose.flip,
      jerseyNumber: look.appearance.jerseyNumber,
      legs: true,
    });
    const s = toSurface(main, mirror);
    const sign = mirror ? -1 : 1;
    return {
      canvas: s.canvas,
      ax: s.ax,
      ay: s.ay,
      ball: { dx: Math.round(sk.ball.x) * sign, dy: Math.round(sk.ball.y), behind: sk.ball.behind },
      headTopDy: headTop,
    };
  }

  return {
    getFrame(look: AthleteLook, req: AnimRequest): SpriteFrame {
      let anim = req.anim;
      if (req.hasBall) anim = WITH_BALL[anim] ?? anim;
      const def = ANIMS[anim];
      if (!def) anim = 'stand';
      const d = ANIMS[anim];
      const { index, p } = frameOf(d, req.t, req.dur);
      const variant = anim === 'dunk' || anim === 'celebrate' ? Math.round(req.variant) || 0 : 0;
      const lk = lookKey(look);
      const key = `${lk}#${anim}|${index}|${variant}|${req.facing}`;
      return touch(frames, key, SPRITES.frameCacheCap, () => renderFrame(look, lk, anim, p, variant, req.facing === -1 ? -1 : 1));
    },

    getPortrait(look: AthleteLook, size: number): Surface {
      const sz = Math.max(8, Math.round(size));
      const key = `${lookKey(look)}#${sz}`;
      return touch(portraits, key, SPRITES.portraitCacheCap, () => {
        const f = sz / SPRITES.portraitSpan;
        const entry = headEntry(look.appearance.headId);
        const dims = makeDims(look.height, look.weight, false, f, entry.body);
        dims.headScale = f * (look.bigHead ? 1.15 : 1);
        dims.neck = Math.min(dims.neck, SPRITES.portraitNeck * f);
        dims.neckCurve = 0;
        const pal = makePalette(look, entry.body);
        const head = paintHead(entry.id, look.appearance.skinTone, pal.team, dims.headScale);
        const sk = solve({ ...BASE_POSE, lean: 2, an: [4, 10], af: [-4, 10], hipY: 1 }, dims);
        const ox = Math.round(sz / 2 - f - sk.neck.x);
        const oy = Math.round(SPRITES.portraitAbove * f - sk.neck.y);
        const out = new Grid(sz, sz, ox, oy);
        const scratch = new Grid(sz, sz, ox, oy);
        drawBody(out, scratch, sk, dims, pal, head, {
          showNumber: true,
          mirrorNumber: false,
          backNumber: false,
          jerseyNumber: look.appearance.jerseyNumber,
          legs: false,
        });
        const { canvas, ctx } = createCanvas(sz, sz);
        const img = ctx.createImageData(sz, sz);
        new Uint32Array(img.data.buffer).set(out.data);
        ctx.putImageData(img, 0, 0);
        return canvas;
      });
    },

    listHeads(): HeadInfo[] {
      return HEAD_CATALOG.map(({ id, label, kind, secret }) => ({ id, label, kind, secret }));
    },
  };
}
