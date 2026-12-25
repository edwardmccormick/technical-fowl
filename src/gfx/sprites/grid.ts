import type { Paint } from './color';

export const LIGHT = { x: 0.6, y: -0.8, hi: 0.42, sh: -0.42 };

function tone(p: Paint, nx: number, ny: number): number {
  if (typeof p === 'number') return p;
  const l = nx * LIGHT.x + ny * LIGHT.y;
  return l > LIGHT.hi ? p[0] : l < LIGHT.sh ? p[2] : p[1];
}

/** Pixel buffer with an origin. Drawing coordinates are relative to the origin, y down. */
export class Grid {
  readonly data: Uint32Array;
  minX = 1e9;
  minY = 1e9;
  maxX = -1;
  maxY = -1;
  onlyFilled = false;
  onlyEmpty = false;
  clip: ((x: number, y: number) => boolean) | null = null;

  constructor(
    readonly w: number,
    readonly h: number,
    readonly ox: number,
    readonly oy: number,
  ) {
    this.data = new Uint32Array(w * h);
  }

  get empty(): boolean {
    return this.maxX < this.minX;
  }

  clear(): void {
    if (!this.empty) {
      for (let y = this.minY; y <= this.maxY; y++) {
        this.data.fill(0, y * this.w + this.minX, y * this.w + this.maxX + 1);
      }
    }
    this.minX = 1e9;
    this.minY = 1e9;
    this.maxX = -1;
    this.maxY = -1;
  }

  /** Absolute buffer coordinates, no clip tests. */
  raw(ax: number, ay: number, c: number): void {
    if (ax < 0 || ay < 0 || ax >= this.w || ay >= this.h) return;
    this.data[ay * this.w + ax] = c;
    if (ax < this.minX) this.minX = ax;
    if (ax > this.maxX) this.maxX = ax;
    if (ay < this.minY) this.minY = ay;
    if (ay > this.maxY) this.maxY = ay;
  }

  put(x: number, y: number, c: number): void {
    const ax = x + this.ox;
    const ay = y + this.oy;
    if (ax < 0 || ay < 0 || ax >= this.w || ay >= this.h) return;
    const cur = this.data[ay * this.w + ax];
    if (this.onlyFilled && !cur) return;
    if (this.onlyEmpty && cur) return;
    if (this.clip && !this.clip(x, y)) return;
    this.raw(ax, ay, c);
  }

  get(x: number, y: number): number {
    const ax = x + this.ox;
    const ay = y + this.oy;
    if (ax < 0 || ay < 0 || ax >= this.w || ay >= this.h) return 0;
    return this.data[ay * this.w + ax];
  }

  ell(cx: number, cy: number, rx: number, ry: number, p: Paint): void {
    if (rx <= 0 || ry <= 0) return;
    for (let y = Math.ceil(cy - ry); y <= Math.floor(cy + ry); y++) {
      const ny = (y - cy) / ry;
      for (let x = Math.ceil(cx - rx); x <= Math.floor(cx + rx); x++) {
        const nx = (x - cx) / rx;
        if (nx * nx + ny * ny <= 1) this.put(x, y, tone(p, nx, ny));
      }
    }
  }

  /** Tapered capsule. If p2 is set, it paints the part with t >= split. */
  cap(
    x0: number,
    y0: number,
    r0: number,
    x1: number,
    y1: number,
    r1: number,
    p: Paint,
    p2?: Paint,
    split = 1,
  ): void {
    const rm = Math.max(r0, r1);
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len2 = dx * dx + dy * dy;
    const ya = Math.ceil(Math.min(y0, y1) - rm);
    const yb = Math.floor(Math.max(y0, y1) + rm);
    const xa = Math.ceil(Math.min(x0, x1) - rm);
    const xb = Math.floor(Math.max(x0, x1) + rm);
    for (let y = ya; y <= yb; y++) {
      for (let x = xa; x <= xb; x++) {
        let t = len2 > 0 ? ((x - x0) * dx + (y - y0) * dy) / len2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const r = r0 + (r1 - r0) * t;
        const ex = x - (x0 + dx * t);
        const ey = y - (y0 + dy * t);
        if (ex * ex + ey * ey <= r * r) {
          this.put(x, y, tone(p2 !== undefined && t >= split ? p2 : p, ex / r, ey / r));
        }
      }
    }
  }

