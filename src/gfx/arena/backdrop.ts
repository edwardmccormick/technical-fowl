import { VIEW, type Camera } from '../../shared/projection';
import { asImage, type Ctx2D } from '../canvas';
import { textBitmap } from '../font';
import { paintFoot } from '../emblem';
import { iconRows } from '../logoIcons';
import { PixelBuffer, bayer, hash, mix, ramp, rgb, type Point, type Rgb } from '../pixels';
import type { CrowdRow } from './crowd';
import { drawLayer, layerScroll, layerWidth, type Layer } from './layer';
import type { ArenaTheme } from './themes';

const PAD = 8;

export const BACKDROP = {
  /** Screen rows of the courtside boards. */
  boardTop: 119,
  boardBottom: 136,
  boardScale: 0.846,
  tableScale: 0.852,
  tableTop: 121,
  tableBottom: 141,
  rows: {
    hall: [
      { base: 121, scale: 0.82 },
      { base: 107, scale: 0.79 },
      { base: 93, scale: 0.76 },
      { base: 81, scale: 0.73 },
    ],
    skyline: [
      { base: 121, scale: 0.82 },
      { base: 108, scale: 0.79 },
    ],
    space: [
      { base: 121, scale: 0.82 },
      { base: 107, scale: 0.79 },
      { base: 94, scale: 0.76 },
    ],
    crater: [
      { base: 121, scale: 0.82 },
      { base: 107, scale: 0.79 },
      { base: 94, scale: 0.76 },
    ],
  } satisfies Record<string, CrowdRow[]>,
} as const;

export interface Backdrop {
  drawBehindCrowd(ctx: Ctx2D, cam: Camera, t: number, excitement: number): void;
  drawBoards(ctx: Ctx2D, cam: Camera): void;
}

const tones = (...hex: string[]) => hex.map(rgb);

function layer(b: PixelBuffer, scale: number, y = -PAD): Layer {
  return { surface: b.toSurface(), scale, y };
}

function glow(b: PixelBuffer, cx: number, cy: number, r: number, color: Rgb, strength = 1): void {
  for (let y = Math.floor(cy - r); y <= cy + r; y++) {
    for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      const d = Math.hypot(x - cx, y - cy) / r;
      if (d < 1 && (1 - d) * strength > bayer(x, y)) b.set(x, y, color);
    }
  }
}

