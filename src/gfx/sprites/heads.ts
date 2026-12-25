import { HUMAN_HEAD_IDS, SECRET_HEAD_IDS } from '../../shared/types';
import { INK, WHITE, col, featherRamp, ramp, type Paint, type Ramp } from './color';
import { Grid } from './grid';

export interface TeamRamps {
  primary: Ramp;
  secondary: Ramp;
  trim: Ramp;
}

/** Draws in head units: 1 unit is 1 px at scale 1. The origin is the base of the skull, y down. */
export class HeadPainter {
  constructor(
    readonly g: Grid,
    readonly s: number,
    readonly tone: number,
    readonly team: TeamRamps,
    readonly open = false,
  ) {}

  /** Feather color: follows the plumage variant at reduced strength, so the species stays readable. */
  f(hex: string): Ramp {
    return featherRamp(hex, this.tone, HEAD_TINT);
  }

  /** Signature marking: never tinted. */
  sig(hex: string): Ramp {
    return ramp(hex);
  }

  ell(cx: number, cy: number, rx: number, ry: number, p: Paint): void {
    this.g.ell(cx * this.s, cy * this.s, rx * this.s, ry * this.s, p);
  }

  cap(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number, p: Paint): void {
    const s = this.s;
    this.g.cap(x0 * s, y0 * s, Math.max(0.5, r0 * s), x1 * s, y1 * s, Math.max(0.5, r1 * s), p);
  }

  rect(x: number, y: number, w: number, h: number, c: number): void {
    const s = this.s;
    const xa = Math.ceil((x - 0.5) * s);
    const xb = Math.max(xa, Math.ceil((x + w - 0.5) * s) - 1);
    const ya = Math.ceil((y - 0.5) * s);
    const yb = Math.max(ya, Math.ceil((y + h - 0.5) * s) - 1);
    this.g.rect(xa, ya, xb - xa + 1, yb - ya + 1, c);
  }

  px(x: number, y: number, c: number): void {
    this.rect(x, y, 1, 1, c);
  }

  tri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: number): void {
    const s = this.s;
    this.g.tri(x0 * s, y0 * s, x1 * s, y1 * s, x2 * s, y2 * s, c);
  }

  line(x0: number, y0: number, x1: number, y1: number, c: number): void {
    const s = this.s;
    this.g.line(x0 * s, y0 * s, x1 * s, y1 * s, c);
    if (s >= 1.4) this.g.line(x0 * s, y0 * s + 1, x1 * s, y1 * s + 1, c);
    if (s >= 2.4) this.g.line(x0 * s + 1, y0 * s, x1 * s + 1, y1 * s, c);
  }

  over(fn: () => void): void {
    const prev = this.g.onlyFilled;
    this.g.onlyFilled = true;
    fn();
    this.g.onlyFilled = prev;
  }

  under(fn: () => void): void {
    const prev = this.g.onlyEmpty;
    this.g.onlyEmpty = true;
    fn();
    this.g.onlyEmpty = prev;
  }

  clipTo(pred: (x: number, y: number) => boolean, fn: () => void): void {
    const prev = this.g.clip;
    const s = this.s;
    this.g.clip = (x, y) => pred(x / s, y / s);
    fn();
    this.g.clip = prev;
  }

  /** Paint p over the filled pixels that satisfy pred. */
  tint(pred: (x: number, y: number) => boolean, p: Paint): void {
    this.over(() => this.clipTo(pred, () => this.ell(2, -10, 26, 26, p)));
  }
}

export const HEAD_TINT = 0.5;

type HeadFn = (h: HeadPainter) => void;

const MOUTH = col('#7a1f2e');
const TONGUE = col('#ff7f96');
const GOLD = ramp('#f2c230');
const RED = ramp('#d8262e');
const ORANGE = ramp('#f08a1c');
const YELLOW = ramp('#ffd22e');
const STEEL = ramp('#9aa4b8');
const DARKBILL = ramp('#4a4654');

function dome(h: HeadPainter, p: Paint, cx = 0, cy = -9, rx = 7.2, ry = 7.4): void {
  h.ell(cx, cy, rx, ry, p);
}

interface EyeOpts {
  x?: number;
  y?: number;
  r?: number;
  mood?: 'angry' | 'smug' | 'wide' | 'sleepy' | 'crazy' | 'plain';
  lid?: number;
  iris?: number;
  rim?: number;
}

function eye(h: HeadPainter, o: EyeOpts = {}): void {
  const x = o.x ?? 2.5;
  const y = o.y ?? -10.5;
  const r = o.r ?? 2.6;
  const ry = r * 1.12;
  const mood = o.mood ?? 'plain';
  h.ell(x, y, r + 0.9, ry + 0.9, o.rim ?? INK);
  h.ell(x, y, r, ry, o.iris ?? WHITE);
  const pr = (mood === 'crazy' ? 0.55 : mood === 'wide' ? 1.5 : 1.15) * (r / 2.6);
  const px = x + (mood === 'crazy' ? 0.3 : r * 0.38);
  const py = y + (mood === 'smug' ? 0.5 : mood === 'wide' ? -0.2 : 0);
  h.ell(px, py, pr, pr * 1.15, INK);
  if (mood === 'wide') h.px(Math.round(px - 0.5), Math.round(py - 1), WHITE);
  const lid = o.lid ?? INK;
  if (mood === 'angry') {
    const edge = (qx: number) => y - r * 0.95 + ((qx - (x - r - 1)) / (2 * r + 2)) * r * 1.15;
    h.over(() => h.clipTo((qx, qy) => qy < edge(qx), () => h.ell(x, y, r + 0.9, ry + 0.9, lid)));
    h.line(x - r - 1.5, edge(x - r - 1.5) - 0.5, x + r + 1, edge(x + r + 1), o.rim ?? INK);
  } else if (mood === 'smug' || mood === 'sleepy') {
    const cut = y + (mood === 'sleepy' ? 0.2 : -r * 0.3);
    h.over(() => h.clipTo((_qx, qy) => qy < cut, () => h.ell(x, y, r + 0.9, ry + 0.9, lid)));
    h.line(x - r - 0.5, cut, x + r + 0.5, cut, o.rim ?? INK);
  }
}

