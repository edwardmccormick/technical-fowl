import type { AudioEngine } from '../../audio';
import { asImage, type Ctx2D } from '../../gfx/canvas';
import { drawText, measureText, type TextOptions } from '../../gfx/font';
import { darken } from '../../gfx/pixels';
import type { AthleteLook, SpriteSystem } from '../../gfx/sprites/api';
import { UI, barWidth, drawBar, drawButtonHint, drawCursor, drawPanel, drawSelection, type PanelStyle } from '../../gfx/ui';
import type { MenuInput } from '../../input';
import { VIEW } from '../../shared/projection';
import type { AthleteDef, Uniform } from '../../shared/types';
import type { App } from '../context';
import type { Scene } from '../scene';

export const WIDGETS = {
  header: { h: 26, textY: 4 },
  footer: { y: 251, h: 19, gap: 14 },
  menu: { rowH: 18, textDy: 5, padX: 10 },
  chooser: { arrowGap: 6 },
  table: { rowH: 11, headerH: 11 },
  dialog: { w: 272, lineH: 11, buttonW: 112, buttonH: 18, margin: 18 },
  dim: { base: 0.5, scanline: 0.45 },
} as const;

/** START works as confirm on every screen. */
export const accepts = (m: MenuInput): boolean => m.confirm || m.start;

export function mergeMenus(menus: readonly MenuInput[]): MenuInput {
  const out: MenuInput = { up: false, down: false, left: false, right: false, confirm: false, back: false, start: false };
  for (const menu of menus) for (const key of Object.keys(out) as (keyof MenuInput)[]) out[key] ||= menu[key];
  return out;
}

export function wrapText(text: string, width: number, opts: TextOptions = {}): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && measureText(next, opts) > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Wraps like wrapText, then narrows the lines so that no short word stands alone on the last one. */
export function wrapBalanced(text: string, width: number, opts: TextOptions = {}): string[] {
  let lines = wrapText(text, width, opts);
  for (let w = width - 4; w > width / 2; w -= 4) {
    const next = wrapText(text, w, opts);
    if (next.length > lines.length) break;
    lines = next;
  }
  return lines;
}

/** The largest of the given styles in which the text fits, else the last one. */
export function fitStyle(text: string, width: number, styles: readonly TextOptions[]): TextOptions {
  return styles.find((style) => measureText(text, style) <= width) ?? styles[styles.length - 1];
}

/** Moves an index by a step and wraps around. */
export const cycle = (index: number, step: number, count: number): number => (((index + step) % count) + count) % count;

/** Darkens the picture below an overlay and lays scanlines over it. */
export function drawDim(ctx: Ctx2D): void {
  ctx.save();
  ctx.fillStyle = UI.ink;
  ctx.globalAlpha = WIDGETS.dim.base;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.globalAlpha = WIDGETS.dim.scanline;
  for (let y = 0; y < VIEW.height; y += 2) ctx.fillRect(0, y, VIEW.width, 1);
  ctx.restore();
}

const STAR = ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.'];

export function drawStars(ctx: Ctx2D, x: number, y: number, lit: number, total: number): void {
  for (let i = 0; i < total; i++) {
    for (const [color, d] of [[UI.ink, 1], [i < lit ? UI.gold : '#4a3f80', 0]] as const) {
      ctx.fillStyle = color;
      STAR.forEach((row, j) => [...row].forEach((c, k) => c === '#' && ctx.fillRect(x + i * 10 + k + d, y + j + d, 1, 1)));
    }
  }
}

export function drawHeader(ctx: Ctx2D, title: string, right = ''): void {
  const { h, textY } = WIDGETS.header;
  ctx.fillStyle = UI.ink;
  ctx.fillRect(0, 0, VIEW.width, h);
  ctx.fillStyle = UI.goldDark;
  ctx.fillRect(0, h, VIEW.width, 1);
  ctx.fillStyle = UI.gold;
  ctx.fillRect(0, h + 1, VIEW.width, 1);
  drawText(ctx, title, 10, textY, { font: 'big', scale: 2, color: '#fff6c8', color2: '#ff9d24', shadow: '#5a1a4a' });
  if (right) drawText(ctx, right, VIEW.width - 10, textY + 7, { align: 'right', color: '#b8a8f0' });
}

