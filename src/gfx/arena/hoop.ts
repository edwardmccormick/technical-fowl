import { COURT, hoopPos } from '../../shared/court';
import { project, type Camera } from '../../shared/projection';
import type { HoopFx } from '../../sim/types';
import type { Ctx2D, Surface } from '../canvas';
import { paintFoot } from '../emblem';
import { PixelBuffer, blit, mix, rgb, type Point } from '../pixels';
import type { ArenaTheme } from './themes';

export const HOOP = {
  /** Rim ellipse in pixels. It is larger than scale so that the ball reads as going through it. */
  rimRx: 10,
  rimRy: 3.4,
  netLength: 15,
  netTaper: 0.52,
  /** Net swish length that maps to one full pass of the net frames, in seconds. */
  netSeconds: 0.5,
  shakePixels: 3,
  shakeRate: 58,
  hangDrop: 3,
  /** World y of the two halves for depth sorting. */
  backDepth: COURT.midY - 1.2,
  frontDepth: COURT.midY + 1.2,
} as const;

const ART = { w: 130, h: 118, rimX: 112, rimY: 34 };
const NET = { w: 32, h: 34, cx: 16, cy: 6 };

const NET_FRAMES: { length: number; belly: number; lift: number }[] = [
  { length: 1.35, belly: -0.2, lift: 0 },
  { length: 1.2, belly: 0.45, lift: 0 },
  { length: 0.55, belly: 0.75, lift: 1 },
  { length: 0.75, belly: 0.3, lift: 1 },
  { length: 1.12, belly: 0.05, lift: 0 },
  { length: 1, belly: 0, lift: 0 },
];

/** Stand and glass for the left hoop. The glass is skewed so that its front face shows. */
function buildStand(theme: ArenaTheme): { stand: PixelBuffer; glass: PixelBuffer } {
  const c = theme.hoop;
  const ink = rgb('#0b0814');
  const { rimX, rimY } = ART;
  const stand = new PixelBuffer(ART.w, ART.h);
  const pad = rgb(c.pad);
  const padLight = rgb(c.padLight);
  const padDark = rgb(c.padDark);
  const pole = rgb(c.pole);
  const poleLight = rgb(c.poleLight);
  const floorY = rimY + 70;
  const beam = (a: Point, b: Point, t: number) => {
    stand.line(a[0], a[1], b[0], b[1], pole, t);
    stand.line(a[0], a[1] - Math.floor(t / 2), b[0], b[1] - Math.floor(t / 2), poleLight, 1);
    stand.line(a[0], a[1] + Math.floor(t / 2), b[0], b[1] + Math.floor(t / 2), mix(pole, 0, 0.45), 1);
  };
  beam([22, rimY + 40], [rimX - 17, rimY + 5], 5);
  beam([22, rimY + 20], [rimX - 17, rimY - 7], 5);
  beam([48, rimY + 28], [66, rimY + 2], 3);
  stand.rect(rimX - 21, rimY - 11, 5, 21, pole);
  stand.rect(rimX - 21, rimY - 11, 1, 21, poleLight);
  stand.rect(2, floorY - 13, 44, 14, mix(pole, 0, 0.35));
  stand.rect(2, floorY - 13, 44, 2, pole);
  stand.rect(5, floorY - 2, 8, 5, mix(pole, 0, 0.6));
  stand.rect(35, floorY - 2, 8, 5, mix(pole, 0, 0.6));
  stand.rect(12, rimY + 14, 24, 57, pad);
  stand.rect(12, rimY + 14, 5, 57, padDark);
  stand.rect(28, rimY + 14, 8, 57, mix(pad, padLight, 0.4));
  stand.rect(33, rimY + 14, 2, 57, padLight);
  stand.rect(12, rimY + 14, 24, 2, padLight);
  for (const y of [rimY + 32, rimY + 52]) stand.rect(12, y, 24, 1, padDark);
  paintFoot(stand, 17, rimY + 35, 14, 14, rgb(theme.floor.badgeGold), mix(rgb(theme.floor.badgeGold), pad, 0.25));
  stand.outline(ink);

  const glass = new PixelBuffer(ART.w, ART.h);
  const nearX = rimX - 25;
  const farX = rimX - 4;
  const skew = (x: number, yNear: number) => yNear - ((x - nearX) / (farX - nearX)) * 13;
  const top = rimY - 15;
  const bottom = rimY + 13;
  const face = rgb(c.glass);
  for (let x = nearX; x <= farX; x++) {
    const a = Math.round(skew(x, top));
    const z = Math.round(skew(x, bottom));
    for (let y = a; y <= z; y++) {
      const edge = x - nearX < 2 || farX - x < 2 || y - a < 2 || z - y < 2;
      if (edge) glass.set(x, y, x - nearX < 2 || z - y < 2 ? mix(rgb(c.frame), 0x5a5a8c, 0.35) : rgb(c.frame));
      else {
        const streak = (x * 2 + y) % 23;
        glass.set(x, y, streak < 4 ? 0xffffff : face, streak < 4 ? 150 : 92);
      }
    }
  }
  const mark = rgb(c.mark);
  for (let x = nearX + 6; x <= farX - 5; x++) {
    const a = Math.round(skew(x, rimY - 4));
    const z = Math.round(skew(x, rimY + 7));
    if (x < nearX + 8 || x > farX - 7) for (let y = a; y <= z; y++) glass.set(x, y, mark);
    else for (const y of [a, a + 1, z]) glass.set(x, y, mark);
  }
  glass.outline(ink);
  const plate = rgb('#c8401c');
  glass.rect(rimX - 15, rimY - 1, 6, 5, ink);
  glass.rect(rimX - 14, rimY, 5, 3, plate);
  return { stand, glass };
}

