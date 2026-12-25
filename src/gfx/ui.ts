import type { LogoSpec, Uniform } from '../shared/types';
import { VIEW } from '../shared/projection';
import { asImage, type Ctx2D, type Surface } from './canvas';
import { drawText, measureText, smoothDouble } from './font';
import { paintFoot } from './emblem';
import { iconRows } from './logoIcons';
import { PixelBuffer, bayer, blit, colorDistance, darken, hash, luminance, mix, ramp, rgb, type Point } from './pixels';

export const UI = {
  ink: '#0b0814',
  text: '#f6f0ff',
  textDim: '#9d90c4',
  gold: '#ffc83a',
  goldDark: '#c46a12',
  hot: '#ff4f3a',
  cool: '#46d7ff',
  good: '#6ff05a',
  panel: {
    steel: { light: '#8f86c8', dark: '#2a2258', fillTop: '#3a2f7c', fillBottom: '#1b1542' },
    gold: { light: '#ffe08a', dark: '#8a4210', fillTop: '#43287c', fillBottom: '#1d1140' },
    dark: { light: '#55498c', dark: '#120d2a', fillTop: '#1d1740', fillBottom: '#0f0b24' },
    red: { light: '#ff9a7a', dark: '#5a0f1e', fillTop: '#8c1c34', fillBottom: '#470d24' },
  },
  bar: { segments: 10, segW: 7, segH: 7, gap: 1 },
  backdrop: { stripe: 48, scrollSpeed: 14, motifSpeed: 9 },
} as const;

export type PanelStyle = keyof typeof UI.panel;

const surfaces = new Map<string, Surface>();
function cached(key: string, build: () => PixelBuffer): Surface {
  let s = surfaces.get(key);
  if (!s) {
    if (surfaces.size > 600) surfaces.clear();
    s = build().toSurface();
    surfaces.set(key, s);
  }
  return s;
}

function buildPanel(w: number, h: number, style: PanelStyle): PixelBuffer {
  const c = UI.panel[style];
  const b = new PixelBuffer(w, h);
  const ink = rgb(UI.ink);
  const top = rgb(c.fillTop);
  const bottom = rgb(c.fillBottom);
  const fills = [0, 0.25, 0.5, 0.75, 1].map((t) => mix(top, bottom, t));
  const cut = (x: number, y: number) => Math.min(x, w - 1 - x) + Math.min(y, h - 1 - y);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const edge = Math.min(x, y, w - 1 - x, h - 1 - y);
      const corner = cut(x, y);
      if (corner < 3) continue;
      if (edge === 0 || corner === 3) b.set(x, y, ink);
      else if (edge <= 2 || corner <= 5) {
        const lit = x + y < (w + h) / 2 ? y <= 2 || x <= 2 : false;
        b.set(x, y, rgb(lit ? c.light : c.dark));
      } else if (edge === 3) b.set(x, y, ink);
      else b.set(x, y, ramp(fills, (y / h) * 4, x, y));
    }
  }
  return b;
}

/** Beveled arcade panel. The optional title sits on the top edge. */
export function drawPanel(
  ctx: Ctx2D,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: { style?: PanelStyle; title?: string } = {},
): void {
  const style = opts.style ?? 'steel';
  blit(ctx, cached(`panel|${w}|${h}|${style}`, () => buildPanel(w, h, style)), x, y);
  if (opts.title) {
    const tw = measureText(opts.title, { font: 'big' }) + 14;
    const tx = Math.round(x + w / 2 - tw / 2);
    blit(ctx, cached(`panel|${tw}|17|gold`, () => buildPanel(tw, 17, 'gold')), tx, y - 8);
    drawText(ctx, opts.title, x + w / 2, y - 4, { font: 'big', align: 'center', color: '#fff3c4', color2: UI.gold, shadow: UI.ink });
  }
}

