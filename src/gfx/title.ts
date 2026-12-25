import type { Ctx2D, Surface } from './canvas';
import { drawText, textBitmap, type Bitmap } from './font';
import { PixelBuffer, blit, ramp, rgb, type Point, type Rgb } from './pixels';

const INK = rgb('#0b0814');

export const TITLE = {
  top: { text: 'TECHNICAL', scale: 4, arc: 9 },
  bottom: { text: 'FOWL', scale: 4, x: 72, y: 57 },
  extrude: 6,
  pad: 7,
  glintPeriod: 3.4,
  glintSpeed: 280,
  size: { w: 290, h: 116 },
  credits: ['PUBLISHED BY STEADY STATE SYSTEMS', 'DEVELOPED BY UNLICENSED WATERFOWL'],
  creditLine: 11,
} as const;

const FACES = {
  hot: ['#fff6c8', '#ffe470', '#ffc83a', '#ff9d24', '#f26a1c', '#d8401e'].map(rgb),
  cold: ['#ffffff', '#f4f8ff', '#d4e4ff', '#a4c4f8', '#7098e8', '#4a6cd0'].map(rgb),
  ball: ['#ffb870', '#ff9038', '#ee6c1e', '#c44a14', '#8c2e0c'].map(rgb),
  beak: ['#ffd060', '#ffa82a', '#f07a18', '#b84c10'].map(rgb),
  plume: ['#ffffff', '#f2f4ff', '#d4daf4', '#a4acd4'].map(rgb),
  steel: ['#fffbe0', '#ffe070', '#f0b030', '#b87018', '#784010'].map(rgb),
};

const surfaces = new Map<string, Surface>();
function cached(key: string, build: () => PixelBuffer): Surface {
  let s = surfaces.get(key);
  if (!s) {
    s = build().toSurface();
    surfaces.set(key, s);
  }
  return s;
}

/** Position of the "O" of FOWL, which a basketball replaces. */
const BALL = { x: TITLE.bottom.x + 32 + 14, y: TITLE.bottom.y + 18, r: 17 };

/** All letters of the title on one bitmap. */
function lettering(): Bitmap {
  const { w, h } = TITLE.size;
  const map: Bitmap = Array.from({ length: h }, () => new Array<boolean>(w).fill(false));
  const top = textBitmap(TITLE.top.text, 'big', TITLE.top.scale);
  const tw = top[0].length;
  const left = Math.floor((w - tw) / 2);
  top.forEach((row, y) =>
    row.forEach((on, x) => {
      const lift = Math.round(((x - tw / 2) / (tw / 2)) ** 2 * TITLE.top.arc);
      if (on) map[y + TITLE.pad + TITLE.top.arc - lift][left + x] = true;
    }),
  );
  textBitmap(TITLE.bottom.text, 'big', TITLE.bottom.scale).forEach((row, y) =>
    row.forEach((on, x) => {
      const isBall = x >= 32 && x < 62;
      if (on && !isBall) map[y + TITLE.bottom.y][x + TITLE.bottom.x] = true;
    }),
  );
  return map;
}

function paintSticker(b: PixelBuffer, inside: (x: number, y: number) => boolean, ring: number, color: Rgb, dy = 0): void {
  for (let y = 0; y < b.height; y++) {
    for (let x = 0; x < b.width; x++) {
      let near = false;
      for (let oy = -ring; oy <= ring && !near; oy++) {
        for (let ox = -ring; ox <= ring && !near; ox++) if (Math.abs(ox) + Math.abs(oy) <= ring + 1) near = inside(x + ox, y - dy + oy);
      }
      if (near) b.set(x, y, color);
    }
  }
}

