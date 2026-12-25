import { COURT } from '../../shared/court';
import { VIEW, depthScale, type Camera } from '../../shared/projection';
import { asImage, type Ctx2D, type Surface } from '../canvas';
import { textBitmap } from '../font';
import { PixelBuffer, hash, mix, ramp, rgb, type Rgb } from '../pixels';
import type { ArenaTheme } from './themes';

export const FLOOR = {
  /** First and last painted screen rows at zero shake. */
  top: 133,
  bottom: 280,
  width: 1320,
  plankFeet: 1.3,
  lineHalfPx: 0.95,
  centerBadgeRadius: 6,
  lightsX: [8, 27.5, 47, 66.5, 86],
  apronTextY: 259,
} as const;

const PX_PER_FT_Y = (VIEW.floorNearY - VIEW.floorFarY) / COURT.width;

function rowDepth(sy: number): number {
  return (sy + 0.5 - VIEW.floorFarY) / PX_PER_FT_Y;
}

/** Distance in screen pixels from a point to the painted line set. */
function lineDistance(x: number, y: number, pxX: number): number {
  let best = 99;
  const { length, width, midX, midY, rimInset, keyHalfWidth, keyLength, threePointCornerY, threePointRadius } = COURT;
  const horizontal = (y0: number, x0: number, x1: number) => {
    if (x >= x0 - 0.1 && x <= x1 + 0.1) best = Math.min(best, Math.abs(y - y0) * PX_PER_FT_Y);
  };
  const vertical = (x0: number, y0: number, y1: number) => {
    if (y >= y0 - 0.2 && y <= y1 + 0.2) best = Math.min(best, Math.abs(x - x0) * pxX);
  };
  const circle = (cx: number, cy: number, r: number): number => {
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.hypot(dx, dy) || 0.001;
    return Math.abs(d - r) / Math.hypot(dx / d / pxX, dy / d / PX_PER_FT_Y);
  };
  horizontal(0, 0, length);
  horizontal(width, 0, length);
  vertical(0, 0, width);
  vertical(length, 0, width);
  vertical(midX, 0, midY - FLOOR.centerBadgeRadius);
  vertical(midX, midY + FLOOR.centerBadgeRadius, width);
  best = Math.min(best, circle(midX, midY, FLOOR.centerBadgeRadius));
  const fromEnd = Math.min(x, length - x);
  const side = (x0: number, y0: number, y1: number) => {
    if (y >= y0 - 0.2 && y <= y1 + 0.2) best = Math.min(best, Math.abs(fromEnd - x0) * pxX);
  };
  side(keyLength, midY - keyHalfWidth, midY + keyHalfWidth);
  for (const edge of [midY - keyHalfWidth, midY + keyHalfWidth]) {
    if (fromEnd >= 0 && fromEnd <= keyLength) best = Math.min(best, Math.abs(y - edge) * PX_PER_FT_Y);
    const outward = edge < midY ? edge - y : y - edge;
    if (outward > 0 && outward < 1.5) for (const mark of [7, 11, 14]) best = Math.min(best, Math.abs(fromEnd - mark) * pxX);
  }
  const mirrored = (cx: number, r: number) => {
    const dx = fromEnd - cx;
    const dy = y - midY;
    const d = Math.hypot(dx, dy) || 0.001;
    return Math.abs(d - r) / Math.hypot(dx / d / pxX, dy / d / PX_PER_FT_Y);
  };
  if (fromEnd > keyLength || Math.floor(Math.atan2(y - midY, fromEnd - keyLength) * 5) % 2 === 0) {
    best = Math.min(best, mirrored(keyLength, 6));
  }
  if (fromEnd > rimInset) best = Math.min(best, mirrored(rimInset, 4));
  const cornerDy = midY - threePointCornerY;
  const arcStart = rimInset + Math.sqrt(threePointRadius ** 2 - cornerDy ** 2);
  if (fromEnd >= arcStart) best = Math.min(best, mirrored(rimInset, threePointRadius));
  else if (fromEnd >= 0) {
    best = Math.min(best, Math.min(Math.abs(y - threePointCornerY), Math.abs(y - (width - threePointCornerY))) * PX_PER_FT_Y);
  }
  return best;
}

function insideArc(x: number, y: number): boolean {
  const fromEnd = Math.min(x, COURT.length - x);
  if (Math.abs(y - COURT.midY) > COURT.midY - COURT.threePointCornerY) return false;
  return fromEnd < COURT.rimInset || Math.hypot(fromEnd - COURT.rimInset, y - COURT.midY) < COURT.threePointRadius;
}

