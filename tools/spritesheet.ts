// Contact sheets for the sprite system.
// Usage: npx tsx tools/spritesheet.ts <heads|secrets|anims|dunks|builds|portraits|ball> <out.png> [key=value ...]
// Options: scale=3 names=run,dunk wrap=10 head=fade tone=2 big=1 tiny=1 facing=-1
import { savePng, createCanvas, asImage } from './headless';
import { HUMAN_HEAD_IDS, SECRET_HEAD_IDS, type Uniform } from '../src/shared/types';
import { DUNK_VARIANTS, type AnimId } from '../src/sim/types';
import type { Surface } from '../src/gfx/canvas';
import type { AthleteLook } from '../src/gfx/sprites/api';
import { ANIMS, createHeadSurface, createSpriteSystem, drawBall } from '../src/gfx/sprites/index';

const [mode = 'anims', out = 'spritesheet.png', ...rest] = process.argv.slice(2);
const opt: Record<string, string> = {};
for (const r of rest) {
  const [k, v] = r.split('=');
  opt[k] = v ?? '1';
}
const SCALE = Number(opt.scale ?? 3);
const BG = '#8a8478';
const FLOOR = '#b98d54';
const LABEL = '#fff8e0';

const UNIFORMS: Uniform[] = [
  { primary: '#d8232a', secondary: '#ffffff', trim: '#f2c230' },
  { primary: '#2456c8', secondary: '#f2c230', trim: '#ffffff' },
  { primary: '#f4f4f0', secondary: '#1a8a4a', trim: '#1a8a4a' },
  { primary: '#22202a', secondary: '#ff5ac8', trim: '#4fe0ff' },
  { primary: '#f08a1c', secondary: '#2a1a50', trim: '#2a1a50' },
];

function look(o: Partial<AthleteLook> & { headId?: string; tone?: number; num?: number; uni?: number } = {}): AthleteLook {
  return {
    appearance: { headId: o.headId ?? opt.head ?? 'mallard', skinTone: o.tone ?? Number(opt.tone ?? 0), jerseyNumber: o.num ?? 23 },
    uniform: UNIFORMS[o.uni ?? Number(opt.uni ?? 0)],
    height: o.height ?? Number(opt.height ?? 5),
    weight: o.weight ?? Number(opt.weight ?? 5),
    bigHead: o.bigHead ?? opt.big === '1',
    bodyScale: o.bodyScale ?? (opt.tiny === '1' ? 0.6 : 1),
  };
}

interface Cell {
  draw(ctx: CanvasRenderingContext2D): void;
  label?: string;
}

function sheet(rows: { title?: string; cells: Cell[] }[], cw: number, ch: number): Surface {
  const cols = Math.max(...rows.map((r) => r.cells.length));
  const titleW = rows.some((r) => r.title) ? 110 : 0;
  const pad = 14;
  const W = titleW + cols * cw * SCALE;
  const H = rows.length * (ch * SCALE + pad);
  const big = createCanvas(W, H);
  big.ctx.fillStyle = BG;
  big.ctx.fillRect(0, 0, W, H);
  big.ctx.imageSmoothingEnabled = false;
  rows.forEach((row, r) => {
    const y0 = r * (ch * SCALE + pad);
    big.ctx.fillStyle = LABEL;
    big.ctx.font = 'bold 13px monospace';
    if (row.title) big.ctx.fillText(row.title, 4, y0 + 16);
    row.cells.forEach((cell, c) => {
      const tmp = createCanvas(cw, ch);
      tmp.ctx.fillStyle = (r + c) % 2 ? '#827c70' : BG;
      tmp.ctx.fillRect(0, 0, cw, ch);
      cell.draw(tmp.ctx);
      const x0 = titleW + c * cw * SCALE;
      big.ctx.drawImage(asImage(tmp.canvas), x0, y0, cw * SCALE, ch * SCALE);
      if (cell.label) {
        big.ctx.fillStyle = LABEL;
        big.ctx.font = '11px monospace';
        big.ctx.fillText(cell.label, x0 + 3, y0 + ch * SCALE + 11);
      }
    });
  });
  return big.canvas;
}

const sys = createSpriteSystem();