const BAR_HEAT = ['#3f8cff', '#38b6f0', '#35d8c0', '#4fe07a', '#8be84c', '#c8e83c', '#ffe03a', '#ffb52e', '#ff8424', '#ff4f3a'];

export function barWidth(): number {
  return UI.bar.segments * (UI.bar.segW + UI.bar.gap) + 3;
}

/**
 * Ten-segment rating bar. Segments between value and preview blink in a ghost tone:
 * hollow bright for a gain, red for a loss.
 */
export function drawBar(
  ctx: Ctx2D,
  x: number,
  y: number,
  value: number,
  opts: { preview?: number; color?: string; dim?: boolean } = {},
): void {
  const { segW, segH, gap, segments } = UI.bar;
  const px = Math.round(x);
  const py = Math.round(y);
  ctx.fillStyle = UI.ink;
  ctx.fillRect(px, py, barWidth(), segH + 4);
  ctx.fillStyle = '#4a3f80';
  ctx.fillRect(px, py + segH + 3, barWidth(), 1);
  const preview = opts.preview ?? value;
  const solid = Math.min(value, preview);
  const ghost = Math.max(value, preview);
  for (let i = 0; i < segments; i++) {
    const sx = px + 2 + i * (segW + gap);
    const sy = py + 2;
    const base = opts.color ?? BAR_HEAT[i];
    const color = opts.dim ? darken(base, 0.45) : base;
    if (i < solid) {
      ctx.fillStyle = color;
      ctx.fillRect(sx, sy, segW, segH);
      ctx.fillStyle = mixCss(color, '#ffffff', 0.55);
      ctx.fillRect(sx, sy, segW, 2);
      ctx.fillStyle = darken(color, 0.4);
      ctx.fillRect(sx, sy + segH - 1, segW, 1);
    } else if (i < ghost) {
      const gain = preview > value;
      ctx.fillStyle = gain ? '#ffffff' : '#ff4f3a';
      ctx.fillRect(sx, sy, segW, segH);
      ctx.fillStyle = gain ? darken(color, 0.5) : '#5a0f1e';
      ctx.fillRect(sx + 1, sy + 1, segW - 2, segH - 2);
    } else {
      ctx.fillStyle = '#241c48';
      ctx.fillRect(sx, sy, segW, segH);
      ctx.fillStyle = '#17112f';
      ctx.fillRect(sx, sy, segW, 1);
    }
  }
}

function mixCss(a: string, b: string, t: number): string {
  return `#${mix(rgb(a), rgb(b), t).toString(16).padStart(6, '0')}`;
}

/** Key-cap with a label after it. Returns the total width so hints can be chained. */
export function drawButtonHint(ctx: Ctx2D, button: string, label: string, x: number, y: number, color: string = UI.gold): number {
  const capW = Math.max(11, measureText(button) + 6);
  const px = Math.round(x);
  const py = Math.round(y);
  const cap = cached(`cap|${capW}|${color}`, () => {
    const b = new PixelBuffer(capW, 13);
    b.rect(1, 0, capW - 2, 13, rgb(UI.ink));
    b.rect(0, 1, capW, 11, rgb(UI.ink));
    b.rect(1, 1, capW - 2, 10, rgb(color));
    b.rect(2, 1, capW - 4, 1, rgb(mixCss(color, '#ffffff', 0.6)));
    b.rect(1, 10, capW - 2, 2, rgb(darken(color, 0.45)));
    return b;
  });
  blit(ctx, cap, px, py);
  drawText(ctx, button, px + capW / 2 + 0.5, py + 3, { align: 'center', color: luminance(color) > 0.5 ? UI.ink : '#ffffff' });
  drawText(ctx, label, px + capW + 4, py + 3, { color: UI.text, shadow: UI.ink });
  return capW + 4 + measureText(label);
}