function buildBoards(theme: ArenaTheme): Layer[] {
  const { boardTop, boardBottom, boardScale, tableScale, tableTop, tableBottom } = BACKDROP;
  const c = theme.boards;
  const h = boardBottom - boardTop;
  const width = layerWidth(boardScale);
  const b = new PixelBuffer(width, h);
  let x = 0;
  for (let i = 0; x < width; i++) {
    const label = textBitmap(theme.ads[i % theme.ads.length], 'small');
    const w = label[0].length + 22;
    const fill = rgb(i % 2 ? c.fill2 : c.fill);
    for (let y = 0; y < h; y++) {
      for (let px = 0; px < w; px++) b.set(x + px, y, y > h - 5 && bayer(px, y) < 0.5 ? mix(fill, 0, 0.35) : fill);
    }
    b.rect(x, 0, w, 1, mix(rgb(c.top), 0xffffff, 0.45));
    b.rect(x, 1, w, 1, rgb(c.top));
    b.rect(x, 2, w, 1, mix(fill, 0, 0.5));
    b.rect(x, h - 1, w, 1, 0x07050e);
    b.rect(x, 2, 1, h - 2, 0x07050e);
    b.rect(x + 1, 3, 1, h - 4, mix(fill, 0xffffff, 0.2));
    label.forEach((row, ly) => row.forEach((on, lx) => on && b.set(x + 11 + lx, 5 + ly, mix(rgb(c.ink), fill, 0.12))));
    for (const dot of [5, w - 6]) b.rect(x + dot, 8, 2, 2, rgb(c.accent));
    x += w;
  }
  const tw = 270;
  const th = tableBottom - tableTop + 14;
  const wide = layerWidth(tableScale);
  const t = new PixelBuffer(wide, th);
  const left = Math.floor((wide - tw) / 2);
  const front = rgb(theme.hoop.pad);
  const ink = 0x0b0814;
  for (let i = 0; i < 9; i++) {
    const cx = left + 20 + i * 29;
    const plumage = tones('#f4f0e0', '#2c7a50', '#e8a0b0', '#5a5470')[i % 4];
    const isMonitor = i % 3 === 1;
    if (isMonitor) {
      t.rect(cx - 7, 5, 14, 9, ink);
      t.rect(cx - 6, 6, 12, 7, rgb('#2a4a6c'));
      t.rect(cx - 5, 7, 5, 2, rgb('#8cf4ff'));
      continue;
    }
    t.rect(cx - 6, 8, 12, 7, ink);
    t.rect(cx - 5, 8, 10, 6, rgb(i % 2 ? '#d8d0e8' : '#3c4a68'));
    t.rect(cx - 4, 0, 8, 9, ink);
    t.rect(cx - 3, 1, 6, 7, plumage);
    t.rect(cx, 4, 6, 2, rgb('#ff9a24'));
    t.set(cx + 1, 2, ink);
    t.rect(cx - 4, 3, 1, 3, rgb(theme.boards.accent));
  }
  t.rect(left, 13, tw, th - 13, ink);
  t.rect(left + 1, 14, tw - 2, 3, mix(front, 0xffffff, 0.4));
  t.rect(left + 1, 17, tw - 2, 1, mix(front, 0, 0.55));
  t.rect(left + 1, 18, tw - 2, th - 19, front);
  t.rect(left + 1, th - 4, tw - 2, 3, mix(front, 0, 0.3));
  const name = textBitmap(theme.name, 'big');
  const nx = left + Math.floor((tw - name[0].length) / 2);
  name.forEach((row, ly) => row.forEach((on, lx) => on && b2(t, nx + lx, 21 + ly, rgb(theme.floor.badgeGold))));
  for (const cx of [left + 34, left + tw - 50]) {
    paintFoot(t, cx, 18, 16, 15, rgb(theme.floor.badgeGold), mix(rgb(theme.floor.badgeGold), front, 0.25));
  }
  return [
    { surface: b.toSurface(), scale: boardScale, y: boardTop },
    { surface: t.toSurface(), scale: tableScale, y: tableTop - 14 },
  ];
}

function b2(b: PixelBuffer, x: number, y: number, color: Rgb): void {
  b.set(x + 1, y + 1, 0x0b0814);
  b.set(x, y, color);
}