export type Hint = readonly [button: string, label: string, color?: string];

export function drawHints(ctx: Ctx2D, hints: readonly Hint[], cx = VIEW.width / 2, y: number = WIDGETS.footer.y + 3): void {
  const { gap } = WIDGETS.footer;
  const width = (h: Hint) => Math.max(11, measureText(h[0]) + 6) + 4 + measureText(h[1]);
  const total = hints.reduce((sum, h) => sum + width(h), 0) + gap * (hints.length - 1);
  let x = Math.round(cx - total / 2);
  for (const [button, label, color] of hints) x += drawButtonHint(ctx, button, label, x, y, color) + gap;
}

export function drawFooter(ctx: Ctx2D, hints: readonly Hint[]): void {
  ctx.fillStyle = UI.ink;
  ctx.fillRect(0, WIDGETS.footer.y, VIEW.width, WIDGETS.footer.h);
  drawHints(ctx, hints);
}

function drawArrow(ctx: Ctx2D, x: number, cy: number, dir: 1 | -1, color: string): void {
  ctx.fillStyle = color;
  for (let i = 0; i < 4; i++) ctx.fillRect(dir > 0 ? x + i : x + 3 - i, cy - 3 + i, 1, 7 - i * 2);
}

export interface ChooserOptions {
  /** Shows the arrows in a bright color. */
  active?: boolean;
  color?: string;
  t?: number;
  font?: 'big' | 'small';
}

/** A value between two arrows, centered in the width. */
export function drawChooser(ctx: Ctx2D, value: string, x: number, y: number, w: number, opts: ChooserOptions = {}): void {
  const font = opts.font ?? 'big';
  const cy = y + (font === 'big' ? 4 : 3);
  const nudge = opts.active ? Math.floor((opts.t ?? 0) * 4) % 2 : 0;
  const arrow = opts.active ? UI.gold : '#5a4d94';
  drawArrow(ctx, x - nudge, cy, -1, arrow);
  drawArrow(ctx, x + w - 4 + nudge, cy, 1, arrow);
  drawText(ctx, value, x + w / 2, y, { font, align: 'center', color: opts.color ?? UI.text, shadow: UI.ink });
}

export interface MenuItem {
  id: string;
  label: string;
  /** With a value, left and right change the item and the row shows arrows. */
  value?: string;
  /** 0..10. Replaces the value text with a bar. */
  bar?: number;
  /** Plain text at the right end, without arrows. */
  note?: string;
  disabled?: boolean;
  /** Dims the row, but the cursor can still stop on it. */
  muted?: boolean;
  /** Overrides the value column width of the menu. */
  valueW?: number;
  /** Draws the label in gold: the main action of the screen. */
  accent?: boolean;
}

export type MenuEvent = { type: 'none' } | { type: 'back' } | { type: 'select' | 'left' | 'right'; id: string };

export interface MenuDrawOptions {
  rowH?: number;
  align?: 'left' | 'center';
  /** Width of the value column at the right. */
  valueW?: number;
  color?: string;
  /** Draw the bouncing cursors next to the row. Default true. */
  cursors?: boolean;
}

/** Vertical menu. Navigation skips disabled rows. */
export class MenuList {
  index: number;

  constructor(
    public items: MenuItem[],
    start?: string,
  ) {
    const wanted = items.findIndex((item) => item.id === start);
    this.index = wanted >= 0 ? wanted : Math.max(0, items.findIndex((item) => !item.disabled));
  }

  get current(): MenuItem {
    return this.items[this.index];
  }

  setItems(items: MenuItem[]): void {
    this.items = items;
    this.index = Math.min(this.index, items.length - 1);
  }