/** Bouncing arrow. The tip points at x, y. */
export function drawCursor(ctx: Ctx2D, x: number, y: number, t: number, dir: 'right' | 'left' = 'right', color: string = UI.gold): void {
  const nudge = Math.floor(t * 5) % 2;
  const sign = dir === 'right' ? -1 : 1;
  const tipX = Math.round(x) + sign * nudge;
  const cy = Math.round(y);
  const column = (i: number, half: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(tipX + sign * i - (sign < 0 ? 1 : 0), cy - half, 1, half * 2 + 1);
  };
  for (let i = -1; i < 8; i++) column(i, i + 1, UI.ink);
  column(8, 8, UI.ink);
  for (let i = 0; i < 8; i++) {
    column(i, i, color);
    ctx.fillStyle = mixCss(color, '#ffffff', 0.6);
    ctx.fillRect(tipX + sign * i - (sign < 0 ? 1 : 0), cy - i, 1, 1);
  }
}

/** Glowing highlight behind the selected row. Marching corner ticks show focus. */
export function drawSelection(ctx: Ctx2D, x: number, y: number, w: number, h: number, t: number, color: string = UI.gold): void {
  const pulse = Math.floor(t * 6) % 4;
  const tone = [0.62, 0.52, 0.44, 0.52][pulse];
  ctx.fillStyle = darken(color, tone);
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = darken(color, tone - 0.2);
  for (let i = 0; i < w; i += 4) ctx.fillRect(x + ((i + Math.floor(t * 24)) % w), y + h - 2, 2, 1);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, 1);
  ctx.fillRect(x, y + h - 1, w, 1);
  ctx.fillRect(x, y, 1, h);
  ctx.fillRect(x + w - 1, y, 1, h);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, 4, 1);
  ctx.fillRect(x, y, 1, 4);
  ctx.fillRect(x + w - 4, y + h - 1, 4, 1);
  ctx.fillRect(x + w - 1, y + h - 4, 1, 4);
}