function frameCell(lk: AthleteLook, anim: AnimId, t: number, dur: number, variant: number, cw: number, ch: number, floorUp: number, label?: string, hasBall = true, face?: 1 | -1): Cell {
  return {
    label,
    draw(ctx) {
      const facing = face ?? (opt.facing === '-1' ? -1 : 1);
      const f = sys.getFrame(lk, { anim, t, dur, variant, facing, hasBall });
      const x = Math.round(cw / 2);
      const y = ch - floorUp;
      ctx.fillStyle = FLOOR;
      ctx.fillRect(0, y, cw, floorUp);
      const ball = () => {
        if (f.ball && hasBall && opt.noball !== '1') drawBall(ctx, x + f.ball.dx, y + f.ball.dy, 5, t * 9);
      };
      if (f.ball?.behind) ball();
      ctx.drawImage(asImage(f.canvas), x - f.ax, y - f.ay);
      if (!f.ball?.behind) ball();
      ctx.fillStyle = '#ff2a6a';
      ctx.fillRect(x, y, 1, 1);
      ctx.fillStyle = '#40ff80';
      ctx.fillRect(x - 2, y + f.headTopDy, 5, 1);
    },
  };
}

const NO_BALL: AnimId[] = ['stand', 'defend', 'run', 'runTurbo', 'steal', 'shove', 'blockJump', 'stagger', 'fall', 'getUp', 'hang', 'land', 'celebrate', 'dejected'];

function animRows(names: AnimId[], cw: number, ch: number) {
  const wrap = Number(opt.wrap ?? 10);
  const lk = look();
  const rows: { title?: string; cells: Cell[] }[] = [];
  for (const name of names) {
    const d = ANIMS[name];
    const variants = name === 'dunk' ? (opt.variants ? opt.variants.split(',').map(Number) : DUNK_VARIANTS.map((_, i) => i)) : name === 'celebrate' ? [0, 1] : [0];
    for (const v of variants) {
      const cells: Cell[] = [];
      for (let i = 0; i < d.frames; i++) {
        const t = ((i + 0.5) / d.frames) * d.len;
        cells.push(frameCell(lk, name, t, d.loop ? 0 : d.len, v, cw, ch, 6, String(i), !NO_BALL.includes(name)));
      }
      for (let i = 0; i < cells.length; i += wrap) {
        rows.push({ title: i === 0 ? (name === 'dunk' ? DUNK_VARIANTS[v] : name + (variants.length > 1 ? v : '')) : '', cells: cells.slice(i, i + wrap) });
      }
    }
  }
  return sheet(rows, cw, ch);
}

function headRows(ids: readonly string[]) {
  const rows: { cells: Cell[] }[] = [];
  const per = Number(opt.wrap ?? 4);
  for (let i = 0; i < ids.length; i += per) {
    const cells: Cell[] = [];
    ids.slice(i, i + per).forEach((id, j) => {
      const tone = (i + j) % 6;
      cells.push({
        label: `${id} (tone ${tone})`,
        draw(ctx) {
          ctx.drawImage(asImage(createHeadSurface(id, tone, 44, UNIFORMS[(i + j) % UNIFORMS.length])), -6, 14);
          ctx.drawImage(asImage(createHeadSurface(id, (tone + 3) % 6, 68, UNIFORMS[(i + j) % UNIFORMS.length])), 40, -2);
        },
      });
    });
    rows.push({ cells });
  }
  return sheet(rows, 118, 62);
}