interface BillOpts {
  x?: number;
  y?: number;
  len?: number;
  r?: number;
  tilt?: number;
  open?: number;
}

/** Flat duck-style bill. */
function bill(h: HeadPainter, c: Ramp, o: BillOpts = {}): void {
  const x = o.x ?? 6;
  const y = o.y ?? -7.5;
  const len = o.len ?? 7.5;
  const r = o.r ?? 2;
  const tilt = o.tilt ?? -0.6;
  const open = Math.max(o.open ?? 0, h.open ? 2.6 : 0);
  if (open > 0) {
    h.tri(x - 1, y, x + len - 1, y + tilt + r, x + len - 2, y + r + open * 1.5, MOUTH);
    h.cap(x - 1, y + r + open * 0.5, r * 0.6, x + len - 2, y + r + open * 1.6, r * 0.5, [c[1], c[2], c[3], c[3]]);
    h.rect(x + 2, y + r, 3, 1, TONGUE);
  }
  h.cap(x, y, r, x + len, y + tilt, r * 0.8, c);
  if (open <= 0) h.line(x - 1, y + r * 0.7, x + len - 1, y + tilt + r * 0.6, c[3]);
  h.px(x + 2, y - 1, c[3]);
}

/** Pointed beak. droop moves the tip down. */
function cone(h: HeadPainter, c: Ramp, x: number, y: number, len: number, half: number, droop = 0): void {
  if (h.open) {
    h.tri(x - 1, y - 0.6, x + len * 0.8, y + droop - 0.4, x + len * 0.72, y + droop + half + 2.4, MOUTH);
    h.tri(x - 1, y - 0.6, x + len * 0.72, y + droop + half + 2.4, x - 1, y + half + 1.6, MOUTH);
    h.tri(x - 1, y + half + 0.2, x - 1, y + half + 2.2, x + len * 0.82, y + droop + half + 2.8, c[2]);
    h.tri(x, y - half, x, y - 0.2, x + len, y + droop - 0.8, c[1]);
    h.tri(x, y - half, x, y - half * 0.5, x + len, y + droop - 0.8, c[0]);
    h.rect(x + 1, y + half, 2, 1, TONGUE);
    return;
  }
  h.tri(x, y - half, x, y + half, x + len, y + droop, c[1]);
  h.tri(x, y - half, x, y - 0.2, x + len, y + droop, c[0]);
  h.tri(x, y + half, x, y + 0.6, x + len, y + droop + 0.4, c[2]);
  h.line(x - 1, y + 0.5, x + len - 2, y + droop + 0.3, c[3]);
}

/** Raptor beak with a down-turned tip. */
function hook(h: HeadPainter, c: Ramp, x: number, y: number, len: number, half: number, low: Ramp = c): void {
  const drop = h.open ? 2.8 : 0;
  if (h.open) {
    h.tri(x - 1, y, x + len * 0.62, y + half * 0.8, x + len * 0.5, y + half * 1.2 + drop, MOUTH);
    h.tri(x - 1, y, x + len * 0.5, y + half * 1.2 + drop, x - 1, y + half + drop * 0.6, MOUTH);
    h.rect(x + 1, y + half + 1, 2, 1, TONGUE);
  }
  h.cap(x, y + half * 0.9 + drop * 0.6, half * 0.55, x + len * 0.55, y + half * 1.1 + drop, half * 0.4, [low[2], low[2], low[3], low[3]]);
  h.cap(x, y, half, x + len * 0.7, y + 0.3, half * 0.8, c);
  h.tri(x + len * 0.55, y - half * 0.5, x + len, y + half * 0.4, x + len * 0.78, y + half * 2.1, c[1]);
  h.tri(x + len * 0.7, y + half * 0.6, x + len, y + half * 0.4, x + len * 0.78, y + half * 2.1, c[2]);
  if (!h.open) h.line(x - 1, y + half * 0.75, x + len * 0.62, y + half * 0.9, c[3]);
  h.px(x + 2, y - 1, c[3]);
}

function tufts(h: HeadPainter, c: number, list: [number, number, number, number][], w = 1.4): void {
  for (const [x, y, tx, ty] of list) {
    const nx = -(ty - y);
    const ny = tx - x;
    const n = Math.hypot(nx, ny) || 1;
    h.tri(x - (nx / n) * w, y - (ny / n) * w, x + (nx / n) * w, y + (ny / n) * w, tx, ty, c);
  }
}

type BaseId = (typeof HUMAN_HEAD_IDS)[number];
type SecretId = (typeof SECRET_HEAD_IDS)[number];

