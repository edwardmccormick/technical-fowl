import { asImage, createCanvas, type Ctx2D, type Surface } from './canvas';

/** Packed 0xRRGGBB color. */
export type Rgb = number;

const hexCache = new Map<string, Rgb>();

export function rgb(hex: string): Rgb {
  const hit = hexCache.get(hex);
  if (hit !== undefined) return hit;
  let body = hex.replace('#', '');
  if (body.length === 3) body = body.replace(/./g, '$&$&');
  const value = Number.parseInt(body.slice(0, 6), 16) || 0;
  hexCache.set(hex, value);
  return value;
}

export function css(color: Rgb): string {
  return `#${color.toString(16).padStart(6, '0')}`;
}

export function mix(a: Rgb, b: Rgb, t: number): Rgb {
  const k = Math.max(0, Math.min(1, t));
  const channel = (shift: number) => {
    const ca = (a >> shift) & 255;
    const cb = (b >> shift) & 255;
    return Math.round(ca + (cb - ca) * k) << shift;
  };
  return channel(16) | channel(8) | channel(0);
}

export function lighten(color: string, t: number): string {
  return css(mix(rgb(color), 0xffffff, t));
}

export function darken(color: string, t: number): string {
  return css(mix(rgb(color), 0x0b0814, t));
}

export function luminance(color: string): number {
  const c = rgb(color);
  return (((c >> 16) & 255) * 0.299 + ((c >> 8) & 255) * 0.587 + (c & 255) * 0.114) / 255;
}

/** Perceptually weighted distance, 0 (same) to about 1 (black against white). */
export function colorDistance(a: string, b: string): number {
  const ca = rgb(a);
  const cb = rgb(b);
  const dr = ((ca >> 16) & 255) - ((cb >> 16) & 255);
  const dg = ((ca >> 8) & 255) - ((cb >> 8) & 255);
  const db = (ca & 255) - (cb & 255);
  return Math.sqrt(dr * dr * 0.3 + dg * dg * 0.5 + db * db * 0.2) / 255;
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Ordered-dither threshold in (0, 1) for a pixel. */
export function bayer(x: number, y: number): number {
  return (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
}

/** Pick a ramp entry for a fractional index. The fraction becomes an ordered dither. */
export function ramp(colors: readonly Rgb[], index: number, x: number, y: number): Rgb {
  const clamped = Math.max(0, Math.min(colors.length - 1, index));
  const base = Math.floor(clamped);
  const next = clamped - base > bayer(x, y) ? base + 1 : base;
  return colors[Math.min(colors.length - 1, next)];
}

/** Stable hash of up to three integers, in [0, 1). */
export function hash(a: number, b = 0, c = 0): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  h = Math.imul(h, 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

export type Point = readonly [number, number];

/** Software pixel surface for art that is painted once and then blitted. */
export class PixelBuffer {
  readonly width: number;
  readonly height: number;
  private readonly data: Uint8ClampedArray;

  constructor(width: number, height: number) {
    this.width = Math.max(1, Math.ceil(width));
    this.height = Math.max(1, Math.ceil(height));
    this.data = new Uint8ClampedArray(this.width * this.height * 4);
  }

  set(x: number, y: number, color: Rgb, alpha = 255): void {
    const px = Math.floor(x);
    const py = Math.floor(y);
    if (px < 0 || py < 0 || px >= this.width || py >= this.height) return;
    const i = (py * this.width + px) * 4;
    this.data[i] = (color >> 16) & 255;
    this.data[i + 1] = (color >> 8) & 255;
    this.data[i + 2] = color & 255;
    this.data[i + 3] = alpha;
  }

  has(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return false;
    return this.data[(y * this.width + x) * 4 + 3] > 0;
  }

  rect(x: number, y: number, w: number, h: number, color: Rgb, alpha = 255): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, color, alpha);
  }

  line(x0: number, y0: number, x1: number, y1: number, color: Rgb, thickness = 1): void {
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    const half = Math.floor(thickness / 2);
    for (let s = 0; s <= steps; s++) {
      const x = Math.round(x0 + ((x1 - x0) * s) / steps);
      const y = Math.round(y0 + ((y1 - y0) * s) / steps);
      if (thickness === 1) this.set(x, y, color);
      else this.rect(x - half, y - half, thickness, thickness, color);
    }
  }

  poly(points: readonly Point[], color: Rgb, alpha = 255): void {
    const ys = points.map((p) => p[1]);
    const top = Math.floor(Math.min(...ys));
    const bottom = Math.ceil(Math.max(...ys));
    for (let y = top; y <= bottom; y++) {
      const scan = y + 0.5;
      const hits: number[] = [];
      for (let i = 0; i < points.length; i++) {
        const [ax, ay] = points[i];
        const [bx, by] = points[(i + 1) % points.length];
        if (ay <= scan !== by <= scan) hits.push(ax + ((scan - ay) / (by - ay)) * (bx - ax));
      }
      hits.sort((a, b) => a - b);
      for (let i = 0; i + 1 < hits.length; i += 2) {
        for (let x = Math.round(hits[i]); x < Math.round(hits[i + 1]); x++) this.set(x, y, color, alpha);
      }
    }
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, color: Rgb, alpha = 255): void {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.set(x, y, color, alpha);
      }
    }
  }

  /** Paint every empty pixel that touches a filled one. */
  outline(color: Rgb): void {
    const edge: Point[] = [];
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        if (this.has(x, y)) continue;
        if (this.has(x - 1, y) || this.has(x + 1, y) || this.has(x, y - 1) || this.has(x, y + 1)) edge.push([x, y]);
      }
    }
    for (const [x, y] of edge) this.set(x, y, color);
  }

  flippedX(): PixelBuffer {
    const out = new PixelBuffer(this.width, this.height);
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const from = (y * this.width + x) * 4;
        const to = (y * this.width + (this.width - 1 - x)) * 4;
        for (let c = 0; c < 4; c++) out.data[to + c] = this.data[from + c];
      }
    }
    return out;
  }

  toSurface(): Surface {
    const { canvas, ctx } = createCanvas(this.width, this.height);
    const image = ctx.createImageData(this.width, this.height);
    image.data.set(this.data);
    ctx.putImageData(image, 0, 0);
    return canvas;
  }
}

export function blit(ctx: Ctx2D, surface: Surface, x: number, y: number): void {
  ctx.drawImage(asImage(surface), Math.round(x), Math.round(y));
}

/** Recolored flat copy of a sprite, cached per source surface. */
const silhouettes = new WeakMap<object, Map<string, Surface>>();

export function silhouette(source: Surface, color: string): Surface {
  let byColor = silhouettes.get(source);
  if (!byColor) {
    byColor = new Map();
    silhouettes.set(source, byColor);
  }
  let out = byColor.get(color);
  if (!out) {
    const { canvas, ctx } = createCanvas(source.width, source.height);
    ctx.drawImage(asImage(source), 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, source.width, source.height);
    out = canvas;
    byColor.set(color, out);
  }
  return out;
}