function insidePoly(points: readonly Point[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

const starPoints: Point[] = Array.from({ length: 10 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / 5;
  const r = i % 2 === 0 ? 1.08 : 0.74;
  return [Math.cos(a) * r, Math.sin(a) * r + 0.04] as const;
});
const hexPoints: Point[] = Array.from({ length: 6 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / 3;
  return [Math.cos(a) * 1.02, Math.sin(a)] as const;
});

/** Shape test in a -1..1 box. */
function insideShape(shape: LogoSpec['shape'], x: number, y: number): boolean {
  switch (shape) {
    case 'circle':
      return x * x + y * y <= 1;
    case 'diamond':
      return Math.abs(x) + Math.abs(y) <= 1.06 && Math.abs(x) <= 1 && Math.abs(y) <= 1;
    case 'hex':
      return insidePoly(hexPoints, x, y);
    case 'star':
      return insidePoly(starPoints, x, y);
    case 'shield': {
      if (y < -0.86 || y > 1) return false;
      const half = y < 0.1 ? 0.88 : 0.88 * Math.sqrt(Math.max(0, 1 - ((y - 0.1) / 0.9) ** 2));
      return Math.abs(x) <= half;
    }
    case 'banner': {
      if (y < -0.92 || y > 0.98 || Math.abs(x) > 0.8) return false;
      return y < 0.98 - (0.8 - Math.abs(x)) * 0.42;
    }
  }
}

function logoTones(uniform: Uniform): { field: string; edge: string; main: string; accent: string } {
  const field = uniform.primary;
  const candidates = [uniform.trim, uniform.secondary, '#ffffff', '#14102a'];
  const main =
    candidates.find((c) => colorDistance(c, field) > 0.38) ??
    candidates.reduce((a, b) => (colorDistance(a, field) > colorDistance(b, field) ? a : b));
  const accent =
    candidates.find((c) => c !== main && colorDistance(c, field) > 0.2 && colorDistance(c, main) > 0.2) ?? mixCss(main, field, 0.4);
  const edge = colorDistance(uniform.secondary, field) > 0.18 ? uniform.secondary : main;
  return { field, edge, main, accent };
}

const LOGO_DETAIL = { iconShare: { shield: 0.6, circle: 0.64, diamond: 0.5, star: 0.46, hex: 0.62, banner: 0.58 }, minShapeSize: 20 };

function buildLogo(spec: LogoSpec, uniform: Uniform, size: number): PixelBuffer {
  const b = new PixelBuffer(size + 2, size + 2);
  const tones = logoTones(uniform);
  const field = rgb(tones.field);
  const small = size < LOGO_DETAIL.minShapeSize;
  if (!small) {
    const half = size / 2;
    const rim = Math.max(1, Math.round(size / 16));
    const probe = (px: number, py: number) => insideShape(spec.shape, (px + 0.5 - half) / half, (py + 0.5 - half) / half);
    const depth = (px: number, py: number, r: number) =>
      probe(px - r, py) && probe(px + r, py) && probe(px, py - r) && probe(px, py + r) && probe(px - r + 1, py - r + 1) && probe(px + r - 1, py + r - 1);
    const shades = [mix(field, 0xffffff, 0.22), field, mix(field, 0x0b0814, 0.3)];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (!probe(x, y)) continue;
        let color: number;
        if (!depth(x, y, rim + 1)) color = x + y < size ? mix(rgb(tones.edge), 0xffffff, 0.25) : rgb(tones.edge);
        else if (!depth(x, y, rim + 2)) color = rgb(UI.ink);
        else color = ramp(shades, ((x + y * 1.6) / size) * 1.0, x, y);
        b.set(x + 1, y + 1, color);
      }
    }
    b.outline(rgb(UI.ink));
  }
  const rows = iconRows(spec.icon);
  const target = small ? size : size * LOGO_DETAIL.iconShare[spec.shape];
  const iconSize = target >= 16 ? 16 * Math.max(1, Math.round(target / 16)) : Math.max(8, Math.round(target));
  const smoothed = iconSize % 32 === 0 ? smoothIcon(rows) : null;
  const originX = Math.round((size + 2 - iconSize) / 2);
  const lift = spec.shape === 'shield' || spec.shape === 'banner' ? 0.06 : 0;
  const originY = Math.round((size + 2 - iconSize) / 2 - (small ? 0 : size * lift));
  const tone: Record<string, number> = { '#': rgb(tones.main), o: rgb(tones.accent), x: luminance(tones.main) < 0.25 ? mix(rgb(tones.field), 0xffffff, 0.6) : mix(rgb(tones.field), 0x0b0814, 0.78) };
  const read = (x: number, y: number): string => {
    if (x < 0 || y < 0 || x >= iconSize || y >= iconSize) return '.';
    if (smoothed) return smoothed[Math.floor((y * 32) / iconSize)][Math.floor((x * 32) / iconSize)];
    return rows[Math.floor(((y + 0.5) * 16) / iconSize)][Math.floor(((x + 0.5) * 16) / iconSize)];
  };
  for (let y = -1; y <= iconSize; y++) {
    for (let x = -1; x <= iconSize; x++) {
      const c = read(x, y);
      if (c !== '.') b.set(originX + x, originY + y, tone[c]);
      else if (read(x - 1, y) !== '.' || read(x + 1, y) !== '.' || read(x, y - 1) !== '.' || read(x, y + 1) !== '.') {
        b.set(originX + x, originY + y, rgb(UI.ink));
      }
    }
  }
  return b;
}

function smoothIcon(rows: string[]): string[] {
  const layers = ['#', 'o', 'x'].map((tone) => smoothDouble(rows.map((r) => [...r].map((c) => c === tone))));
  const solid = smoothDouble(rows.map((r) => [...r].map((c) => c !== '.')));
  return solid.map((row, y) =>
    row
      .map((on, x) => {
        if (!on) return '.';
        if (layers[2][y][x]) return 'x';
        if (layers[1][y][x]) return 'o';
        return '#';
      })
      .join(''),
  );
}