function buildHall(theme: ArenaTheme): Backdrop['drawBehindCrowd'] {
  const roofScale = 0.5;
  const w = layerWidth(roofScale);
  const h = 60 + PAD;
  const roof = new PixelBuffer(w, h);
  const air = tones('#07050f', '#0c0820', '#130c30', '#1b1244', '#251a5a');
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) roof.set(x, y, ramp(air, (y / h) * 3.2, x, y));
  const steel = tones('#1e1744', '#2f2560', '#463a80');
  for (let x = -20; x < w; x += 44) {
    roof.line(x, 6, x + 22, 20, steel[0], 2);
    roof.line(x + 22, 20, x + 44, 6, steel[0], 2);
  }
  roof.rect(0, 5, w, 3, steel[1]);
  roof.rect(0, 5, w, 1, steel[2]);
  roof.rect(0, 20, w, 3, steel[1]);
  roof.rect(0, 20, w, 1, steel[2]);
  for (let i = 0; i * 110 < w; i++) {
    const lx = 30 + i * 110;
    glow(roof, lx + 14, 27, 26, rgb('#3a2c84'), 0.8);
    glow(roof, lx + 14, 27, 17, rgb('#8a78e0'), 0.8);
    roof.rect(lx, 22, 29, 8, rgb('#0b0814'));
    for (let k = 0; k < 4; k++) {
      roof.rect(lx + 1 + k * 7, 23, 6, 6, rgb('#fff6c8'));
      roof.rect(lx + 2 + k * 7, 24, 4, 4, 0xffffff);
    }
  }
  const flags = [
    ['#a8283c', '#ffc83a'], ['#2a4ab0', '#ffffff'], ['#1f7a4c', '#ffe470'], ['#6a2bb8', '#46d7ff'], ['#c8641c', '#fff6c8'],
  ];
  const icons = ['hawk', 'comet', 'owl', 'wave', 'star'] as const;
  for (let i = 0; i * 110 < w; i++) {
    const [fill, ink] = flags[i % 5].map((c) => mix(rgb(c), 0x0b0814, 0.32));
    const fx = 78 + i * 110;
    const pennant: Point[] = [[fx, 23], [fx + 24, 23], [fx + 24, 52], [fx + 12, 58], [fx, 52]];
    roof.poly(pennant.map(([x, y]) => [x + (x > fx + 12 ? 1 : -1), y + (y > 23 ? 1 : 0)] as const), 0x0b0814);
    roof.poly(pennant, fill);
    roof.rect(fx, 25, 24, 1, ink);
    iconRows(icons[i % 5]).forEach((row, y) => [...row].forEach((ch, x) => ch !== '.' && roof.set(fx + 4 + x, 30 + y, ch === '#' ? ink : mix(fill, 0, 0.5))));
  }
  const upperScale = 0.62;
  const uw = layerWidth(upperScale);
  const upper = new PixelBuffer(uw, 40);
  const amb = rgb(theme.crowd.ambient);
  for (let row = 0; row < 2; row++) {
    const y = row * 7;
    upper.rect(0, y + 6, uw, 8, mix(amb, 0x2a1c5c, 0.25 + row * 0.12));
    for (let i = 0; i * 7 < uw; i++) {
      const seed = i * 17 + row * 401;
      if (hash(seed, 1) < 0.1) continue;
      const x = i * 7 + (row % 2) * 3;
      const fade = 0.68 - row * 0.05;
      const shirt = rgb(theme.crowd.shirts[Math.floor(hash(seed, 2) * theme.crowd.shirts.length)]);
      upper.rect(x, y + 6, 6, 5, mix(shirt, amb, fade));
      upper.rect(x + 1, y + 1, 4, 5, mix(rgb(['#f4f0e0', '#3c8a5c', '#e08098', '#4a4660'][Math.floor(hash(seed, 3) * 4)]), amb, fade));
      upper.rect(x + 2, y + 3, 2, 1, mix(rgb('#ff9a24'), amb, fade * 0.8));
    }
  }
  upper.rect(0, 15, uw, 12, 0x0b0814);
  upper.rect(0, 15, uw, 1, rgb('#5a4aa0'));
  upper.rect(0, 26, uw, 1, rgb('#3a2c74'));
  const text = textBitmap(theme.ribbon, 'small');
  const ribbon = new PixelBuffer(text[0].length, 7);
  text.forEach((row, y) => row.forEach((on, x) => on && ribbon.set(x, y, rgb('#ffb52e'))));
  const ribbonArt = ribbon.toSurface();
  const layers = [layer(roof, roofScale), { surface: upper.toSurface(), scale: upperScale, y: 36 }];
  const stairs = theme.crowd.seat;
  return (ctx, cam, t, excitement) => {
    ctx.fillStyle = stairs;
    ctx.fillRect(0, 50, VIEW.width, 90);
    for (const l of layers) drawLayer(ctx, l, cam);
    const speed = excitement > 0.5 ? 60 : 24;
    const x0 = Math.floor(-((t * speed) % ribbonArt.width)) + Math.round(((47 - cam.x) * 6) % ribbonArt.width) - ribbonArt.width;
    for (let x = x0; x < VIEW.width; x += ribbonArt.width) ctx.drawImage(asImage(ribbonArt), x, 53 + cam.shakeY);
  };
}