function buildWord(): PixelBuffer {
  const map = lettering();
  const b = new PixelBuffer(TITLE.size.w, TITLE.size.h);
  const inBall = (x: number, y: number) => Math.hypot(x - BALL.x, y - BALL.y) <= BALL.r;
  const inside = (x: number, y: number) => Boolean(map[y]?.[x]) || inBall(x, y);
  for (let d = TITLE.extrude; d >= 1; d--) paintSticker(b, inside, 3, d === TITLE.extrude ? INK : rgb(d > 3 ? '#4a1470' : '#7a20a0'), d);
  paintSticker(b, inside, 3, INK);
  paintSticker(b, inside, 1, rgb('#5a1420'));
  const split = TITLE.bottom.y - 2;
  map.forEach((row, y) =>
    row.forEach((on, x) => {
      if (!on) return;
      const lower = y >= split;
      const local = lower ? y - TITLE.bottom.y : y - TITLE.pad - 5;
      const lit = !map[y - 1]?.[x] || !map[y][x - 1];
      b.set(x, y, lit ? 0xffffff : ramp(lower ? FACES.hot : FACES.cold, (local / 36) * 5.4, x, y));
    }),
  );
  for (let y = -BALL.r; y <= BALL.r; y++) {
    for (let x = -BALL.r; x <= BALL.r; x++) {
      if (!inBall(BALL.x + x, BALL.y + y)) continue;
      const shade = Math.hypot(x + 6, y + 7) / BALL.r;
      const curve = Math.abs(Math.abs(x) - (6 + (y * y) / 40)) < 0.8;
      const seam = Math.abs(x) < 1 || Math.abs(y + 1 - (x * x) / 80) < 1 || curve;
      b.set(BALL.x + x, BALL.y + y, seam ? rgb('#3a1408') : ramp(FACES.ball, shade * 2.5, x + 64, y + 64));
    }
  }
  return b;
}

function shaded(b: PixelBuffer, shape: (mask: PixelBuffer) => void, tones: Rgb[], tone: (x: number, y: number) => number): void {
  const mask = new PixelBuffer(b.width, b.height);
  shape(mask);
  for (let y = 0; y < b.height; y++) for (let x = 0; x < b.width; x++) if (mask.has(x, y)) b.set(x, y, ramp(tones, tone(x, y), x, y));
}

function stickerEdge(b: PixelBuffer): PixelBuffer {
  b.outline(INK);
  b.outline(INK);
  return b;
}

/** Furious goose, honking to the right. The beak moves with `open`. */
function buildGoose(open: boolean): PixelBuffer {
  const b = new PixelBuffer(84, 74);
  const drop = open ? 5 : 0;
  shaded(b, (m) => {
    m.poly([[8, 72], [10, 52], [17, 36], [24, 28], [44, 34], [38, 46], [37, 58], [42, 72]], 1);
    m.ellipse(34, 23, 18, 16, 1);
    m.poly([[18, 16], [8, 10], [19, 11], [13, 2], [26, 8], [27, 0], [34, 8]], 1);
    for (let i = 0; i < 4; i++) m.poly([[12 + i, 40 + i * 8], [3 + i, 45 + i * 8], [12 + i, 48 + i * 8]], 1);
  }, FACES.plume, (x, y) => (Math.hypot(x - 38, y - 14) - 10) / 14);
  shaded(b, (m) => m.poly([[45, 28], [66, 33 + drop], [70, 37 + drop], [60, 39 + drop], [44, 36]], 1), FACES.beak, (_x, y) => (y - 26) / 5);
  b.poly([[46, 26], [66, 26], [62, 32 + drop], [46, 30]], rgb('#5a0c18'));
  if (open) b.poly([[48, 29], [60, 30], [62, 34], [50, 31]], rgb('#ff6a80'));
  shaded(b, (m) => m.poly([[46, 14], [56, 14], [72, 20 - drop / 2], [80, 26 - drop], [70, 28 - drop], [46, 28]], 1), FACES.beak, (_x, y) => (y - 13) / 5);
  for (let i = 0; i < 5; i++) b.rect(50 + i * 4, 27 - Math.round((i * drop) / 6), 2, 2, 0xffffff);
  b.rect(60, 18, 3, 1, rgb('#7a3008'));
  b.ellipse(38, 19, 7, 6.5, INK);
  b.ellipse(38, 19.5, 5.6, 5.2, rgb('#fff4d0'));
  b.ellipse(40.5, 20.5, 2.6, 2.8, rgb('#d8202a'));
  b.rect(40, 20, 2, 2, INK);
  b.poly([[25, 7], [30, 6], [49, 16], [49, 20], [44, 19]], INK);
  for (const [x, y] of [[27, 27], [30, 29], [26, 31]]) b.rect(x, y, 2, 1, rgb('#f0a0b0'));
  return stickerEdge(b);
}