function buildRim(front: boolean): PixelBuffer {
  const b = new PixelBuffer(NET.w, 14);
  const { rimRx, rimRy } = HOOP;
  const light = rgb('#ffb060');
  const main = rgb('#ff6a1c');
  const dark = rgb('#a8300c');
  const ink = rgb('#2a0a08');
  for (let a = 0; a < 180; a++) {
    const angle = (front ? a : a + 180) * (Math.PI / 180);
    const x = Math.round(NET.cx + Math.cos(angle) * rimRx - 0.5);
    const y = Math.round(NET.cy + Math.sin(angle) * rimRy - 0.5);
    if (front) {
      b.set(x, y + 2, ink);
      b.set(x, y + 1, dark);
      b.set(x, y, main);
      b.set(x, y - 1, light);
    } else {
      b.set(x, y, dark);
      b.set(x, y - 1, main);
    }
  }
  return b;
}

function buildNet(frame: { length: number; belly: number; lift: number }, front: boolean): PixelBuffer {
  const b = new PixelBuffer(NET.w, NET.h);
  const { rimRx, rimRy, netLength, netTaper } = HOOP;
  const length = Math.round(netLength * frame.length);
  const white = rgb('#ffffff');
  const shade = rgb('#c8cce8');
  const back = rgb('#8086b0');
  for (let j = 0; j <= length; j++) {
    const v = j / length;
    const width = 1 - (1 - netTaper) * Math.pow(v, 0.8) + Math.sin(v * Math.PI) * frame.belly;
    for (let k = 0; k < 9; k++) {
      for (const twist of [-1, 1]) {
        const angle = (k / 9) * Math.PI * 2 + twist * v * 1.25;
        const near = Math.sin(angle) >= 0;
        if (near !== front) continue;
        const x = NET.cx + Math.cos(angle) * rimRx * width - 0.5;
        const y = NET.cy + 1 + j - frame.lift * v * 5 + Math.sin(angle) * rimRy * width;
        b.set(Math.round(x), Math.round(y), front ? (twist > 0 ? white : shade) : back);
      }
    }
  }
  return b;
}

export interface HoopPainter {
  /** Stand, glass, far half of the rim and net. */
  drawBack(ctx: Ctx2D, cam: Camera, side: 0 | 1, fx: HoopFx, flash: number): void;
  /** Near half of the rim and net. */
  drawFront(ctx: Ctx2D, cam: Camera, side: 0 | 1, fx: HoopFx): void;
}

export function buildHoops(theme: ArenaTheme): HoopPainter {
  const { stand, glass } = buildStand(theme);
  const stands = [stand.toSurface(), stand.flippedX().toSurface()];
  const flashArt = new PixelBuffer(ART.w, ART.h);
  for (let y = 0; y < ART.h; y++) for (let x = 0; x < ART.w; x++) if (glass.has(x, y)) flashArt.set(x, y, 0xffffff, 215);
  const glasses = [glass.toSurface(), glass.flippedX().toSurface()];
  const flashes = [flashArt.toSurface(), flashArt.flippedX().toSurface()];
  const rims: Record<'front' | 'back', Surface> = { front: buildRim(true).toSurface(), back: buildRim(false).toSurface() };
  const nets = NET_FRAMES.map((f) => ({ front: buildNet(f, true).toSurface(), back: buildNet(f, false).toSurface() }));

  const place = (cam: Camera, side: 0 | 1, fx: HoopFx) => {
    const p = hoopPos(side === 0 ? -1 : 1);
    const at = project(p.x, p.y, p.z, cam);
    const x = Math.round(at.sx);
    const y = Math.round(at.sy);
    const wobble = fx.shake > 0 ? Math.round(Math.sin(fx.shake * HOOP.shakeRate) * Math.min(HOOP.shakePixels, fx.shake * 9)) : 0;
    const left = side === 0 ? x - ART.rimX : x - (ART.w - 1 - ART.rimX);
    return { x, y, wobble, left, drop: fx.hung ? HOOP.hangDrop : 0 };
  };
  const netFrame = (fx: HoopFx) => {
    if (fx.net <= 0) return nets[nets.length - 1];
    const progress = 1 - Math.min(1, fx.net / HOOP.netSeconds);
    return nets[Math.min(nets.length - 1, Math.floor(progress * nets.length))];
  };

  return {
    drawBack(ctx, cam, side, fx, flash) {
      const at = place(cam, side, fx);
      blit(ctx, stands[side], at.left, at.y - ART.rimY);
      const board = flash > 0 && Math.floor(flash * 30) % 2 === 0 ? flashes[side] : glasses[side];
      blit(ctx, board, at.left + at.wobble, at.y - ART.rimY);
      const nx = at.x - NET.cx + at.wobble;
      const ny = at.y - NET.cy + at.drop + Math.abs(at.wobble) - (at.wobble ? 1 : 0);
      blit(ctx, netFrame(fx).back, nx, ny);
      blit(ctx, rims.back, nx, ny);
    },
    drawFront(ctx, cam, side, fx) {
      const at = place(cam, side, fx);
      const nx = at.x - NET.cx + at.wobble;
      const ny = at.y - NET.cy + at.drop + Math.abs(at.wobble) - (at.wobble ? 1 : 0);
      blit(ctx, netFrame(fx).front, nx, ny);
      blit(ctx, rims.front, nx, ny);
    },
  };
}