let result: Surface;
if (mode === 'heads') result = headRows(HUMAN_HEAD_IDS);
else if (mode === 'secrets') result = headRows(SECRET_HEAD_IDS);
else if (mode === 'dunks') result = animRows(['dunk'], Number(opt.cw ?? 100), Number(opt.ch ?? 108));
else if (mode === 'anims') {
  const names = (opt.names ? opt.names.split(',') : Object.keys(ANIMS).filter((n) => n !== 'dunk')) as AnimId[];
  result = animRows(names, Number(opt.cw ?? 76), Number(opt.ch ?? 100));
} else if (mode === 'builds') {
  const rows: { title: string; cells: Cell[] }[] = [];
  const ids = (opt.names ?? 'mallard,goose,ostrich,flamingo,penguin,pelican,peacock,emu,eagle').split(',');
  let n = 0;
  for (const h of [0, 5, 10]) {
    const cells: Cell[] = [];
    for (const w of [0, 5, 10]) {
      const lk = look({ height: h, weight: w, uni: n % UNIFORMS.length, headId: ids[n % ids.length], tone: n % 6, num: 3 + n * 11 });
      cells.push(frameCell(lk, 'stand', 0, 0, 0, 72, 100, 6, `w${w}`, false));
      cells.push(frameCell(lk, 'run', 0.05, 0, 0, 72, 100, 6, 'run', false));
      cells.push(frameCell(lk, 'jumpShot', 0.36, 0.8, 0, 72, 100, 6, 'shot', true));
      n++;
    }
    rows.push({ title: `height ${h}`, cells });
  }
  const extra: Cell[] = [];
  for (const [i, id] of ['goose', 'chick', 'toucan'].entries()) {
    const big = look({ headId: id, bigHead: true, uni: i + 1, tone: i * 2 });
    const tiny = look({ headId: id, bodyScale: 0.6, uni: i + 2, tone: i * 2 + 1 });
    extra.push(frameCell(big, 'stand', 0, 0, 0, 72, 100, 6, 'bigHead', false));
    extra.push(frameCell(big, 'dribbleRun', 0.1, 0, 0, 72, 100, 6, 'bigHead', true));
    extra.push(frameCell(tiny, 'stand', 0, 0, 0, 72, 100, 6, 'tiny 0.6', false));
  }
  rows.push({ title: 'modifiers', cells: extra });
  result = sheet(rows, 72, 100);
} else if (mode === 'overhead') {
  const ids = (opt.names ?? 'mallard,ostrich,swan,penguin,goose,flamingo').split(',');
  const shots: [AnimId, number, string][] = [
    ['blockJump', 0.45, 'block'], ['hang', 0.1, 'hang'], ['oopReach', 0.8, 'oop'], ['jumpShot', 0.45, 'set'],
    ['passOverhead', 0.05, 'passOH'], ['catch', 0.05, 'catch'], ['celebrate', 0.5, 'cheer'], ['dunk', 0.88, 'slam'],
  ];
  const rows = ids.map((id, n) => ({
    title: id,
    cells: shots.map(([anim, u, label]) => {
      const d = ANIMS[anim];
      return frameCell(look({ headId: id, uni: n % UNIFORMS.length, num: 7 + n * 13 }), anim, u * d.len, d.loop ? 0 : d.len, 1, 92, 124, 6, label, !NO_BALL.includes(anim));
    }),
  }));
  result = sheet(rows, 92, 124);
} else if (mode === 'numbers') {
  const ids = (opt.names ?? 'mallard,goose,penguin,man').split(',');
  const shots: [AnimId, number, string][] = [
    ['stand', 0, 'stand'], ['run', 0.05, 'run'], ['run', 0.3, 'run'], ['defend', 0, 'defend'], ['hang', 0, 'hang'],
    ['spin', 0.16, 'spin back'], ['dunk', 0.36, '360 back'], ['dribbleRun', 0.2, 'dribble'],
  ];
  const rows: { title: string; cells: Cell[] }[] = [];
  ids.forEach((id, n) => {
    for (const face of [1, -1] as const) {
      rows.push({
        title: `${id} ${face === 1 ? '>' : '<'}`,
        cells: shots.map(([anim, u, label]) => {
          const d = ANIMS[anim];
          return frameCell(look({ headId: id, uni: n % UNIFORMS.length, num: [23, 7, 45, 33][n % 4] }), anim, u * d.len, d.loop ? 0 : d.len, 4, 84, 96, 6, label, false, face);
        }),
      });
    }
  });
  result = sheet(rows, 84, 96);
} else if (mode === 'portraits') {
  const all = [...HUMAN_HEAD_IDS, ...SECRET_HEAD_IDS];
  const rows: { cells: Cell[] }[] = [];
  for (let i = 0; i < all.length; i += 8) {
    rows.push({
      cells: all.slice(i, i + 8).map((id, j) => ({
        label: id,
        draw(ctx: CanvasRenderingContext2D) {
          const lk = look({ headId: id, tone: (i + j) % 6, uni: (i + j) % UNIFORMS.length, num: i + j, weight: (j * 3) % 11 });
          ctx.fillStyle = '#2a2440';
          ctx.fillRect(2, 2, 40, 40);
          ctx.drawImage(asImage(sys.getPortrait(lk, 40)), 2, 2);
        },
      })),
    });
  }
  rows.push({
    cells: ['goose', 'kingduck', 'robobird', 'shoebill'].map((id, j) => ({
      label: `${id} 64`,
      draw(ctx: CanvasRenderingContext2D) {
        ctx.drawImage(asImage(sys.getPortrait(look({ headId: id, tone: j + 1, uni: j }), 64)), 0, 0);
      },
    })),
  });
  result = sheet(rows, 66, 66);
} else {
  const cells: Cell[] = [];
  for (let i = 0; i < 16; i++) {
    cells.push({
      label: String(i),
      draw(ctx) {
        drawBall(ctx, 8, 8, 5, (i / 16) * Math.PI * 2, false);
        drawBall(ctx, 24, 8, 5, (i / 16) * Math.PI * 2, true);
        drawBall(ctx, 8, 24, 3, i, false);
        drawBall(ctx, 24, 24, 7, (i / 16) * Math.PI * 2, false);
      },
    });
  }
  result = sheet([{ cells }], 34, 34);
}

savePng(result, out, 1);
console.log(`wrote ${out} (${result.width}x${result.height})`);