const HEADS = {
  mallard(h) {
    const green = h.sig('#1f9a50');
    dome(h, green);
    h.tint((_x, y) => y >= -3.4, ramp('#f6f6f2'));
    h.px(-2, -14, green[0]);
    h.px(-3, -12, green[0]);
    bill(h, YELLOW, { len: 8 });
    eye(h, { mood: 'smug', lid: green[2] });
  },
  goose(h) {
    const black = h.sig('#2a2732');
    dome(h, black, 0, -9, 6.8, 7.2);
    h.over(() => h.ell(0.5, -5.4, 4.6, 3.6, ramp('#f6f6f2')));
    bill(h, DARKBILL, { len: 7.5, r: 1.9, open: 2.2, y: -8.5 });
    for (const x of [8, 10, 12]) h.px(x, -6, WHITE);
    eye(h, { mood: 'angry', lid: black[1], rim: black[0], r: 2.4, y: -11 });
  },
  ostrich(h) {
    const skin = h.f('#e2b6a6');
    const fuzz = h.f('#f2efe8')[1];
    tufts(h, fuzz, [[-3, -14, -5, -18], [-1, -15, -1, -19.5], [1.5, -15, 3, -19], [-5, -12, -8, -14]]);
    dome(h, skin, 0, -9, 6, 6.2);
    bill(h, ramp('#e89a78'), { x: 5, y: -7, len: 7.5, r: 1.9, open: 1.2, tilt: 0 });
    eye(h, { mood: 'wide', r: 2.9, x: 2, y: -10.5 });
    h.line(0, -15, -1, -16.5, INK);
    h.line(2, -15.5, 2, -17, INK);
    h.line(4, -15, 5, -16.5, INK);
  },
  flamingo(h) {
    const pink = h.f('#ff7fa8');
    dome(h, pink, 0, -9, 6.2, 6.4);
    h.cap(5.5, -8.5, 2.3, 9.5, -7.5, 2.1, ramp('#ffe9ee'));
    h.cap(10, -7, 2, 10.2, -2.5, 0.9, ramp('#35303c'));
    h.line(5, -7, 9, -5.5, col('#c84a78'));
    eye(h, { mood: 'crazy', iris: col('#ffe14a'), r: 2.2, y: -10.5 });
  },
  penguin(h) {
    const black = h.f('#282632');
    const crest = col('#ffd22e');
    tufts(h, crest, [[-2, -13.5, -10, -15], [-2, -12, -10.5, -11], [-3, -11, -8, -8]], 1.2);
    dome(h, black);
    h.over(() => h.ell(3.5, -6.5, 4.6, 4.4, ramp('#f6f6f2')));
    h.line(-1, -14.5, 5, -13.5, crest);
    cone(h, ORANGE, 6.5, -7.5, 6, 2.1, 0.6);
    eye(h, { mood: 'angry', iris: col('#ff5a3a'), lid: black[1], rim: black[0], r: 2.3, y: -10.6 });
  },
  pelican(h) {
    const white = h.f('#f4f2ea');
    tufts(h, white[2], [[-5, -12, -9, -14], [-5.5, -10, -9.5, -9]]);
    dome(h, white, 0, -9.5, 6.4, 6.6);
    h.cap(7, -5, 3.6, 14.5, -5.2, 2.6, ramp('#f09a2a'));
    h.cap(5, -9, 1.6, 18, -7.4, 1.2, ramp('#ffd86a'));
    h.px(18, -6, ORANGE[2]);
    h.px(19, -6, ORANGE[2]);
    h.line(5, -7.4, 17, -6.2, ORANGE[3]);
    h.over(() => h.ell(3, -10.5, 3.6, 3.4, col('#ffe07a')));
    eye(h, { r: 1.9, x: 3, y: -10.5, mood: 'plain' });
  },
  peacock(h) {
    const blue = h.f('#1f5fd0');
    const teal = col('#3fe0c0');
    for (const [tx, ty] of [[-3, -22], [0.5, -23.5], [4, -22]] as const) {
      h.line(0.5, -15, tx, ty, blue[2]);
      h.ell(tx, ty - 0.5, 1.5, 1.5, teal);
    }
    dome(h, blue, 0, -9, 6.6, 7);
    h.over(() => {
      h.rect(0, -15, 5, 1, WHITE);
      h.rect(0, -7, 5, 1, WHITE);
    });
    cone(h, ramp('#cfc6b4'), 6, -8, 5.5, 1.8, 0.8);
    eye(h, { mood: 'smug', lid: blue[1], r: 2.3, y: -11 });
  },
  emu(h) {
    const shag = h.f('#6a5a48');
    const skinB = h.f('#6f9ec8');
    tufts(h, shag[2], [
      [-4, -14, -8, -19], [-1, -15.5, -3, -21], [2, -15.5, 2, -20.5], [4.5, -14, 7, -18],
      [-6, -11, -10.5, -12], [-6, -7, -10, -5], [-4, -4, -7, -1],
    ], 1.6);
    dome(h, shag, 0, -9, 6.4, 6.8);
    h.over(() => h.ell(3.6, -9.5, 4.2, 4.6, skinB));
    cone(h, DARKBILL, 6, -7.5, 6.5, 2.3, 0.4);
    eye(h, { mood: 'crazy', iris: col('#ff9a2a'), r: 2.7, x: 2.8, y: -10.8 });
  },
  eagle(h) {
    const white = h.f('#f6f4ee');
    const brow = h.f('#5a3a26')[1];
    tufts(h, white[2], [[-5, -12, -9.5, -13], [-6, -8.5, -10.5, -7.5], [-5, -5, -9, -2.5], [-3, -3, -5, 0.5]]);
    dome(h, white, 0, -9, 6.8, 7.2);
    hook(h, YELLOW, 5.5, -8.6, 8.5, 2.5);
    eye(h, { mood: 'angry', iris: col('#ffd22e'), lid: brow, r: 2.4, x: 2.2, y: -11 });
  },
  owl(h) {
    const brown = h.f('#8a5a30');
    const disc = h.f('#e2c08a');
    h.tri(-7.5, -12, -3, -15.5, -10.5, -18, brown[1]);
    h.tri(3.5, -15.5, 8, -12, 11, -18, brown[1]);
    h.tri(-7, -13.5, -5, -15, -9, -16.5, brown[2]);
    dome(h, brown, 0.3, -9, 8, 7.4);
    h.over(() => h.ell(1.6, -8.6, 7, 6.3, brown[3]));
    h.over(() => h.ell(1.6, -8.6, 6.2, 5.5, disc));
    eye(h, { x: -1.4, y: -9.8, r: 2.3, iris: col('#ffd22e'), mood: 'wide' });
    eye(h, { x: 5.2, y: -9.8, r: 2.1, iris: col('#ffd22e'), mood: 'wide' });
    h.line(-5, -14.5, 1.5, -12.6, brown[3]);
    h.line(8, -14.5, 3, -12.6, brown[3]);
    h.tri(0.4, -8.4, 4.8, -8.4, 3.2, -3, ORANGE[1]);
    h.tri(0.4, -8.4, 2.6, -8.4, 3.2, -3, ORANGE[0]);
    h.rect(3, -4, 1, 2, ORANGE[3]);
    h.px(2, -3, ORANGE[3]);
    h.over(() => { for (const [x, y] of [[-5, -6], [-3, -4.4], [7, -6], [5.4, -4.4], [-6, -9]]) h.px(x, y, disc[2]); });
    for (const [x, y] of [[-4, -4], [-1, -3], [3, -3], [6, -4.5]]) h.px(x, y, brown[2]);
  },
  rooster(h) {
    const cream = h.f('#f4ecdc');
    for (const [x, y, r] of [[-2.5, -16.5, 2.4], [1, -18, 2.6], [4.4, -16.2, 2.2]] as const) h.ell(x, y, r, r, RED);
    h.ell(6.2, -2.6, 1.9, 3, RED);
    dome(h, cream, 0, -9, 6.6, 7);
    h.over(() => h.ell(3.4, -9.6, 4, 3.6, RED[1]));
    cone(h, YELLOW, 6, -8, 6, 2, 0.8);
    eye(h, { mood: 'crazy', r: 2.5, x: 2.6, y: -10.6 });
  },
  toucan(h) {
    const black = h.f('#2a2732');
    dome(h, black);
    h.over(() => h.ell(3, -4.6, 5.4, 3.8, ramp('#fff1b8')));
    h.ell(11.5, -8.2, 8.4, 4.3, ORANGE);
    h.over(() => {
      h.clipTo((x) => x >= 5.5, () => {
        h.ell(11.5, -6.4, 8.4, 2.4, YELLOW[1]);
        h.rect(17, -13, 4, 10, INK);
        h.rect(6, -13, 1, 10, RED[1]);
        h.line(7, -7.6, 18, -6.8, ORANGE[3]);
      });
    });
    h.px(8, -11, WHITE);
    h.px(9, -11, WHITE);
    eye(h, { rim: col('#3fb0ff'), r: 2.2, x: 2, y: -11, mood: 'plain' });
  },
  puffin(h) {
    const black = h.f('#282632');
    dome(h, ramp('#f6f6f2'));
    h.tint((x, y) => y <= -12.6 + Math.max(0, x) * 0.12 || x <= -3.4, black);
    h.tri(5.5, -12, 5.5, -3.6, 14, -6.4, ORANGE[1]);
    h.over(() => {
      h.clipTo((x) => x >= 5, () => {
        h.rect(5, -13, 2, 10, col('#5a6a8a'));
        h.rect(7, -13, 1, 10, YELLOW[1]);
        h.rect(10, -13, 1, 10, RED[1]);
        h.line(5, -6.6, 13, -6, ORANGE[3]);
      });
    });
    h.tri(1, -13.2, 4.4, -12.2, 2.4, -15.4, INK);
    eye(h, { r: 1.9, x: 2.6, y: -10.2, mood: 'sleepy', lid: col('#f6f6f2') });
    h.line(0, -8, -2, -7, col('#b8b8c4'));
  },
  pigeon(h) {
    const gray = h.f('#8a93a8');
    dome(h, gray, 0, -9, 6.6, 7);
    h.tint((_x, y) => y >= -5.4, h.f('#3fae7a'));
    h.tint((_x, y) => y >= -3.4, h.f('#9a5ad0'));
    cone(h, DARKBILL, 6, -8, 5.5, 1.6, 1);
    h.ell(6.6, -9.4, 1.5, 1.2, WHITE);
    eye(h, { mood: 'crazy', iris: col('#ff8a2a'), r: 2.6, x: 2.4, y: -10.8 });
  },
  swan(h) {
    const white = h.f('#f6f6f2');
    dome(h, white, 0, -9, 6.2, 6.4);
    h.tri(2.5, -11.5, 6.5, -10.5, 6, -6.5, INK);
    h.ell(6.4, -11, 1.9, 1.9, ramp('#35303c'));
    bill(h, ORANGE, { x: 6.4, y: -8, len: 7, r: 1.8, tilt: 0.6 });
    h.px(13, -7, INK);
    h.px(14, -7, INK);
    eye(h, { mood: 'smug', lid: white[1], r: 2, x: 1.8, y: -11 });
  },
  crow(h) {
    const black = h.f('#2c2a3a');
    tufts(h, black[1], [[-1, -3, -3, 1], [2, -2.4, 1.5, 2], [4.5, -3, 5.5, 0.6], [-5, -12, -9, -13.5]]);
    dome(h, black);
    h.cap(5, -8.6, 2.8, 13.5, -6.8, 0.9, DARKBILL);
    h.line(5, -7.2, 12, -6.2, INK);
    h.rect(6, -11, 3, 1, DARKBILL[0]);
    h.px(-3, -14, col('#6a5ad0'));
    h.px(-4, -12, col('#6a5ad0'));
    eye(h, { mood: 'angry', iris: col('#cfe6ff'), lid: black[1], rim: black[0], r: 2.3, x: 2.2, y: -11 });
  },

  kiwi(h) {
    const brown = h.f('#7a5230');
    tufts(h, brown[2], [
      [-5, -13, -9, -16], [-2, -15.5, -4, -19.5], [2, -15.5, 3, -19], [-6.5, -9, -10.5, -9],
      [-5.5, -5, -9, -2.5], [-2, -2.5, -3.5, 1],
    ], 1.7);
    dome(h, brown, 0, -9, 7, 7.2);
    h.cap(5.5, -7.6, 1.5, 21, -2.4, 0.6, ramp('#ecd9b0'));
    h.line(5, -9.4, 9, -11.6, INK);
    h.line(5, -8.6, 9.5, -9.6, INK);
    eye(h, { r: 1.9, x: 2.4, y: -10.8, mood: 'wide' });
    h.px(-2, -13, brown[0]);
  },
  dodo(h) {
    const gray = h.f('#8a96a8');
    tufts(h, ramp('#f2efe8')[1], [[-5, -12, -9.5, -14.5], [-5.5, -9.5, -10, -10.5], [-5, -7, -9, -5.5]], 1.5);
    dome(h, gray, 0, -9, 6.8, 7.2);
    h.over(() => h.ell(4.4, -9, 4, 5.4, h.f('#dfe4ea')));
    h.cap(6, -8.4, 2.6, 12, -7.8, 2.3, ramp('#d6cf8e'));
    h.ell(13.6, -7, 3.3, 3.5, ramp('#8a8450'));
    h.tri(12.6, -4.4, 16.4, -5.6, 14.4, -1.4, ramp('#8a8450')[2]);
    h.line(5.5, -6.4, 12.5, -5.4, INK);
    h.px(8, -10, INK);
    eye(h, { mood: 'wide', r: 2.3, x: 2.4, y: -11.4 });
  },
  turkey(h) {
    const skinB = h.f('#7ab4dc');
    h.ell(4.4, -2.6, 3.2, 3.6, RED);
    dome(h, skinB, 0, -9, 6.2, 6.6);
    h.tint((_x, y) => y >= -5.6, RED);
    cone(h, YELLOW, 6, -8, 5, 1.8, 1);
    h.cap(6.4, -11.4, 1.5, 9.6, -4.4, 1.1, RED);
    for (const [x, y] of [[-3, -5], [-1, -4], [1, -3], [-4, -8]]) h.px(x, y, RED[0]);
    tufts(h, INK, [[-1, -15.4, -2, -18], [1.5, -15.4, 2, -18.2]], 0.5);
    eye(h, { mood: 'crazy', r: 2.4, x: 2, y: -10.8 });
  },
  vulture(h) {
    const skinP = h.f('#e58c8c');
    const ruff = ramp('#f4f0e6');
    for (const [x, y] of [[-5, -1.5], [-1, -0.5], [3.5, -0.8], [6.5, -2.2]]) h.ell(x, y, 3, 2.8, ruff);
    dome(h, skinP, 0, -9.5, 6, 6.2);
    for (const [x, y] of [[-3, -13], [-4, -9], [-2, -6], [0, -15]]) h.px(x, y, skinP[2]);
    tufts(h, INK, [[-2, -15, -3.5, -17.5], [0.5, -15.4, 0.5, -18], [-4, -13.5, -6.5, -15]], 0.5);
    hook(h, ramp('#e8e0c8'), 5, -8.8, 8, 2.2, DARKBILL);
    h.tri(11, -9.6, 13, -8.4, 11.4, -4.4, DARKBILL[1]);
    eye(h, { mood: 'angry', lid: skinP[2], iris: col('#ffe9a0'), r: 2.2, x: 2, y: -11 });
  },
  chick(h) {
    const yellow = h.f('#ffe04a');
    h.line(0, -17, -2.5, -21, yellow[2]);
    h.line(0.5, -17, 0.5, -22, yellow[2]);
    h.line(1, -17, 3.5, -21, yellow[2]);
    dome(h, yellow, 0, -9, 8, 8);
    cone(h, ORANGE, 7, -7.6, 4, 1.7, 0.2);
    h.ell(3, -10.4, 2.7, 3.1, INK);
    h.rect(2, -13, 2, 2, WHITE);
    h.px(4, -9, WHITE);
    h.rect(3, -6, 3, 1, col('#ff9ab0'));
  },
  rubberduck(h) {
    const yellow = h.f('#ffd82a');
    dome(h, yellow, 0, -9, 7.4, 7.4);
    h.rect(1, -15, 3, 1, WHITE);
    h.px(4, -14, WHITE);
    h.px(-4, -4, yellow[2]);
    bill(h, ramp('#f2541c'), { len: 6, r: 2.3, tilt: -1.2, y: -7 });
    h.ell(2.6, -10.8, 1.6, 2.3, INK);
    h.px(2, -12, WHITE);
  },
  phoenix(h) {
    const red = h.f('#e8401c');
    const flame = [col('#fff2a0'), col('#ffc02a'), col('#ff7a1a')];
    tufts(h, flame[2], [[-4, -13, -10, -20], [-1, -15, -4, -25], [2.5, -15, 3, -23], [-6, -9, -12.5, -12]], 2.2);
    tufts(h, flame[1], [[-3, -14, -7, -19], [0, -15.5, -1.5, -22], [3, -15, 4.5, -20], [-5.5, -10, -10, -12.5]], 1.5);
    tufts(h, flame[0], [[-1, -15, -2, -19], [2, -15, 2.5, -18]], 0.9);
    dome(h, red, 0, -9, 6.6, 7);
    h.over(() => h.tri(-2, -4, 4, -6.5, 3, -2.5, flame[1]));
    hook(h, GOLD, 5.5, -8.6, 8, 2.3);
    eye(h, { mood: 'angry', iris: col('#fff2a0'), lid: red[2], r: 2.4, x: 2.2, y: -11 });
  },
  robobird(h) {
    h.rect(0, -21, 1, 4, STEEL[2]);
    h.ell(0, -22, 1.6, 1.6, RED);
    h.rect(-2, -2, 5, 2, STEEL[3]);
    h.rect(-7, -16, 14, 14, STEEL[1]);
    h.rect(-6, -17, 12, 1, STEEL[1]);
    h.rect(-7, -16, 14, 1, STEEL[0]);
    h.rect(6, -15, 1, 12, STEEL[0]);
    h.rect(-7, -15, 2, 12, STEEL[2]);
    h.rect(-7, -3, 14, 1, STEEL[2]);
    for (const y of [-12, -10, -8]) h.rect(-6, y, 3, 1, STEEL[3]);
    h.tri(6.5, -11, 6.5, -4.5, 15, -6.8, STEEL[1]);
    h.tri(6.5, -11, 6.5, -8.5, 15, -6.8, STEEL[0]);
    h.line(6.5, -7, 13, -6.4, INK);
    h.ell(7.2, -5, 1.3, 1.3, STEEL[3]);
    h.px(9, -9, STEEL[3]);
    h.ell(2.4, -10.6, 3.5, 3.5, INK);
    h.ell(2.4, -10.6, 2.4, 2.4, RED);
    h.px(2, -12, WHITE);
    h.px(3, -10, col('#ffb0a0'));
    for (const [x, y] of [[-5, -4], [5, -4], [-5, -15]]) h.px(x, y, STEEL[3]);
  },
  shoebill(h) {
    const gray = h.f('#7a8a9a');
    const horn = ramp('#cdb98c');
    tufts(h, gray[2], [[-5, -12.5, -9, -15.5], [-5.5, -10.5, -9.5, -11.5]], 1.2);
    dome(h, gray, 0, -9.5, 6.6, 6.8);
    h.ell(10.6, -6.4, 7.6, 4.8, horn);
    h.over(() => {
      h.clipTo((x) => x >= 5, () => {
        h.line(5, -4.6, 9, -3.6, INK);
        h.line(9, -3.6, 16, -5.4, INK);
        for (const [x, y] of [[9, -9], [12, -8], [14, -6], [8, -6]]) h.px(x, y, horn[2]);
      });
    });
    h.tri(16, -7.6, 19, -6.2, 17.4, -2.2, horn[2]);
    h.px(8, -9, INK);
    eye(h, { mood: 'angry', iris: col('#f2ee9a'), lid: gray[2], r: 2.3, x: 2.2, y: -11.4 });
  },
  cassowary(h) {
    const blue = h.f('#2a6ad8');
    const horn = ramp('#8a7458');
    h.ell(1, -17.4, 3.4, 5.4, horn);
    h.cap(2.6, -2.4, 1.3, 3.2, 2.6, 1.1, RED);
    h.cap(5, -2.8, 1.2, 6, 1.6, 1, RED);
    dome(h, blue, 0, -9, 6.2, 6.6);
    h.tint((x, y) => x <= -3 && y >= -8, h.f('#d83a4a'));
    cone(h, DARKBILL, 6, -8, 6.5, 2, 0.6);
    eye(h, { mood: 'angry', iris: col('#ffb02a'), lid: blue[2], r: 2.3, x: 2.2, y: -10.8 });
  },
  hummingbird(h) {
    const green = h.f('#1fb86a');
    dome(h, green, 0, -9, 6.2, 6.6);
    h.tint((x, y) => y >= -6.4 && x >= -3, h.f('#e83aa8'));
    h.line(6, -9, 20, -9.4, INK);
    h.rect(6, -10, 2, 2, INK);
    h.px(-2, -13, green[0]);
    h.px(-3, -11, green[0]);
    h.ell(2.8, -10.6, 2.1, 2.4, INK);
    h.px(2, -12, WHITE);
    h.px(3, -12, WHITE);
  },
  pirateparrot(h) {
    const red = h.f('#d8262e');
    tufts(h, h.team.primary[2], [[-6, -14, -11, -13], [-6, -13, -10, -17]], 1.5);
    dome(h, red);
    h.over(() => h.ell(3.4, -9.4, 4.4, 4.2, ramp('#f6f2e8')));
    h.tint((x, y) => y <= -13 + Math.max(0, x) * 0.15, h.team.primary);
    for (const [x, y] of [[-3, -15], [1, -15], [-1, -14], [4, -14]]) h.px(x, y, WHITE);
    hook(h, ramp('#f2e8cc'), 5.6, -8.4, 7.5, 2.7, DARKBILL);
    eye(h, { mood: 'angry', lid: red[2], r: 2.1, x: 0.6, y: -10.2 });
    h.over(() => h.line(-7, -14, 7, -11.6, INK));
    h.ell(5.6, -11.2, 1.9, 2.2, INK);
    h.px(5, -12, col('#5a5668'));
    h.ell(-5, -4.4, 1.4, 1.4, GOLD[1]);
    h.px(-5, -4, red[2]);
  },
  kingduck(h) {
    const white = h.f('#f6f6f2');
    dome(h, white);
    bill(h, ORANGE, { len: 8 });
    eye(h, { mood: 'smug', lid: white[1] });
    h.rect(-5, -18, 11, 3, GOLD[1]);
    h.rect(-5, -18, 11, 1, GOLD[0]);
    h.rect(-5, -15, 11, 1, GOLD[2]);
    for (const x of [-4.5, 0.5, 5.5]) {
      h.tri(x - 2, -18, x + 2, -18, x, -23.5, GOLD[1]);
      h.tri(x - 2, -18, x, -18, x, -23.5, GOLD[0]);
      h.ell(x, -24, 1, 1, RED[1]);
    }
    h.rect(-3, -17, 2, 2, RED[1]);
    h.rect(1, -17, 2, 2, col('#3f8cff'));
    h.rect(4, -17, 1, 2, col('#3fe07a'));
  },
  bonebird(h) {
    const bone = h.f('#ece6d0');
    dome(h, bone, 0, -9.4, 6.4, 6.6);
    h.tri(5, -12, 5, -5.4, 16, -6.4, bone[1]);
    h.tri(5, -12, 5, -9, 16, -6.4, bone[0]);
    h.tri(4, -4.6, 12, -4.2, 4, -2.6, bone[2]);
    h.line(5, -5.4, 14, -5.6, INK);
    for (const x of [7, 9, 11]) h.px(x, -5, WHITE);
    h.ell(8.4, -9, 1.2, 0.9, INK);
    h.ell(2, -10.4, 3, 3.3, INK);
    h.px(2, -10, RED[0]);
    h.px(3, -10, RED[1]);
    for (const [x, y] of [[-3, -15], [-2, -14], [-2, -13], [-1, -12], [11, -8], [12, -7]]) h.px(x, y, bone[3]);
    h.rect(-4, -5, 2, 3, bone[2]);
  },
  dinobird(h) {
    const green = h.f('#4fae3a');
    const belly = h.f('#d8e88a');
    tufts(h, RED[1], [[-3, -14, -8, -20], [0, -15.5, -2, -22], [-5.5, -11, -11, -14]], 1.8);
    tufts(h, col('#3f8cff'), [[-1.5, -15, -5, -20.5], [2.5, -15, 2.5, -20], [-5.5, -9, -10.5, -9.5]], 1.2);
    dome(h, green, 0, -9.5, 6.4, 6.6);
    h.cap(4, -5.4, 2.4, 13, -4.2, 1.5, belly);
    h.cap(4, -9, 3.4, 14, -7.6, 2.2, green);
    h.line(4, -5.8, 15, -5.4, INK);
    for (const x of [6, 8, 10, 12, 14]) h.px(x, -5, WHITE);
    for (const x of [7, 9, 11]) h.px(x, -6, WHITE);
    h.px(13, -9, green[3]);
    eye(h, { mood: 'angry', iris: col('#ffe14a'), lid: green[2], r: 2.2, x: 2, y: -11.4 });
    h.rect(2, -12, 1, 3, INK);
  },
  decoy(h) {
    const wood = h.f('#9a6a3a');
    const paint = h.f('#3f7a4a');
    dome(h, wood);
    h.tint((_x, y) => y <= -5, paint);
    h.tint((_x, y) => y > -5 && y <= -4, ramp('#f2efe8'));
    for (const [x, y] of [[-4, -13], [-3, -13], [-5, -9], [1, -15], [2, -15], [-1, -7], [4, -6]]) h.px(x, y, wood[1]);
    h.over(() => {
      h.line(-7, -3, 7, -2.4, wood[3]);
      h.line(-6, -11, -2, -10.4, paint[2]);
    });
    h.cap(6, -7.5, 2, 13.5, -7.5, 1.7, ramp('#c8a23a'));
    h.line(5, -6.2, 13, -6.2, wood[3]);
    h.line(8, -9, 12, -8.6, ramp('#c8a23a')[2]);
    h.ell(2.6, -10.6, 2, 2, WHITE);
    h.ell(2.6, -10.6, 1.1, 1.1, INK);
  },
} as Record<BaseId | SecretId, HeadFn>;