/** Team badge centered on cx, cy. Below 20 px only the icon is drawn. */
export function drawLogo(ctx: Ctx2D, spec: LogoSpec, uniform: Uniform, cx: number, cy: number, size: number): void {
  const px = Math.max(8, Math.round(size));
  const key = `logo|${spec.shape}|${spec.icon}|${uniform.primary}|${uniform.secondary}|${uniform.trim}|${px}`;
  blit(ctx, cached(key, () => buildLogo(spec, uniform, px)), cx - px / 2 - 1, cy - px / 2 - 1);
}

function buildStripes(): PixelBuffer {
  const s = UI.backdrop.stripe;
  const b = new PixelBuffer(VIEW.width + s * 2, VIEW.height);
  const tones = ['#1a1145', '#21165a', '#2a1c6e', '#35227f'].map(rgb);
  for (let y = 0; y < b.height; y++) {
    for (let x = 0; x < b.width; x++) {
      const band = (((x + y) % s) + s) % s;
      const lane = band < s / 2 ? 0.7 : 1.7;
      const glow = 1 - Math.abs(y - VIEW.height * 0.45) / (VIEW.height * 0.55);
      const edge = band < 1 || Math.abs(band - s / 2) < 1 ? 0.7 : 0;
      b.set(x, y, ramp(tones, lane * 0.8 + glow * 1.2 + edge - 0.5, x, y));
    }
  }
  return b;
}

function buildVignette(): PixelBuffer {
  const b = new PixelBuffer(VIEW.width, VIEW.height);
  for (let y = 0; y < b.height; y++) {
    const top = Math.max(0, 1 - y / 46);
    const bottom = Math.max(0, 1 - (VIEW.height - 1 - y) / 56);
    for (let x = 0; x < b.width; x++) {
      const side = Math.max(0, 1 - Math.min(x, b.width - 1 - x) / 40) * 0.6;
      if (Math.max(top, bottom, side) > bayer(x, y)) b.set(x, y, rgb(UI.ink));
    }
  }
  return b;
}

function buildMotif(kind: 'ball' | 'foot'): PixelBuffer {
  const b = new PixelBuffer(34, 34);
  const tone = rgb('#4a319c');
  if (kind === 'ball') {
    b.ellipse(17, 17, 15, 15, tone);
    const seam = rgb('#21165a');
    b.line(2, 17, 31, 17, seam);
    b.line(17, 2, 17, 31, seam);
    for (let y = 3; y < 31; y++) {
      const bend = 5 + Math.round(((y - 17) * (y - 17)) / 40);
      b.set(bend + 3, y, seam);
      b.set(30 - bend, y, seam);
    }
  } else {
    paintFoot(b, 1, 1, 32, 32, tone, rgb('#38257e'));
  }
  return b;
}

/** Full-screen animated background for menu scenes. t is in seconds. */
export function drawMenuBackdrop(ctx: Ctx2D, t: number): void {
  const s = UI.backdrop.stripe;
  const scroll = Math.floor(t * UI.backdrop.scrollSpeed) % s;
  blit(ctx, cached('menu|stripes', buildStripes), scroll - s, 0);
  const ball = cached('menu|ball', () => buildMotif('ball'));
  const foot = cached('menu|foot', () => buildMotif('foot'));
  const span = VIEW.height + 80;
  for (let i = 0; i < 12; i++) {
    const speed = UI.backdrop.motifSpeed * (0.7 + hash(i, 5) * 0.8);
    const y = VIEW.height + 40 - ((t * speed + hash(i, 9) * span) % span);
    const x = 14 + ((i * 41.3) % (VIEW.width - 20)) + Math.sin(t * 0.6 + i) * 6;
    ctx.drawImage(asImage(i % 3 === 0 ? foot : ball), Math.round(x - 17), Math.round(y - 17));
  }
  blit(ctx, cached('menu|vignette', buildVignette), 0, 0);
}

export { drawCredits, drawTitleLogo } from './title';
