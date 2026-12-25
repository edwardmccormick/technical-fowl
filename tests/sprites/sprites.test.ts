import '../../tools/headless';
import { describe, expect, it } from 'vitest';
import { HUMAN_HEAD_IDS, SECRET_HEAD_IDS } from '../../src/shared/types';
import { DUNK_VARIANTS, type AnimId } from '../../src/sim/types';
import type { Surface } from '../../src/gfx/canvas';
import type { AnimRequest, AthleteLook } from '../../src/gfx/sprites/api';
import { ANIMS, createHeadSurface, createSpriteSystem, getBallSprite } from '../../src/gfx/sprites/index';

function look(headId = 'mallard', over: Partial<AthleteLook> = {}): AthleteLook {
  return {
    appearance: { headId, skinTone: 0, jerseyNumber: 23 },
    uniform: { primary: '#d8232a', secondary: '#ffffff', trim: '#f2c230' },
    height: 5,
    weight: 5,
    bigHead: false,
    ...over,
  };
}

function req(anim: AnimId, t: number, over: Partial<AnimRequest> = {}): AnimRequest {
  return { anim, t, dur: ANIMS[anim].loop ? 0 : ANIMS[anim].len, variant: 0, facing: 1, hasBall: false, ...over };
}

function pixels(s: Surface): Uint8ClampedArray {
  const ctx = s.getContext('2d');
  if (!ctx) throw new Error('no context');
  return ctx.getImageData(0, 0, s.width, s.height).data;
}

function opaque(s: Surface): number {
  const d = pixels(s);
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
  return n;
}

const ALL_ANIMS = Object.keys(ANIMS) as AnimId[];
const ALL_SPECIES = [...HUMAN_HEAD_IDS, ...SECRET_HEAD_IDS];