HEADS.man = (h) => {
  const sk = h.f('#f2c9a4');
  const hair = h.f('#e8c458');
  h.ell(-5.5, -8, 3.4, 6.4, hair);
  h.ell(-0.5, -16.6, 7.4, 3.6, hair);
  h.ell(0, -10.5, 7.4, 8, sk);
  h.ell(2.2, -6, 5.3, 5.5, sk);
  h.tint((x, y) => y <= -14.4 + Math.max(0, x - 2) * 0.5 || (x <= -3 && y <= -3), hair);
  h.over(() => {
    h.line(-6, -15, 3, -17.4, hair[0]);
    h.line(-7, -11, -4, -5, hair[2]);
    h.line(1, -15, 6, -13.6, hair[2]);
  });
  h.ell(-2.2, -9, 1.4, 2, sk[2]);
  h.rect(1, -12, 3, 2, WHITE);
  h.rect(3, -12, 1, 2, INK);
  h.rect(6, -12, 2, 2, WHITE);
  h.rect(7, -12, 1, 2, INK);
  h.rect(0, -13, 4, 1, hair[3]);
  h.rect(6, -13, 2, 1, hair[3]);
  h.rect(5, -10, 1, 3, sk[2]);
  h.rect(5, -8, 2, 1, sk[3]);
  const stache = h.f('#a8782a');
  h.rect(2, -7, 6, 2, stache[1]);
  h.rect(2, -5, 1, 1, stache[2]);
  h.rect(7, -5, 1, 1, stache[2]);
  if (h.open) h.rect(3, -4, 4, 3, MOUTH);
  else h.rect(3, -4, 4, 1, MOUTH);
};