function buildSkyline(): Backdrop['drawBehindCrowd'] {
  const sky = new PixelBuffer(layerWidth(0.04), 140);
  const night = tones('#0a0a24', '#10103a', '#1c1650', '#331e66', '#5a2a78', '#96407c', '#d86a70');
  for (let y = 0; y < sky.height; y++) for (let x = 0; x < sky.width; x++) sky.set(x, y, ramp(night, (y / 105) * 6, x, y));
  for (let i = 0; i < 90; i++) {
    const x = hash(i, 1) * sky.width;
    const y = hash(i, 2) * 60;
    sky.set(x, y, hash(i, 3) > 0.7 ? 0xffffff : rgb('#8a84d0'));
  }
  glow(sky, 330, 42, 26, rgb('#5a4a9c'), 0.7);
  sky.ellipse(330, 42, 14, 14, rgb('#ffeec0'));
  sky.ellipse(334, 39, 3, 3, rgb('#e8cc98'));
  sky.ellipse(325, 47, 2, 2, rgb('#e8cc98'));
  const city = (scale: number, base: number, wall: string, lit: string[], minH: number, maxH: number, seed: number) => {
    const b = new PixelBuffer(layerWidth(scale), 140);
    let x = -6;
    for (let i = 0; x < b.width; i++) {
      const bw = 22 + Math.floor(hash(i, seed) * 26);
      const bh = minH + Math.floor(hash(i, seed, 2) * (maxH - minH));
      const top = base - bh;
      const body = rgb(wall);
      b.rect(x, top, bw, bh + 40, body);
      b.rect(x, top, 2, bh + 40, mix(body, 0xffffff, 0.14));
      b.rect(x + bw - 3, top, 3, bh + 40, mix(body, 0, 0.35));
      b.rect(x, top, bw, 1, mix(body, 0xffffff, 0.22));
      if (hash(i, seed, 3) > 0.6) {
        b.rect(x + Math.floor(bw / 2), top - 12, 1, 12, mix(body, 0xffffff, 0.1));
        b.rect(x + Math.floor(bw / 2), top - 13, 2, 2, rgb('#ff4f5a'));
      } else if (hash(i, seed, 3) > 0.35) {
        b.rect(x + 6, top - 7, 10, 7, body);
        b.rect(x + 5, top - 9, 12, 2, mix(body, 0xffffff, 0.15));
      }
      for (let wy = top + 5; wy < base + 20; wy += 6) {
        for (let wx = x + 4; wx < x + bw - 5; wx += 5) {
          const r = hash(wx, wy, seed);
          if (r > 0.52) b.rect(wx, wy, 3, 3, r > 0.94 ? 0xfff6d8 : rgb(lit[Math.floor(r * 50) % lit.length]));
          else b.rect(wx, wy, 3, 3, mix(body, 0, 0.3));
        }
      }
      x += bw + Math.floor(hash(i, seed, 4) * 5) - 1;
    }
    return layer(b, scale);
  };
  const far = city(0.16, 112, '#2a2058', ['#a8648c', '#7a4c90', '#c8867c'], 30, 74, 11);
  const near = city(0.34, 124, '#15132e', ['#ffc86a', '#ffb04a', '#6ac8e0'], 18, 62, 23);
  const fenceScale = 0.78;
  const fence = new PixelBuffer(layerWidth(fenceScale), 70);
  const wire = rgb('#4a5278');
  for (let y = 0; y < 70; y++) {
    for (let x = 0; x < fence.width; x++) if ((x + y) % 7 === 0 || (x - y + 700) % 7 === 0) fence.set(x, y, wire);
  }
  fence.rect(0, 0, fence.width, 2, rgb('#8a94b8'));
  for (let x = 20; x < fence.width; x += 94) {
    fence.rect(x, 0, 3, 70, rgb('#6a7498'));
    fence.rect(x, 0, 1, 70, rgb('#b0bad8'));
  }
  const bulbs = new PixelBuffer(layerWidth(fenceScale), 26);
  for (let x = 0; x < bulbs.width; x++) {
    const sag = Math.floor((1 - (((x - 21) % 94) / 47 - 1) ** 2) * 9);
    bulbs.set(x, 2 + sag, rgb('#2a2a48'));
    if (x % 12 === 4) {
      const color = tones('#ffe470', '#ff8a7a', '#7af0d0', '#c8a0ff')[Math.floor(x / 12) % 4];
      glow(bulbs, x, 6 + sag, 5, mix(color, 0x2a1a50, 0.5), 0.6);
      bulbs.rect(x - 1, 4 + sag, 3, 4, color);
      bulbs.set(x, 5 + sag, 0xffffff);
    }
  }
  const layers = [layer(sky, 0.04), far, near, { surface: fence.toSurface(), scale: fenceScale, y: 62 }, { surface: bulbs.toSurface(), scale: fenceScale, y: 60 }];
  return (ctx, cam) => {
    for (const l of layers) drawLayer(ctx, l, cam);
  };
}