/** Material brightness as an index into a six-step ramp. */
function material(theme: ArenaTheme, x: number, y: number, sy: number, col: number): number {
  switch (theme.floor.kind) {
    case 'wood': {
      const plank = Math.floor(y / FLOOR.plankFeet + 100);
      const length = 7 + hash(plank, 3) * 5;
      const along = x / length + hash(plank, 7) * 9 + 50;
      const board = Math.floor(along);
      const seam = (along - board) * length < 0.13 ? -1 : 0;
      const grain = hash(Math.floor(x * 1.4) + board * 31, sy, 2) > 0.86 ? -0.45 : 0;
      return 1.7 + (hash(plank, board) - 0.5) * 1.5 + seam + grain;
    }
    case 'asphalt': {
      const speck = hash(col, sy, 5);
      const patch = Math.sin(x * 0.31 + Math.sin(y * 0.2) * 2) * 0.35 + Math.sin(y * 0.33 + x * 0.12) * 0.3;
      const crack = Math.abs(((x * 0.9 + Math.sin(y * 0.7) * 1.4 + Math.sin(y * 2.1) * 0.5) % 26) - 13) < 0.09 ? -1.6 : 0;
      return 1.5 + patch + (speck > 0.94 ? 1.1 : speck < 0.08 ? -0.9 : 0) + crack;
    }
    case 'plates': {
      const px = Math.floor(x / 5.875 + 40);
      const py = Math.floor(y / 6.25 + 40);
      const fx = (x / 5.875 + 40 - px) * 5.875;
      const fy = (y / 6.25 + 40 - py) * 6.25;
      if (fx < 0.14 || fy < 0.42) return 0;
      if (fx < 0.28 || fy < 0.85) return 3.8;
      const rivet = (Math.abs(fx - 0.7) < 0.12 || Math.abs(fx - 5.3) < 0.12) && (Math.abs(fy - 1.5) < 0.25 || Math.abs(fy - 5.6) < 0.25);
      return 1.9 + (hash(px, py) - 0.5) * 1.1 + (rivet ? -1.6 : 0);
    }
    case 'basalt': {
      const cell = slab(x * VIEW.pxPerFtX, y * PX_PER_FT_Y);
      return cell.edge < 1.5 ? -1 : 1.7 + (cell.tone - 0.5) * 1.6 + (hash(col, sy, 8) > 0.93 ? 0.7 : 0);
    }
  }
}

/** Nearest and second-nearest feature points of a jittered grid: the gap between them is a crack. */
function slab(x: number, y: number): { edge: number; tone: number } {
  const sizeX = 58;
  const sizeY = 17;
  const gx = Math.floor(x / sizeX);
  const gy = Math.floor(y / sizeY);
  let first = 99;
  let second = 99;
  let tone = 0;
  for (let j = -1; j <= 1; j++) {
    for (let i = -1; i <= 1; i++) {
      const cx = (gx + i + 0.15 + hash(gx + i, gy + j, 1) * 0.7) * sizeX;
      const cy = (gy + j + 0.15 + hash(gx + i, gy + j, 2) * 0.7) * sizeY;
      const d = Math.hypot((x - cx) * 0.45, y - cy);
      if (d < first) {
        second = first;
        first = d;
        tone = hash(gx + i, gy + j, 3);
      } else if (d < second) second = d;
    }
  }
  return { edge: second - first, tone };
}

function sheen(x: number, y: number): number {
  let sum = 0;
  for (const lx of FLOOR.lightsX) {
    const dx = (x - lx) / 5.2;
    sum += Math.exp(-dx * dx) * (0.9 - Math.abs(y - 16) / 60);
  }
  return sum * 1.5 - y / 95;
}

type BadgeTone = 'gold' | 'ink' | 'shade' | 'light';

function duckTone(x: number, y: number): BadgeTone | null {
  const oval = (cx: number, cy: number, rx: number, ry: number) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  if (oval(20, -5.5, 1.6, 1.1)) return 'ink';
  if (x >= 25 && x <= 38 - Math.abs(y + 3.2) * 1.6 && y >= -5.6 && y <= -1) return Math.abs(y + 2.6) < 0.5 ? 'ink' : 'shade';
  if (oval(-6, 3.4, 13, 3.4)) return oval(-6, 2.2, 12.4, 3.2) ? 'light' : 'ink';
  const neck = x > 9 && x < 24 && y > -5 && y < 5;
  const tail = x > -37 && x < -20 && y > -5 + (x + 37) * 0.2 && y < 4 && y < -5 + (x + 37) * 1.1;
  return oval(18, -4.6, 10, 6.4) || oval(-2, 3.6, 29, 6.6) || neck || tail ? 'gold' : null;
}

/**
 * Swimming-duck emblem in a -1..1 disc, v grows toward the camera. The art is drawn in screen pixels:
 * a shape with true floor proportions is too flat to recognize.
 */