export type TailKind = 'none' | 'stub' | 'tuft' | 'fan' | 'sickle' | 'long' | 'flame';

export interface SpeciesBody {
  /** Natural plumage of the body and the wings. */
  plum: string;
  wing?: string;
  neckCol?: string;
  leg: string;
  /** Multipliers on top of the height and weight ratings. */
  legLen: number;
  legThick: number;
  /** Extra neck length in px and how far the neck bows backward (fraction of its length). */
  neck: number;
  curve: number;
  round: number;
  pear: number;
  chest: number;
  tail: TailKind;
  tailCol?: string;
  tailSize: number;
  headK: number;
  foot: number;
  feet: 'sneaker' | 'bare';
  /** Human limbs: arms with hands, legs with tube socks. */
  human: boolean;
}

const DEF_BODY: SpeciesBody = {
  plum: '#a08a70', leg: '#f08a1c', legLen: 1, legThick: 1, neck: 1, curve: 0, round: 1, pear: 1,
  chest: 1, tail: 'tuft', tailSize: 1, headK: 1, foot: 1, feet: 'sneaker', human: false,
};

function body(o: Partial<SpeciesBody>): SpeciesBody {
  return { ...DEF_BODY, ...o };
}

const BODIES: Record<BaseId | SecretId, SpeciesBody> = {
  mallard: body({ plum: '#a48c70', wing: '#3a62c0', tailCol: '#2b2733' }),
  goose: body({ plum: '#917b5e', wing: '#5e4e3c', neckCol: '#2a2732', leg: '#45414e', neck: 8, curve: 0.22, tailCol: '#f2efe8', foot: 1.15 }),
  ostrich: body({ plum: '#2c2832', wing: '#f2efe8', neckCol: '#e2b6a6', leg: '#e2b6a6', legLen: 1.36, legThick: 1.15, neck: 12, curve: 0.1, round: 1.08, tailCol: '#f2efe8', tailSize: 1.3, headK: 0.86, foot: 1.2 }),
  flamingo: body({ plum: '#ff7fa8', wing: '#e8457a', leg: '#ff9ab8', legLen: 1.42, legThick: 0.8, neck: 12, curve: 0.42, round: 0.92, headK: 0.88 }),
  penguin: body({ plum: '#282632', leg: '#f08a1c', legLen: 0.6, round: 1.24, pear: 1.2, tail: 'stub', foot: 1.1 }),
  pelican: body({ plum: '#f4f2ea', wing: '#45414e', leg: '#f08a1c', legLen: 0.86, neck: 4, curve: 0.3, round: 1.12, foot: 1.2 }),
  peacock: body({ plum: '#1f5fd0', wing: '#9a7440', leg: '#a89a84', neck: 5, curve: 0.15, tail: 'fan', tailCol: '#1f9a6a', tailSize: 1 }),
  emu: body({ plum: '#6a5a48', neckCol: '#6f9ec8', leg: '#6e6876', legLen: 1.3, legThick: 1.2, neck: 10, curve: 0.12, round: 1.1, headK: 0.9, foot: 1.2 }),
  eagle: body({ plum: '#4c3222', leg: '#ffd22e', chest: 1.22, tailCol: '#f6f4ee', tailSize: 1.2 }),
  owl: body({ plum: '#8a5a30', wing: '#6a4424', leg: '#e2c08a', legLen: 0.8, round: 1.16, neck: 0 }),
  rooster: body({ plum: '#f4ecdc', wing: '#c8581c', leg: '#ffd22e', tail: 'sickle', tailCol: '#1f6a4a', tailSize: 1.1 }),
  toucan: body({ plum: '#2a2732', leg: '#5a8ab8', tail: 'long', tailCol: '#2a2732' }),
  puffin: body({ plum: '#282632', leg: '#f08a1c', legLen: 0.6, round: 1.2, pear: 1.12, tail: 'stub' }),
  pigeon: body({ plum: '#8a93a8', wing: '#5c6480', leg: '#e0506a', round: 1.06 }),
  swan: body({ plum: '#f6f6f2', leg: '#45414e', neck: 12, curve: 0.5, foot: 1.15 }),
  crow: body({ plum: '#2c2a3a', leg: '#35303c' }),
  kiwi: body({ plum: '#7a5230', leg: '#d0aa80', legLen: 0.55, legThick: 1.2, round: 1.3, pear: 1.25, tail: 'none', neck: 0, foot: 1.2 }),
  dodo: body({ plum: '#8a96a8', wing: '#6a768a', leg: '#e6c040', legLen: 0.76, legThick: 1.2, round: 1.3, pear: 1.16, tailCol: '#f2efe8', neck: 2, foot: 1.2 }),
  turkey: body({ plum: '#5c3c24', neckCol: '#d85a6a', leg: '#d09a9a', round: 1.16, neck: 4, curve: 0.2, tail: 'fan', tailCol: '#7a4a26', tailSize: 0.66 }),
  vulture: body({ plum: '#3c323a', neckCol: '#e58c8c', leg: '#cfc6b4', neck: 5, curve: 0.4, tailSize: 1.2 }),
  chick: body({ feet: 'bare', plum: '#ffe04a', leg: '#f08a1c', legLen: 0.5, round: 1.3, pear: 1.2, tail: 'stub', headK: 1.14, neck: 0 }),
  rubberduck: body({ feet: 'bare', plum: '#ffd82a', leg: '#f2541c', legLen: 0.5, round: 1.3, pear: 1.14, neck: 0 }),
  phoenix: body({ plum: '#e8401c', wing: '#ffb020', leg: '#f2c230', tail: 'flame', tailSize: 1.2 }),
  robobird: body({ plum: '#9aa4b8', wing: '#5c667c', leg: '#6a7488', tail: 'stub', legThick: 1.2 }),
  shoebill: body({ plum: '#7a8a9a', wing: '#5a6a7a', leg: '#4c4c5a', legLen: 1.24, neck: 5, curve: 0.2 }),
  cassowary: body({ plum: '#24222c', neckCol: '#2a6ad8', leg: '#7c7c72', legLen: 1.26, legThick: 1.3, neck: 8, curve: 0.1, round: 1.1, foot: 1.25 }),
  hummingbird: body({ plum: '#1fb86a', wing: '#2a6a5a', leg: '#4c4c5a', legLen: 0.6, legThick: 0.8, round: 0.9, tail: 'stub', headK: 0.95 }),
  pirateparrot: body({ plum: '#d8262e', wing: '#2456c8', leg: '#6e6876', tail: 'long', tailCol: '#2456c8', tailSize: 1.2 }),
  kingduck: body({ plum: '#f6f6f2', leg: '#f08a1c' }),
  bonebird: body({ feet: 'bare', plum: '#ece6d0', wing: '#cfc8b0', leg: '#d8d0b8', round: 0.86, tail: 'none', legThick: 0.9 }),
  dinobird: body({ plum: '#4fae3a', wing: '#d8262e', leg: '#c8a040', tail: 'long', tailCol: '#3f8f30', tailSize: 1.3, legThick: 1.25, foot: 1.2 }),
  decoy: body({ feet: 'bare', plum: '#9a6a3a', wing: '#6e4a28', leg: '#5a3a20', round: 1.16, tail: 'stub' }),
  man: body({ human: true, plum: '#f2c9a4', leg: '#f2c9a4', legLen: 1.1, legThick: 1.9, round: 0.9, tail: 'none', neck: 0.5 }),
};