  handle(m: MenuInput, audio: Pick<AudioEngine, 'play'>): MenuEvent {
    const step = (m.down ? 1 : 0) - (m.up ? 1 : 0);
    if (step) {
      let next = this.index;
      do next = cycle(next, step, this.items.length);
      while (this.items[next].disabled && next !== this.index);
      if (next !== this.index) {
        this.index = next;
        audio.play('menuMove');
      }
      return { type: 'none' };
    }
    const { id, value, bar, disabled } = this.current;
    if (m.back) {
      audio.play('menuBack');
      return { type: 'back' };
    }
    if (disabled) return { type: 'none' };
    if ((m.left || m.right) && (value !== undefined || bar !== undefined)) {
      audio.play('menuMove');
      return { type: m.left ? 'left' : 'right', id };
    }
    if (accepts(m)) {
      audio.play('menuConfirm');
      return { type: 'select', id };
    }
    return { type: 'none' };
  }

  draw(ctx: Ctx2D, x: number, y: number, w: number, t: number, opts: MenuDrawOptions = {}): void {
    const rowH = opts.rowH ?? WIDGETS.menu.rowH;
    const { padX } = WIDGETS.menu;
    const textDy = Math.floor((rowH - 9) / 2);
    this.items.forEach((item, i) => {
      const top = y + i * rowH;
      const on = i === this.index;
      if (on) drawSelection(ctx, x, top, w, rowH - 1, t, opts.color);
      const color = item.disabled ? '#5a4d94' : on ? '#ffffff' : item.muted ? '#7c6eb4' : '#c4b8e8';
      const centered = opts.align === 'center';
      drawText(ctx, item.label, centered ? x + w / 2 : x + padX, top + textDy, {
        font: 'big',
        align: centered ? 'center' : 'left',
        color: item.accent && !on ? UI.gold : color,
        shadow: UI.ink,
      });
      const valueW = item.valueW ?? opts.valueW ?? 100;
      const vx = x + w - padX - valueW;
      if (item.bar !== undefined) drawBar(ctx, Math.round(vx + (valueW - barWidth()) / 2), top + Math.floor((rowH - 12) / 2), item.bar, { dim: !on });
      else if (item.value !== undefined) drawChooser(ctx, item.value, vx, top + textDy, valueW, { active: on, t, color });
      else if (item.note) drawText(ctx, item.note, x + w - padX, top + textDy + 1, { align: 'right', color: item.disabled || (item.muted && !on) ? '#6a5ca8' : UI.gold });
      if (on && opts.cursors !== false) {
        const cy = top + Math.floor((rowH - 1) / 2);
        drawCursor(ctx, x - 2, cy, t, 'right');
        drawCursor(ctx, x + w + 2, cy, t, 'left');
      }
    });
  }
}

export interface TableColumn {
  label: string;
  w: number;
  align?: 'left' | 'center' | 'right';
}

export interface TableRow {
  cells: string[];
  color?: string;
  /** Band behind the row. */
  fill?: string;
}

export function tableWidth(columns: readonly TableColumn[]): number {
  return columns.reduce((sum, c) => sum + c.w, 0);
}

export function drawStatTable(
  ctx: Ctx2D,
  x: number,
  y: number,
  columns: readonly TableColumn[],
  rows: readonly TableRow[],
  opts: { rowH?: number; headerColor?: string } = {},
): void {
  const rowH = opts.rowH ?? WIDGETS.table.rowH;
  const width = tableWidth(columns);
  const line = (cells: readonly string[], top: number, color: string) => {
    let cx = x;
    columns.forEach((col, i) => {
      const align = col.align ?? 'center';
      const at = align === 'left' ? cx + 3 : align === 'right' ? cx + col.w - 3 : cx + col.w / 2;
      drawText(ctx, cells[i] ?? '', at, top, { align, color, shadow: UI.ink });
      cx += col.w;
    });
  };
  line(columns.map((c) => c.label), y, opts.headerColor ?? '#9d90c4');
  rows.forEach((row, i) => {
    const top = y + WIDGETS.table.headerH + i * rowH;
    ctx.fillStyle = row.fill ?? (i % 2 ? '#1d1740' : '#282058');
    ctx.fillRect(x, top, width, rowH - 1);
    line(row.cells, top + Math.floor((rowH - 8) / 2), row.color ?? UI.text);
  });
}

export function athleteLook(athlete: AthleteDef, uniform: Uniform): AthleteLook {
  return { appearance: athlete.appearance, uniform, height: athlete.attrs.height, weight: athlete.attrs.weight, bigHead: false };
}