function buildWhistle(): PixelBuffer {
  const b = new PixelBuffer(66, 58);
  b.line(20, 18, 8, 6, rgb('#d8232a'), 3);
  b.line(8, 6, 30, 2, rgb('#d8232a'), 3);
  shaded(b, (m) => {
    m.ellipse(24, 34, 16, 15, 1);
    m.rect(22, 19, 34, 12, 1);
  }, FACES.steel, (x, y) => (y - 17) / 9 + (x - 24) / 60);
  b.rect(37, 16, 9, 8, INK);
  b.rect(38, 17, 7, 5, rgb('#4a2408'));
  b.rect(23, 21, 13, 2, 0xffffff);
  b.rect(54, 19, 2, 12, rgb('#784010'));
  b.ellipse(24, 35, 9.5, 9, INK);
  b.ellipse(24, 35, 8, 7.5, rgb('#6a3a10'));
  b.ellipse(26, 38, 4.5, 4.5, rgb('#ff8a34'));
  b.ellipse(25, 37, 1.6, 1.6, rgb('#ffd8a0'));
  b.ellipse(14, 24, 2, 2, 0xffffff);
  return stickerEdge(b);
}

/** Loose feather. Used by the title and the menus. */
function buildFeather(): PixelBuffer {
  const b = new PixelBuffer(24, 30);
  const vane: Point[] = [[20, 2], [22, 9], [19, 17], [12, 23], [7, 24], [6, 18], [9, 10], [14, 4]];
  shaded(b, (m) => m.poly(vane, 1), FACES.plume, (x, y) => (x + y - 18) / 7);
  b.line(4, 28, 19, 5, rgb('#7080b8'));
  b.line(12, 12, 9, 12, rgb('#a4acd4'));
  b.line(17, 15, 21, 14, rgb('#a4acd4'));
  return stickerEdge(b);
}

/** TECHNICAL FOWL title: a honking goose, a basketball for the O, a whistle. About 290x116 px. */
export function drawTitleLogo(ctx: Ctx2D, cx: number, cy: number, t: number): void {
  const left = Math.round(cx - TITLE.size.w / 2);
  const top = Math.round(cy - TITLE.size.h / 2);
  const honk = t % 2.6 < 0.7;
  const shiver = honk ? Math.floor(t * 24) % 2 : 0;
  blit(ctx, cached('feather', buildFeather), left + 266 + Math.sin(t * 1.4) * 4, top + 78 + Math.sin(t * 2.8) * 2);
  blit(ctx, cached('word', buildWord), left, top);
  blit(ctx, cached('whistle', buildWhistle), left + 212 + shiver, top + 51 + Math.round(Math.sin(t * 2.2)));
  if (honk) {
    ctx.fillStyle = '#ffffff';
    for (const [x, y, w, h] of [[284, 58, 7, 2], [283, 68, 9, 2], [284, 78, 7, 2]]) ctx.fillRect(left + x + shiver * 2 - 6, top + y, w, h);
  }
  blit(ctx, cached(`goose${honk}`, () => buildGoose(honk)), left - 8 + shiver, top + 44);
  drawGlint(ctx, left, top, t);
}

let glintMap: Bitmap | null = null;

function drawGlint(ctx: Ctx2D, left: number, top: number, t: number): void {
  glintMap ??= lettering();
  const sweep = (t % TITLE.glintPeriod) * TITLE.glintSpeed - 20;
  if (sweep > TITLE.size.w + 80) return;
  ctx.fillStyle = '#ffffff';
  for (let y = 0; y < TITLE.bottom.y - 4; y++) {
    let run = 0;
    const start = Math.floor(sweep - y * 0.6);
    for (let i = 0; i <= 9; i++) {
      if (i < 9 && i !== 6 && glintMap[y][start + i]) run++;
      else if (run) {
        ctx.fillRect(left + start + i - run, top + y, run, 1);
        run = 0;
      }
    }
  }
}

/** Two centered credit lines. y is the top of the first line. */
export function drawCredits(ctx: Ctx2D, cx: number, y: number): void {
  TITLE.credits.forEach((line, i) => drawText(ctx, line, cx, y + i * TITLE.creditLine, { align: 'center', color: '#b8a8f0', shadow: '#0b0814' }));
}