const LABELS: Record<BaseId | SecretId, string> = {
  mallard: 'MALLARD', goose: 'CANADA GOOSE', ostrich: 'OSTRICH', flamingo: 'FLAMINGO', penguin: 'PENGUIN',
  pelican: 'PELICAN', peacock: 'PEACOCK', emu: 'EMU', eagle: 'BALD EAGLE', owl: 'OWL', rooster: 'ROOSTER',
  toucan: 'TOUCAN', puffin: 'PUFFIN', pigeon: 'PIGEON', swan: 'SWAN', crow: 'CROW', kiwi: 'KIWI',
  dodo: 'DODO', turkey: 'TURKEY', vulture: 'VULTURE', chick: 'GIANT CHICK', rubberduck: 'RUBBER DUCK',
  phoenix: 'PHOENIX', robobird: 'ROBOBIRD', shoebill: 'SHOEBILL', cassowary: 'CASSOWARY',
  hummingbird: 'HUMMINGBIRD', pirateparrot: 'PIRATE PARROT', kingduck: 'KING DUCK', bonebird: 'BONE BIRD',
  dinobird: 'DINO BIRD', decoy: 'DECOY', man: 'MAN',
};

export interface HeadEntry {
  id: string;
  label: string;
  kind: 'human' | 'mascot';
  secret: boolean;
  draw: HeadFn;
  body: SpeciesBody;
}