/** Portrait on a team-colored tile with a frame. */
export function drawPortrait(
  ctx: Ctx2D,
  sprites: SpriteSystem,
  athlete: AthleteDef,
  uniform: Uniform,
  x: number,
  y: number,
  size: number,
  opts: { frame?: string; dim?: boolean; flip?: boolean } = {},
): void {
  ctx.fillStyle = UI.ink;
  ctx.fillRect(x - 2, y - 2, size + 4, size + 4);
  ctx.fillStyle = opts.frame ?? '#6a5ca8';
  ctx.fillRect(x - 1, y - 1, size + 2, size + 2);
  const base = darken(uniform.primary, 0.45);
  for (let i = 0; i < size; i++) {
    ctx.fillStyle = darken(base, Math.floor((i / size) * 5) / 9);
    ctx.fillRect(x, y + i, size, 1);
  }
  const image = asImage(sprites.getPortrait(athleteLook(athlete, uniform), size));
  if (opts.flip) {
    ctx.save();
    ctx.translate(x + size, y);
    ctx.scale(-1, 1);
    ctx.drawImage(image, 0, 0);
    ctx.restore();
  } else ctx.drawImage(image, x, y);
  if (opts.dim) {
    ctx.fillStyle = UI.ink;
    for (let j = 0; j < size; j++) for (let i = j % 2; i < size; i += 2) ctx.fillRect(x + i, y + j, 1, 1);
  }
}

export interface ConfirmOptions {
  title: string;
  lines?: string[];
  yes?: string;
  no?: string;
  style?: PanelStyle;
  /** Input slot that answers. Default: any device. */
  slot?: number | 'any';
  onYes(): void;
  onNo?(): void;
}

/** Overlay question. It pops itself before it calls a handler. "No" is the default answer. */
export class ConfirmDialog implements Scene {
  readonly overlay = true;
  private yes = false;
  private ticks = 0;

  constructor(
    private readonly app: App,
    private readonly opts: ConfirmOptions,
  ) {}

  tick(): void {
    this.ticks++;
    const m = this.app.input.menu(this.opts.slot ?? 'any');
    if (m.left || m.right || m.up || m.down) {
      this.yes = !this.yes;
      this.app.audio.play('menuMove');
    } else if (m.back || accepts(m)) {
      const answer = this.yes && !m.back;
      this.app.audio.play(answer ? 'menuConfirm' : 'menuBack');
      this.app.scenes.pop();
      if (answer) this.opts.onYes();
      else this.opts.onNo?.();
    }
  }

  render(ctx: Ctx2D): void {
    const { w, lineH, buttonW, buttonH, margin } = WIDGETS.dialog;
    const lines = (this.opts.lines ?? []).flatMap((l) => wrapBalanced(l, w - 28));
    const h = 62 + lines.length * lineH;
    const x = (VIEW.width - w) / 2;
    const y = Math.round((VIEW.height - h) / 2);
    const t = this.ticks / 60;
    drawDim(ctx);
    drawPanel(ctx, x, y, w, h, { style: this.opts.style ?? 'red' });
    drawText(ctx, this.opts.title, VIEW.width / 2, y + 14, { font: 'big', align: 'center', color: '#ffffff', shadow: UI.ink });
    lines.forEach((l, i) => drawText(ctx, l, VIEW.width / 2, y + 30 + i * lineH, { align: 'center', color: '#ffd8d0', shadow: UI.ink }));
    const by = y + h - buttonH - 11;
    [this.opts.no ?? 'NO', this.opts.yes ?? 'YES'].forEach((label, i) => {
      const bx = x + (i === 0 ? margin : w - margin - buttonW);
      const on = this.yes === (i === 1);
      if (on) {
        drawSelection(ctx, bx, by, buttonW, buttonH, t);
        drawCursor(ctx, bx - 2, by + 9, t);
      }
      drawText(ctx, label, bx + buttonW / 2, by + 5, { font: 'big', align: 'center', color: on ? '#ffffff' : '#d89aa4', shadow: UI.ink });
    });
  }
}