function buildSpace(): Backdrop['drawBehindCrowd'] {
  const sky = new PixelBuffer(layerWidth(0.04), 140);
  const dark = tones('#04040c', '#070716', '#0b0b24', '#121238', '#1a1a4c');
  for (let y = 0; y < 140; y++) {
    for (let x = 0; x < sky.width; x++) {
      const band = Math.exp(-(((y - 34 - Math.sin(x * 0.012) * 20) / 22) ** 2)) * 1.6;
      sky.set(x, y, ramp(dark, band + 0.4 + (hash(Math.floor(x / 3), Math.floor(y / 3)) - 0.5) * 0.4, x, y));
    }
  }
  for (let i = 0; i < 240; i++) {
    const x = Math.floor(hash(i, 1) * sky.width);
    const y = Math.floor(hash(i, 2) * 110);
    const s = hash(i, 3);
    sky.set(x, y, s > 0.6 ? 0xffffff : s > 0.3 ? rgb('#9aa8e8') : rgb('#5a5a9c'));
    if (s > 0.96) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) sky.set(x + dx, y + dy, rgb('#7a88d0'));
  }
  const ex = 372;
  const ey = 58;
  const er = 27;
  const sea = tones('#9ae8ff', '#4ab0f0', '#2a78d0', '#1a4a9c', '#0e2660', '#080f30');
  const land = tones('#c8f0a0', '#6ac868', '#3a9850', '#246a44', '#12402e', '#08201c');
  glow(sky, ex, ey, er + 7, rgb('#2a5ab8'), 1.4);
  for (let y = -er; y <= er; y++) {
    for (let x = -er; x <= er; x++) {
      if (x * x + y * y > er * er) continue;
      const shade = Math.hypot(x + 12, y + 11) / er;
      const n = Math.sin(x * 0.22 + 1) + Math.sin(y * 0.3 + x * 0.12) + Math.sin((x - y) * 0.17 + 2);
      const cloud = Math.sin(x * 0.18 + y * 0.55) + Math.sin(y * 0.8 - x * 0.1 + 1) > 1.25;
      const set = cloud ? tones('#ffffff', '#e8f4ff', '#b0c8e8', '#6a84b8', '#30406c', '#101a38') : n > 0.8 ? land : sea;
      sky.set(ex + x, ey + y, ramp(set, shade * 2.9 - 0.4, x + 64, y + 64));
    }
  }
  const ridge = (scale: number, base: number, amp: number, set: Rgb[], seed: number) => {
    const b = new PixelBuffer(layerWidth(scale), 140);
    for (let x = 0; x < b.width; x++) {
      const top = base - (Math.sin(x * 0.021 + seed) * 0.5 + Math.sin(x * 0.053 + seed * 3) * 0.3 + Math.sin(x * 0.13) * 0.08 + 0.6) * amp;
      for (let y = Math.floor(top); y < 140; y++) b.set(x, y, ramp(set, y - top < 1.5 ? 4 : 2.6 - (y - top) / 16 + Math.sin(x * 0.2 + y * 0.3) * 0.4, x, y));
    }
    for (let i = 0; i < b.width / 60; i++) {
      const cx = hash(i, seed, 4) * b.width;
      const cy = base + 6 + hash(i, seed, 5) * 10;
      const r = 6 + hash(i, seed, 6) * 9;
      b.ellipse(cx, cy, r, r * 0.3, set[0]);
      b.ellipse(cx, cy + 1.5, r - 1, r * 0.22, set[1]);
    }
    return layer(b, scale);
  };
  const grey = tones('#3a3e5c', '#565c80', '#7a82a6', '#a0a8c8', '#d0d6ea');
  const dome = new PixelBuffer(layerWidth(0.6), 110);
  const strut = rgb('#5c668c');
  for (let x = 0; x < dome.width; x++) {
    if (x % 78 < 3) dome.rect(x, 0, 1, 110, x % 78 === 0 ? rgb('#a8b2d4') : strut);
  }
  dome.rect(0, 28 + PAD, dome.width, 2, strut);
  dome.rect(0, 28 + PAD, dome.width, 1, rgb('#a8b2d4'));
  const layers = [layer(sky, 0.04), ridge(0.14, 88, 22, grey.map((c) => mix(c, 0x14163a, 0.55)), 2), ridge(0.3, 104, 22, grey.map((c) => mix(c, 0x14163a, 0.2)), 5), layer(dome, 0.6)];
  return (ctx, cam) => {
    for (const l of layers) drawLayer(ctx, l, cam);
  };
}