  /** Pixels x..x+w-1, y..y+h-1. */
  rect(x: number, y: number, w: number, h: number, c: number): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.put(x + i, y + j, c);
  }

  tri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: number): void {
    const ya = Math.ceil(Math.min(y0, y1, y2));
    const yb = Math.floor(Math.max(y0, y1, y2));
    const xa = Math.ceil(Math.min(x0, x1, x2));
    const xb = Math.floor(Math.max(x0, x1, x2));
    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (area === 0) return;
    const s = area > 0 ? 1 : -1;
    const e = -0.01;
    for (let y = ya; y <= yb; y++) {
      for (let x = xa; x <= xb; x++) {
        const a = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) * s;
        const b = ((x2 - x1) * (y - y1) - (x - x1) * (y2 - y1)) * s;
        const d = ((x0 - x2) * (y - y2) - (x - x2) * (y0 - y2)) * s;
        if (a >= e && b >= e && d >= e) this.put(x, y, c);
      }
    }
  }

  line(x0: number, y0: number, x1: number, y1: number, c: number): void {
    let x = Math.round(x0);
    let y = Math.round(y0);
    const xe = Math.round(x1);
    const ye = Math.round(y1);
    const dx = Math.abs(xe - x);
    const dy = -Math.abs(ye - y);
    const sx = x < xe ? 1 : -1;
    const sy = y < ye ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.put(x, y, c);
      if (x === xe && y === ye) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y += sy;
      }
    }
  }

  /** Copy this grid onto dst (same size and origin) with a 1 px outline, then clear this grid. */
  stamp(dst: Grid, outline: number): void {
    if (this.empty) return;
    const w = this.w;
    const d = this.data;
    const ya = Math.max(0, this.minY - 1);
    const yb = Math.min(this.h - 1, this.maxY + 1);
    const xa = Math.max(0, this.minX - 1);
    const xb = Math.min(w - 1, this.maxX + 1);
    for (let y = ya; y <= yb; y++) {
      for (let x = xa; x <= xb; x++) {
        const i = y * w + x;
        const c = d[i];
        if (c) dst.raw(x, y, c);
        else if (
          (x > 0 && d[i - 1]) ||
          (x < w - 1 && d[i + 1]) ||
          (y > 0 && d[i - w]) ||
          (y < this.h - 1 && d[i + w])
        ) {
          dst.raw(x, y, outline);
        }
      }
    }
    this.clear();
  }

  /** Copy src so that its origin lands on (dx, dy) of this grid, rotated clockwise by deg. */
  blitRot(src: Grid, dx: number, dy: number, deg: number): void {
    if (src.empty) return;
    const a = (deg * Math.PI) / 180;
    const cs = Math.cos(a);
    const sn = Math.sin(a);
    const corners = [
      [src.minX, src.minY],
      [src.maxX, src.minY],
      [src.minX, src.maxY],
      [src.maxX, src.maxY],
    ];
    let xa = 1e9;
    let xb = -1e9;
    let ya = 1e9;
    let yb = -1e9;
    for (const [px, py] of corners) {
      const rx = px - src.ox;
      const ry = py - src.oy;
      const tx = rx * cs - ry * sn + dx;
      const ty = rx * sn + ry * cs + dy;
      xa = Math.min(xa, tx);
      xb = Math.max(xb, tx);
      ya = Math.min(ya, ty);
      yb = Math.max(yb, ty);
    }
    for (let y = Math.floor(ya); y <= Math.ceil(yb); y++) {
      for (let x = Math.floor(xa); x <= Math.ceil(xb); x++) {
        const rx = x - dx;
        const ry = y - dy;
        const sx = Math.round(rx * cs + ry * sn);
        const sy = Math.round(-rx * sn + ry * cs);
        const c = src.get(sx, sy);
        if (c) this.put(x, y, c);
      }
    }
  }
}