describe('sprite system', () => {
  const sys = createSpriteSystem();

  it('renders every animation with a sane size and anchor', () => {
    for (const anim of ALL_ANIMS) {
      const len = ANIMS[anim].len;
      for (const f of [0, 0.3, 0.6, 0.99, 1.7]) {
        const frame = sys.getFrame(look(), req(anim, f * len));
        expect(frame.canvas.width, anim).toBeGreaterThan(12);
        expect(frame.canvas.width, anim).toBeLessThan(150);
        expect(frame.canvas.height, anim).toBeGreaterThan(12);
        expect(frame.canvas.height, anim).toBeLessThan(150);
        expect(frame.ax, anim).toBeGreaterThanOrEqual(0);
        expect(frame.ax, anim).toBeLessThan(frame.canvas.width);
        expect(frame.ay, anim).toBeGreaterThan(0);
        expect(frame.headTopDy, anim).toBeLessThan(0);
        expect(frame.ball, anim).not.toBeNull();
        expect(opaque(frame.canvas), anim).toBeGreaterThan(200);
      }
    }
  });

  it('keeps the feet of grounded loops on the anchor line', () => {
    for (const anim of ['stand', 'defend', 'run', 'runTurbo', 'dribbleRun', 'holdBall', 'dejected'] as AnimId[]) {
      const d = ANIMS[anim];
      for (let i = 0; i < d.frames; i++) {
        const frame = sys.getFrame(look(), req(anim, ((i + 0.5) / d.frames) * d.len));
        const below = frame.canvas.height - 1 - frame.ay;
        expect(below, `${anim} frame ${i}`).toBeGreaterThanOrEqual(-3);
        expect(below, `${anim} frame ${i}`).toBeLessThanOrEqual(5);
      }
    }
  });

  it('mirrors the anchor and the ball for the other facing', () => {
    const a = sys.getFrame(look(), req('dribbleRun', 0.1, { hasBall: true }));
    const b = sys.getFrame(look(), req('dribbleRun', 0.1, { hasBall: true, facing: -1 }));
    expect(b.canvas.width).toBe(a.canvas.width);
    expect(b.ax).toBe(a.canvas.width - 1 - a.ax);
    expect(b.ball?.dx).toBe(-(a.ball?.dx ?? 0));
    expect(b.ball?.dy).toBe(a.ball?.dy);
  });

  it('bounces the dribble between the hand and the floor', () => {
    const d = ANIMS.dribbleStand;
    const ys: number[] = [];
    for (let i = 0; i < d.frames; i++) {
      ys.push(sys.getFrame(look(), req('dribbleStand', ((i + 0.5) / d.frames) * d.len)).ball?.dy ?? 0);
    }
    expect(Math.max(...ys)).toBeGreaterThanOrEqual(-7);
    expect(Math.min(...ys)).toBeLessThan(-14);
  });

  it('draws all dunk variants differently and ends each in a slam', () => {
    const mid = DUNK_VARIANTS.map((_, v) => sys.getFrame(look(), req('dunk', 0.45, { variant: v })));
    const sigs = new Set(mid.map((f) => `${f.canvas.width}x${f.canvas.height}:${opaque(f.canvas)}:${f.ball?.dx},${f.ball?.dy}`));
    expect(sigs.size).toBe(DUNK_VARIANTS.length);
    for (let v = 0; v < DUNK_VARIANTS.length; v++) {
      const end = sys.getFrame(look(), req('dunk', 0.9, { variant: v }));
      expect(end.ball?.dx ?? 0, DUNK_VARIANTS[v]).toBeGreaterThan(8);
    }
  });

  it('returns the cached object for the same request', () => {
    const a = sys.getFrame(look(), req('run', 0.12));
    const b = sys.getFrame(look(), req('run', 0.12));
    expect(b).toBe(a);
    expect(sys.getFrame(look(), req('run', 0.12 + ANIMS.run.len))).toBe(a);
    expect(sys.getFrame(look('goose'), req('run', 0.12))).not.toBe(a);
    expect(sys.getPortrait(look(), 40)).toBe(sys.getPortrait(look(), 40));
  });

  it('shows the ball-handling twin when the athlete has the ball', () => {
    const a = sys.getFrame(look(), req('run', 0.1, { hasBall: true }));
    const b = sys.getFrame(look(), req('dribbleRun', 0.1, { hasBall: true }));
    expect(a).toBe(b);
  });

  it('lists the 32 species with secret flags', () => {
    const heads = sys.listHeads();
    expect(heads.map((h) => h.id)).toEqual(ALL_SPECIES);
    expect(heads.filter((h) => h.secret).map((h) => h.id)).toEqual([...SECRET_HEAD_IDS]);
    expect(heads.filter((h) => h.kind === 'human')).toHaveLength(HUMAN_HEAD_IDS.length);
    for (const h of heads) expect(h.label).toMatch(/^[A-Z ]+$/);
  });

  it('renders 32 distinct non-empty heads, portraits and bodies', () => {
    const headSigs = new Set<string>();
    const bodySigs = new Set<string>();
    for (const id of ALL_SPECIES) {
      const head = createHeadSurface(id, 0, 44);
      expect(opaque(head), id).toBeGreaterThan(120);
      headSigs.add(Buffer.from(pixels(head)).toString('base64'));
      const portrait = sys.getPortrait(look(id), 40);
      expect(portrait.width).toBe(40);
      expect(opaque(portrait), id).toBeGreaterThan(200);
      const frame = sys.getFrame(look(id), req('stand', 0));
      bodySigs.add(`${frame.canvas.width}x${frame.canvas.height}:${Buffer.from(pixels(frame.canvas)).toString('base64')}`);
    }
    expect(headSigs.size).toBe(ALL_SPECIES.length);
    expect(bodySigs.size).toBe(ALL_SPECIES.length);
  });

  it('changes the plumage with the variant and the build with the ratings', () => {
    const base = sys.getFrame(look(), req('stand', 0));
    const tinted = sys.getFrame(look('mallard', { appearance: { headId: 'mallard', skinTone: 3, jerseyNumber: 23 } }), req('stand', 0));
    expect(Buffer.from(pixels(tinted.canvas)).equals(Buffer.from(pixels(base.canvas)))).toBe(false);
    const short = sys.getFrame(look('mallard', { height: 0, weight: 0 }), req('stand', 0));
    const tall = sys.getFrame(look('mallard', { height: 10, weight: 10 }), req('stand', 0));
    expect(-short.headTopDy).toBeGreaterThanOrEqual(54);
    expect(-tall.headTopDy - -short.headTopDy).toBeGreaterThanOrEqual(9);
    expect(tall.canvas.width).toBeGreaterThan(short.canvas.width);
    const big = sys.getFrame(look('mallard', { bigHead: true }), req('stand', 0));
    expect(-big.headTopDy).toBeGreaterThan(-base.headTopDy + 6);
    const tiny = sys.getFrame(look('mallard', { bodyScale: 0.6 }), req('stand', 0));
    expect(-tiny.headTopDy).toBeLessThan(-base.headTopDy - 10);
  });

  it('keeps the jersey number readable for both facings', () => {
    const lk = look('mallard', { uniform: { primary: '#202030', secondary: '#00ffcc', trim: '#f2c230' } });
    const pattern = (facing: 1 | -1): string[] => {
      const f = sys.getFrame(lk, req('hang', 0, { facing }));
      const d = pixels(f.canvas);
      const w = f.canvas.width;
      const hits: [number, number][] = [];
      for (let i = 0; i < d.length; i += 4) {
        if (d[i] === 0 && d[i + 1] === 255 && d[i + 2] === 204 && d[i + 3] === 255) hits.push([(i / 4) % w, Math.floor(i / 4 / w)]);
      }
      const x0 = Math.min(...hits.map((h) => h[0]));
      const y0 = Math.min(...hits.map((h) => h[1]));
      const rows = Array.from({ length: 5 }, () => Array<string>(7).fill('.'));
      for (const [x, y] of hits) rows[y - y0][x - x0] = '#';
      return rows.map((r) => r.join(''));
    };
    const right = pattern(1);
    const left = pattern(-1);
    expect(right).toEqual(['###.###', '..#...#', '###.###', '#.....#', '###.###']);
    expect(left).toEqual(right);
  });

  it('ends every dunk with the ball above the head and in front', () => {
    for (let v = 0; v < DUNK_VARIANTS.length; v++) {
      const d = ANIMS.dunk;
      for (const i of [8, 9]) {
        const f = sys.getFrame(look(), req('dunk', ((i + 0.5) / d.frames) * d.len, { variant: v }));
        expect(f.ball?.dx ?? 0, `${DUNK_VARIANTS[v]} ${i}`).toBeGreaterThan(10);
        expect(f.ball?.dy ?? 0, `${DUNK_VARIANTS[v]} ${i}`).toBeLessThan(f.headTopDy + 6);
      }
    }
  });

  it('raises the wings above the head for every species', () => {
    for (const id of ALL_SPECIES) {
      const f = sys.getFrame(look(id), req('blockJump', 0.27));
      expect(-f.ay, id).toBeLessThan(f.headTopDy - 3);
    }
  });

  it('falls back to the default species for an unknown id', () => {
    const a = sys.getFrame(look('no-such-bird'), req('stand', 0));
    expect(opaque(a.canvas)).toBeGreaterThan(200);
  });

  it('renders a first-time frame fast', () => {
    const fresh = createSpriteSystem();
    fresh.getFrame(look('goose'), req('stand', 0));
    const start = performance.now();
    let n = 0;
    for (const anim of ALL_ANIMS) {
      for (let i = 0; i < ANIMS[anim].frames; i++) {
        fresh.getFrame(look('goose'), req(anim, ((i + 0.5) / ANIMS[anim].frames) * ANIMS[anim].len));
        n++;
      }
    }
    expect((performance.now() - start) / n).toBeLessThan(4);
  });

  it('caches ball sprites', () => {
    expect(getBallSprite(5, 1)).toBe(getBallSprite(5, 1));
    expect(getBallSprite(5, 1).width).toBe(11);
    expect(opaque(getBallSprite(5, 0, true))).toBeGreaterThan(60);
  });
});
