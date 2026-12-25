import { asImage, type Ctx2D, type Surface } from './canvas';
import { BIG_GLYPHS, SMALL_GLYPHS } from './fontGlyphs';
import { PixelBuffer, rgb } from './pixels';

export type FontId = 'big' | 'small';

export interface TextOptions {
  font?: FontId;
  color?: string;
  /** Second color for the lower half of each glyph. */
  color2?: string;
  shadow?: string | null;
  outline?: string | null;
  align?: 'left' | 'center' | 'right';
  /** Integer. The big font keeps smooth stair-steps at 2 and 4. */
  scale?: number;
}

export const FONT_CONFIG = {
  big: { height: 9, gap: 1, smooth: true },
  small: { height: 7, gap: 1, smooth: false },
  maxAtlases: 240,
} as const;

/** Rows of booleans, one per pixel. */
export type Bitmap = boolean[][];

const GLYPHS: Record<FontId, Record<string, string>> = { big: BIG_GLYPHS, small: SMALL_GLYPHS };
const bitmapCache = new Map<string, Bitmap>();

export function parseBitmap(source: string): Bitmap {
  return source.split('/').map((row) => [...row].map((c) => c === '#'));
}

/** Scale2x: doubles a bitmap and rounds its stair-steps instead of doubling them. */
export function smoothDouble(src: Bitmap): Bitmap {
  const h = src.length;
  const w = src[0].length;
  const at = (x: number, y: number) => src[y]?.[x] ?? false;
  const out: Bitmap = Array.from({ length: h * 2 }, () => new Array<boolean>(w * 2).fill(false));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = at(x, y);
      const up = at(x, y - 1);
      const down = at(x, y + 1);
      const left = at(x - 1, y);
      const right = at(x + 1, y);
      out[y * 2][x * 2] = left === up && left !== down && up !== right ? up : p;
      out[y * 2][x * 2 + 1] = up === right && up !== left && right !== down ? right : p;
      out[y * 2 + 1][x * 2] = down === left && down !== right && left !== up ? left : p;
      out[y * 2 + 1][x * 2 + 1] = right === down && right !== up && down !== left ? down : p;
    }
  }
  return out;
}

function blockScale(src: Bitmap, k: number): Bitmap {
  return Array.from({ length: src.length * k }, (_, y) =>
    Array.from({ length: src[0].length * k }, (_, x) => src[Math.floor(y / k)][Math.floor(x / k)]),
  );
}

function glyphBitmap(font: FontId, char: string, scale: number): Bitmap {
  const table = GLYPHS[font];
  const key = `${font}${scale}${char}`;
  let map = bitmapCache.get(key);
  if (!map) {
    map = parseBitmap(table[char] ?? table['?']);
    let rest = scale;
    while (FONT_CONFIG[font].smooth && rest % 2 === 0) {
      map = smoothDouble(map);
      rest /= 2;
    }
    if (rest > 1) map = blockScale(map, rest);
    bitmapCache.set(key, map);
  }
  return map;
}

/** The whole string as one bitmap, for art that paints text into its own surface. */
export function textBitmap(text: string, font: FontId = 'big', scale = 1): Bitmap {
  const height = FONT_CONFIG[font].height * scale;
  const rows: Bitmap = Array.from({ length: height }, () => []);
  [...text.toUpperCase()].forEach((char, i) => {
    const glyph = glyphBitmap(font, char, scale);
    for (let y = 0; y < height; y++) {
      if (i > 0) for (let g = 0; g < FONT_CONFIG[font].gap * scale; g++) rows[y].push(false);
      rows[y].push(...glyph[y]);
    }
  });
  return rows;
}

interface Cell {
  x: number;
  w: number;
}
interface Atlas {
  surface: Surface;
  cells: Map<string, Cell>;
  pad: number;
  height: number;
}

const atlases = new Map<string, Atlas>();