function buildCrater(): Backdrop['drawBehindCrowd'] {
  const sky = new PixelBuffer(layerWidth(0.04), 140);
  const heat = tones('#12060e', '#260a14', '#44101a', '#701c1a', '#a8341a', '#e0601c');
  for (let y = 0; y < 140; y++) {
    for (let x = 0; x < sky.width; x++) {
      const smoke = Math.sin(x * 0.03 + y * 0.09) * 0.5 + Math.sin(x * 0.07 - y * 0.05 + 2) * 0.4;
      sky.set(x, y, ramp(heat, (y / 100) * 4.6 + smoke, x, y));
    }
  }
  const rock = (scale: number, base: number, amp: number, shade: string, seed: number, falls: number) => {
    const b = new PixelBuffer(layerWidth(scale), 140);
    const body = rgb(shade);
    const spots: { x: number; top: number }[] = [];
    for (let x = 0; x < b.width; x++) {
      const k = x / 34 + seed;
      const i = Math.floor(k);
      const f = k - i;
      const jag = hash(i, seed) * (1 - f) + hash(i + 1, seed) * f;
      const top = Math.floor(base - jag * amp - hash(Math.floor(x / 3), seed, 2) * 4);
      for (let y = top; y < 140; y++) {
        const facet = hash(Math.floor((x + y * 0.5) / 9), Math.floor(y / 13), seed);
        b.set(x, y, y - top < 2 ? mix(body, 0xff7a30, 0.45) : mix(body, facet > 0.5 ? 0x000000 : 0xff5020, facet > 0.5 ? 0.18 : 0.07));
      }
      if (falls) {
        const slot = Math.floor(x / falls);
        if (!spots[slot] || top < spots[slot].top) spots[slot] = { x, top };
      }
    }
    return { l: layer(b, scale), spots };
  };
  const far = rock(0.12, 82, 44, '#3a1420', 3, 0);
  const near = rock(0.3, 104, 62, '#241018', 9, 130);
  const lava = tones('#b02a0c', '#e8500f', '#ff8a1c', '#ffc83a', '#fff0a0');
  const fallArt = Array.from({ length: 6 }, (_, frame) => {
    const b = new PixelBuffer(14, 100);
    for (let y = 0; y < 100; y++) {
      const half = 2.5 + (y / 100) * 3 + Math.sin(y * 0.4) * 0.7;
      for (let x = 0; x < 14; x++) {
        const d = Math.abs(x - 6.5);
        if (d > half) continue;
        const flow = hash(x, Math.floor((y - frame * 3 + 90) / 3) % 30, 6);
        b.set(x, y, ramp(lava, 4 - (d / half) * 2.6 - flow * 1.4, x, y));
      }
    }
    return b.toSurface();
  });
  const skyLayer = layer(sky, 0.04);
  return (ctx, cam, t) => {
    drawLayer(ctx, skyLayer, cam);
    drawLayer(ctx, far.l, cam);
    drawLayer(ctx, near.l, cam);
    const scroll = layerScroll(near.l.surface.width, near.l.scale, cam);
    const frame = Math.floor(t * 9) % fallArt.length;
    for (const s of near.spots) {
      const x = scroll + s.x - 7;
      if (x > -14 && x < VIEW.width) ctx.drawImage(asImage(fallArt[frame]), x, s.top - PAD + cam.shakeY);
    }
    const colors = ['#ff8a1c', '#ffc83a', '#e8500f'];
    for (let i = 0; i < 26; i++) {
      const life = (t * (0.12 + hash(i, 1) * 0.16) + hash(i, 2)) % 1;
      const x = (hash(i, 3) * VIEW.width + Math.sin(t * 1.3 + i) * 9 + cam.x * -3 + 2000) % VIEW.width;
      ctx.fillStyle = colors[i % 3];
      ctx.fillRect(Math.round(x), Math.round(112 - life * 112), life < 0.4 ? 2 : 1, life < 0.4 ? 2 : 1);
    }
  };
}

export function buildBackdrop(theme: ArenaTheme): Backdrop {
  const builders = { hall: () => buildHall(theme), skyline: buildSkyline, space: buildSpace, crater: buildCrater };
  const boards = buildBoards(theme);
  return {
    drawBehindCrowd: builders[theme.backdrop](),
    drawBoards(ctx, cam) {
      for (const l of boards) drawLayer(ctx, l, cam);
    },
  };
}