export const HEAD_CATALOG: HeadEntry[] = [
  ...HUMAN_HEAD_IDS.map((id) => ({ id, label: LABELS[id], kind: 'human' as const, secret: false, draw: HEADS[id], body: BODIES[id] })),
  ...SECRET_HEAD_IDS.map((id) => ({ id, label: LABELS[id], kind: 'mascot' as const, secret: true, draw: HEADS[id], body: BODIES[id] })),
];

const BY_ID = new Map(HEAD_CATALOG.map((e) => [e.id, e]));
export const DEFAULT_HEAD_ID = 'mallard';

export function headEntry(id: string): HeadEntry {
  return BY_ID.get(id) ?? (BY_ID.get(DEFAULT_HEAD_ID) as HeadEntry);
}

export const HEAD_GRID = { span: 50, up: 34, down: 12 };

/** Paint a head without its outline into a new grid. */
export function paintHead(id: string, tone: number, team: TeamRamps, scale: number, open = false): Grid {
  const half = Math.ceil(HEAD_GRID.span * scale * 0.5) + 2;
  const up = Math.ceil(HEAD_GRID.up * scale) + 2;
  const down = Math.ceil(HEAD_GRID.down * scale) + 2;
  const g = new Grid(half * 2 + 1, up + down + 1, half, up);
  headEntry(id).draw(new HeadPainter(g, scale, tone, team, open));
  return g;
}