function buildAtlas(font: FontId, scale: number, o: TextOptions): Atlas {
  const chars = Object.keys(GLYPHS[font]);
  const edge = o.outline ? (scale >= 2 ? 2 : 1) : 0;
  const drop = o.shadow ? (scale >= 2 ? 2 : 1) : 0;
  const pad = edge + drop;
  const glyphH = FONT_CONFIG[font].height * scale;
  const height = glyphH + pad * 2;
  const cells = new Map<string, Cell>();
  let width = 0;
  for (const char of chars) {
    const w = glyphBitmap(font, char, scale)[0].length + pad * 2;
    cells.set(char, { x: width, w });
    width += w;
  }
  const buffer = new PixelBuffer(width, height);
  const fill = rgb(o.color ?? '#ffffff');
  const fill2 = rgb(o.color2 ?? o.color ?? '#ffffff');
  for (const char of chars) {
    const map = glyphBitmap(font, char, scale);
    const originX = cells.get(char)!.x + pad;
    const stamp = (dx: number, dy: number, top: number, bottom: number) => {
      for (let y = 0; y < map.length; y++) {
        const color = y < glyphH * 0.5 ? top : bottom;
        for (let x = 0; x < map[y].length; x++) if (map[y][x]) buffer.set(originX + x + dx, pad + y + dy, color);
      }
    };
    if (o.shadow) {
      const s = rgb(o.shadow);
      for (let d = 1; d <= drop; d++) {
        for (let ey = -edge; ey <= edge; ey++) for (let ex = -edge; ex <= edge; ex++) stamp(d + ex, d + ey, s, s);
      }
    }
    if (o.outline) {
      const e = rgb(o.outline);
      for (let ey = -edge; ey <= edge; ey++) for (let ex = -edge; ex <= edge; ex++) stamp(ex, ey, e, e);
    }
    stamp(0, 0, fill, fill2);
  }
  return { surface: buffer.toSurface(), cells, pad, height };
}

function getAtlas(font: FontId, scale: number, o: TextOptions): Atlas {
  const key = `${font}|${scale}|${o.color ?? ''}|${o.color2 ?? ''}|${o.shadow ?? ''}|${o.outline ?? ''}`;
  let atlas = atlases.get(key);
  if (!atlas) {
    if (atlases.size >= FONT_CONFIG.maxAtlases) atlases.clear();
    atlas = buildAtlas(font, scale, o);
    atlases.set(key, atlas);
  }
  return atlas;
}

function scaleOf(o: TextOptions): number {
  return Math.max(1, Math.round(o.scale ?? 1));
}

/** Width in pixels of the glyphs, without outline and shadow. */
export function measureText(text: string, opts: TextOptions = {}): number {
  const font = opts.font ?? 'small';
  const scale = scaleOf(opts);
  let width = 0;
  for (const char of text.toUpperCase()) {
    width += glyphBitmap(font, char, scale)[0].length + FONT_CONFIG[font].gap * scale;
  }
  return Math.max(0, width - FONT_CONFIG[font].gap * scale);
}

/** x, y is the top-left (or top-center, top-right) corner of the glyphs. */
export function drawText(ctx: Ctx2D, text: string, x: number, y: number, opts: TextOptions = {}): void {
  const font = opts.font ?? 'small';
  const scale = scaleOf(opts);
  const atlas = getAtlas(font, scale, opts);
  const width = opts.align && opts.align !== 'left' ? measureText(text, opts) : 0;
  let cursor = Math.round(x - (opts.align === 'center' ? width / 2 : opts.align === 'right' ? width : 0));
  const top = Math.round(y) - atlas.pad;
  const image = asImage(atlas.surface);
  for (const char of text.toUpperCase()) {
    const cell = atlas.cells.get(char) ?? atlas.cells.get('?')!;
    if (char !== ' ') {
      ctx.drawImage(image, cell.x, 0, cell.w, atlas.height, cursor - atlas.pad, top, cell.w, atlas.height);
    }
    cursor += cell.w - atlas.pad * 2 + FONT_CONFIG[font].gap * scale;
  }
}