function badgeTone(u: number, v: number): BadgeTone | null {
  const x = u * FLOOR.centerBadgeRadius * VIEW.pxPerFtX * 0.93;
  const y = v * FLOOR.centerBadgeRadius * PX_PER_FT_Y;
  const tone = duckTone(x, y);
  if (tone) return tone;
  for (const [dx, dy] of [[1.4, 0], [-1.4, 0], [0, 1.1], [0, -1.1]]) if (duckTone(x + dx, y + dy)) return 'ink';
  return null;
}

export interface Floor {
  draw(ctx: Ctx2D, cam: Camera): void;
}

export function buildFloor(theme: ArenaTheme): Floor {
  const f = theme.floor;
  const height = FLOOR.bottom - FLOOR.top;
  const b = new PixelBuffer(FLOOR.width, height);
  const tones = {
    base: f.base.map(rgb),
    inside: f.inside.map(rgb),
    key: f.key.map(rgb),
    apron: f.apron.map(rgb),
    badge: f.badge.map(rgb),
  };
  const line = rgb(f.line);
  const crack = [rgb('#2a0c10'), rgb('#4a1210'), rgb('#7a1c0e'), rgb('#b8380e'), rgb('#f0701a')];
  const text = textBitmap(f.apronText, 'big');
  const textW = text[0].length;
  for (let row = 0; row < height; row++) {
    const sy = row + FLOOR.top;
    const y = rowDepth(sy);
    const pxX = VIEW.pxPerFtX * depthScale(y);
    for (let col = 0; col < FLOOR.width; col++) {
      const x = (col + 0.5 - FLOOR.width / 2) / pxX + COURT.midX;
      const out = x < 0 || x > COURT.length || y < 0 || y > COURT.width;
      const fromEnd = Math.min(x, COURT.length - x);
      const inKey = !out && fromEnd < COURT.keyLength && Math.abs(y - COURT.midY) < COURT.keyHalfWidth;
      const badgeR = Math.hypot(x - COURT.midX, y - COURT.midY) / FLOOR.centerBadgeRadius;
      let set: Rgb[] = tones.base;
      if (out) set = tones.apron;
      else if (inKey) set = tones.key;
      else if (insideArc(x, y)) set = tones.inside;
      const texture = material(theme, x, y, sy, col);
      const light = sheen(x, y) * f.sheen;
      let color: Rgb;
      if (badgeR < 1 && !out) {
        const tone = badgeTone((x - COURT.midX) / FLOOR.centerBadgeRadius, (y - COURT.midY) / FLOOR.centerBadgeRadius);
        if (tone === null) color = ramp(tones.badge, texture * 0.6 + light, col, row);
        else {
          const gold = rgb(f.badgeGold);
          color = tone === 'ink' ? rgb(f.badgeInk) : tone === 'shade' ? mix(gold, 0xe8480c, 0.75) : tone === 'light' ? mix(gold, 0xffffff, 0.5) : gold;
        }
      } else if (texture < 0 && f.kind === 'basalt') {
        color = inKey ? tones.key[0] : ramp(crack, 1.8 + Math.sin(x * 0.42 + Math.sin(y * 0.3) * 2) * 1.5 + Math.sin(y * 0.37 + x * 0.11) * 1.3, col, row);
        if (out) color = mix(color, tones.apron[0], 0.45);
      } else color = ramp(set, texture + light, col, row);
      const d = lineDistance(x, y, pxX);
      if (d < FLOOR.lineHalfPx) color = mix(line, color, f.kind === 'asphalt' ? 0.12 + hash(col, sy, 6) * 0.3 : 0.06);
      const ty = sy - FLOOR.apronTextY;
      if (ty >= 0 && ty < text.length) {
        for (const at of [23.5, 70.5]) {
          const tx = Math.floor((x - at) * VIEW.pxPerFtX + textW / 2);
          if (text[ty][tx]) color = rgb(f.apronInk);
        }
      }
      b.set(col, row, color);
    }
  }
  const surface: Surface = b.toSurface();
  const scales = Array.from({ length: height }, (_, row) => depthScale(rowDepth(row + FLOOR.top)));
  return {
    draw(ctx, cam) {
      const image = asImage(surface);
      const offset = (row: number) =>
        Math.round(FLOOR.width / 2 - VIEW.width / 2 - (COURT.midX - cam.x) * VIEW.pxPerFtX * scales[row] - cam.shakeX);
      let start = 0;
      let current = offset(0);
      for (let row = 1; row <= height; row++) {
        const next = row < height ? offset(row) : Number.NaN;
        if (next === current) continue;
        ctx.drawImage(image, current, start, VIEW.width, row - start, 0, FLOOR.top + start + cam.shakeY, VIEW.width, row - start);
        start = row;
        current = next;
      }
    },
  };
}
