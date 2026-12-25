import type { SfxName } from '../../audio/sfx';
import { asImage, createCanvas, type Ctx2D } from '../../gfx/canvas';
import { drawText, measureText, type TextOptions } from '../../gfx/font';
import { silhouette } from '../../gfx/pixels';
import type { AthleteLook } from '../../gfx/sprites/api';
import { drawBall } from '../../gfx/sprites/ball';
import { UI, drawButtonHint, drawMenuBackdrop, drawPanel, drawSelection } from '../../gfx/ui';
import type { DeviceId, MenuInput } from '../../input';
import type { Profile } from '../../meta';
import { VIEW } from '../../shared/projection';
import type { AthleteDef, Uniform } from '../../shared/types';
import type { AnimId } from '../../sim/types';
import type { App } from '../context';
import type { Scene } from '../scene';
import { finalAttrs } from './model';

export const KIT = {
  header: { x: 10, y: 4, subY: 10, right: 470 },
  footerY: 254,
  hintGap: 12,
  toastTicks: 130,
  /** The toast covers the button hints, so it never hides content. */
  toastY: 249,
  dialog: { w: 260, optionH: 16, lineH: 11 },
  headerShadow: '#7a20a0',
};

const failedSaves = new WeakSet<App>();

/** Writes the save. If the write fails, every career screen shows a notice until a write succeeds. */
export function persistSave(app: App): boolean {
  const ok = app.persist();
  if (ok) failedSaves.delete(app);
  else failedSaves.add(app);
  return ok;
}

export const seconds = (app: App): number => app.ticks / 60;

export function fitText(text: string, maxWidth: number, opts: TextOptions = {}): string {
  if (measureText(text, opts) <= maxWidth) return text;
  let cut = text;
  while (cut && measureText(`${cut}..`, opts) > maxWidth) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}..`;
}

export function wrapText(text: string, maxWidth: number, opts: TextOptions = {}): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && measureText(next, opts) > maxWidth) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

export function drawLines(
  ctx: Ctx2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineH: number,
  opts: TextOptions = {},
): number {
  const lines = wrapText(text, maxWidth, opts);
  lines.forEach((line, i) => drawText(ctx, line, x, y + i * lineH, opts));
  return lines.length;
}

export function fillRect(ctx: Ctx2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function frameRect(ctx: Ctx2D, x: number, y: number, w: number, h: number, color: string): void {
  fillRect(ctx, x, y, w, 1, color);
  fillRect(ctx, x, y + h - 1, w, 1, color);
  fillRect(ctx, x, y, 1, h, color);
  fillRect(ctx, x + w - 1, y, 1, h, color);
}

export function drawHeader(ctx: Ctx2D, title: string, right = ''): void {
  const { x, y, subY } = KIT.header;
  drawText(ctx, title, x, y, {
    font: 'big',
    scale: 2,
    color: '#fff6c8',
    color2: '#ff9d24',
    outline: UI.ink,
    shadow: KIT.headerShadow,
  });
  if (right) drawText(ctx, right, KIT.header.right, subY, { font: 'big', align: 'right', color: UI.cool, shadow: UI.ink });
}

export type Hint = [button: string, label: string, color?: string];

const KEYBOARD_CAPS: Partial<Record<DeviceId, Record<string, string>>> = {
  kb1: { A: 'ENTER', B: 'ESC' },
  kb2: { A: 'NUM ENTER', B: 'BKSP' },
};

/** Hints name the buttons of a gamepad. For a keyboard the footer shows its menu keys instead. */
export function drawFooter(ctx: Ctx2D, app: App, all: Hint[]): void {
  const caps = KEYBOARD_CAPS[app.input.slots[0] ?? 'kb1'];
  const hints = caps
    ? all.filter(([button]) => button !== 'START').map(([button, ...rest]): Hint => [caps[button] ?? button, ...rest])
    : all;
  let width = -KIT.hintGap;
  for (const [button, label] of hints) width += Math.max(11, measureText(button) + 6) + 4 + measureText(label) + KIT.hintGap;
  let x = Math.round((VIEW.width - width) / 2);
  for (const [button, label, color] of hints) x += drawButtonHint(ctx, button, label, x, KIT.footerY, color) + KIT.hintGap;
}

export const HINT_OK = (label: string): Hint => ['A', label];
export const HINT_BACK = (label = 'BACK'): Hint => ['B', label, '#ff4f3a'];
export const HINT_DPAD = (label: string): Hint => ['<>', label, '#8f86c8'];

/** Check mark, 9x8 px. */
export function drawCheck(ctx: Ctx2D, x: number, y: number, color: string = UI.good): void {
  const dots = [[0, 3], [1, 4], [2, 5], [3, 6], [4, 5], [5, 4], [6, 3], [7, 2], [8, 1]];
  for (const [dx, dy] of dots) fillRect(ctx, x + dx - 1, y + dy - 1, 3, 4, UI.ink);
  for (const [dx, dy] of dots) fillRect(ctx, x + dx, y + dy, 1, 2, color);
}

/** Padlock, 9x10 px. */
export function drawLock(ctx: Ctx2D, x: number, y: number, color: string = UI.textDim): void {
  fillRect(ctx, x + 2, y, 5, 1, color);
  fillRect(ctx, x + 1, y + 1, 2, 4, color);
  fillRect(ctx, x + 6, y + 1, 2, 4, color);
  fillRect(ctx, x, y + 4, 9, 6, color);
  fillRect(ctx, x + 4, y + 6, 1, 2, UI.ink);
}

/** Small arrows on both sides of an adjustable value. */
export function drawArrows(ctx: Ctx2D, left: number, right: number, cy: number, t: number, active: boolean): void {
  const nudge = active ? Math.floor(t * 4) % 2 : 0;
  const color = active ? UI.gold : '#5d50a0';
  for (let i = 0; i < 4; i++) {
    fillRect(ctx, left - nudge + i, cy - i, 1, i * 2 + 1, color);
    fillRect(ctx, right + nudge - i, cy - i, 1, i * 2 + 1, color);
  }
}

export function drawScrollbar(ctx: Ctx2D, x: number, y: number, h: number, first: number, visible: number, total: number): void {
  if (total <= visible) return;
  fillRect(ctx, x, y, 4, h, UI.ink);
  const size = Math.max(10, Math.round((h * visible) / total));
  const top = Math.round(((h - size) * first) / (total - visible));
  fillRect(ctx, x + 1, y + top + 1, 2, size - 2, UI.gold);
}

export function lookOf(profile: Profile, uniform: Uniform): AthleteLook {
  const attrs = finalAttrs(profile);
  return {
    appearance: profile.appearance,
    uniform,
    height: attrs.height,
    weight: attrs.weight,
    bigHead: profile.perks.includes('bigHead'),
  };
}

export function athleteLook(athlete: AthleteDef, uniform: Uniform): AthleteLook {
  return {
    appearance: athlete.appearance,
    uniform,
    height: athlete.attrs.height,
    weight: athlete.attrs.weight,
    bigHead: false,
  };
}

export function drawPortrait(ctx: Ctx2D, app: App, look: AthleteLook, x: number, y: number, size: number, shade?: string): void {
  const surface = app.sprites.getPortrait(look, size);
  ctx.drawImage(asImage(shade ? silhouette(surface, shade) : surface), Math.round(x), Math.round(y));
}

/** Shrinks the body if the standing sprite is taller than maxHeight, so the head and the feet both show. */
export function fitLook(app: App, look: AthleteLook, maxHeight: number): AthleteLook {
  const standing = app.sprites.getFrame(look, { anim: 'stand', t: 0, dur: 0, variant: 0, facing: 1, hasBall: false });
  if (standing.ay <= maxHeight) return look;
  return { ...look, bodyScale: Math.floor((maxHeight / standing.ay) * 50) / 50 };
}

export interface PreviewStep {
  anim: AnimId;
  seconds: number;
  variant?: number;
  ball?: boolean;
  /** Peak height of the jump, in sprite pixels. */
  rise?: number;
}

export const SHOWCASE: PreviewStep[] = [
  { anim: 'dribbleStand', seconds: 2.6, ball: true },
  { anim: 'dunk', seconds: 1.15, variant: 2, ball: true, rise: 22 },
  { anim: 'stand', seconds: 1.4 },
  { anim: 'celebrate', seconds: 2 },
  { anim: 'dribbleStand', seconds: 1.8, ball: true },
  { anim: 'dunk', seconds: 1.15, variant: 3, ball: true, rise: 22 },
  { anim: 'defend', seconds: 1.4 },
  { anim: 'jumpShot', seconds: 0.9, ball: true, rise: 14 },
];
export const IDLE: PreviewStep[] = [{ anim: 'stand', seconds: 4 }];
export const HOOPING: PreviewStep[] = [{ anim: 'dribbleStand', seconds: 4, ball: true }];
export const PARTY: PreviewStep[] = [{ anim: 'celebrate', seconds: 2 }];

const LOOPS: ReadonlySet<AnimId> = new Set<AnimId>(['stand', 'dribbleStand', 'defend', 'run', 'celebrate']);
const BALL_RADIUS = 6;

export interface BirdOptions {
  scale?: number;
  facing?: 1 | -1;
  shade?: string;
  shadow?: boolean;
}

/** The step of a preview loop at time t, with the jump height in sprite pixels. */
export function previewAt(steps: readonly PreviewStep[], t: number): { step: PreviewStep; local: number; lift: number } {
  let local = t % steps.reduce((sum, step) => sum + step.seconds, 0);
  let step = steps[0];
  for (step of steps) {
    if (local < step.seconds) break;
    local -= step.seconds;
  }
  const lift = step.rise ? Math.round(Math.sin(Math.min(1, local / step.seconds) * Math.PI) * step.rise) : 0;
  return { step, local, lift };
}

/** Draws an animated athlete. x, y is the floor point between the feet. */
export function drawBird(
  ctx: Ctx2D,
  app: App,
  look: AthleteLook,
  x: number,
  y: number,
  steps: readonly PreviewStep[],
  t: number,
  opts: BirdOptions = {},
): void {
  const scale = opts.scale ?? 1;
  const facing = opts.facing ?? 1;
  const { step, local, lift } = previewAt(steps, t);
  const dur = LOOPS.has(step.anim) ? 0 : step.seconds;
  const frame = app.sprites.getFrame(look, {
    anim: step.anim,
    t: local,
    dur,
    variant: step.variant ?? 0,
    facing,
    hasBall: step.ball ?? false,
  });
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(x), Math.round(y));
  ctx.scale(scale, scale);
  if (opts.shadow !== false) {
    const half = 20 - Math.round(lift / 4);
    for (let i = -3; i <= 3; i++) {
      const w = Math.round(half * Math.sqrt(1 - (i * i) / 12.5));
      fillRect(ctx, -w, i, w * 2, 1, 'rgba(6,3,18,0.55)');
    }
  }
  const paintBall = () => {
    if (step.ball && frame.ball) drawBall(ctx, frame.ball.dx, frame.ball.dy - lift, BALL_RADIUS, t * 5);
  };
  if (frame.ball?.behind) paintBall();
  const image = opts.shade ? silhouette(frame.canvas, opts.shade) : frame.canvas;
  ctx.drawImage(asImage(image), -frame.ax, -frame.ay - lift);
  if (!frame.ball?.behind) paintBall();
  ctx.restore();
}

/** Runs draw with everything outside the rectangle cut off. */
export function clipped(ctx: Ctx2D, x: number, y: number, w: number, h: number, draw: () => void): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  draw();
  ctx.restore();
}

let dimmer: ReturnType<typeof createCanvas>['canvas'] | null = null;

/** Checkerboard shade over the scene below an overlay. */
export function drawDimmer(ctx: Ctx2D): void {
  if (!dimmer) {
    const { canvas, ctx: c } = createCanvas(VIEW.width, VIEW.height);
    c.fillStyle = 'rgba(8,4,24,0.6)';
    c.fillRect(0, 0, VIEW.width, VIEW.height);
    c.fillStyle = UI.ink;
    for (let y = 0; y < VIEW.height; y++) for (let x = y % 2; x < VIEW.width; x += 2) c.fillRect(x, y, 1, 1);
    dimmer = canvas;
  }
  ctx.drawImage(asImage(dimmer), 0, 0);
}

export abstract class CareerScene implements Scene {
  protected frames = 0;
  private toast: { text: string; until: number; color: string } | null = null;

  constructor(protected readonly app: App) {}

  protected get t(): number {
    return seconds(this.app);
  }

  tick(): void {
    this.frames++;
    this.onMenu(this.app.input.menu('any'));
  }

  render(ctx: Ctx2D): void {
    drawMenuBackdrop(ctx, this.t);
    this.draw(ctx);
    this.drawNotices(ctx);
  }

  protected abstract onMenu(menu: MenuInput): void;
  protected abstract draw(ctx: Ctx2D): void;

  protected play(name: SfxName): void {
    this.app.audio.play(name);
  }

  protected say(text: string, color: string = UI.gold): void {
    this.toast = { text, until: this.frames + KIT.toastTicks, color };
  }

  /** Moves a cursor and plays the tick sound. */
  protected step(index: number, delta: number, count: number, wrap = true): number {
    const next = wrap ? (index + delta + count) % count : Math.min(count - 1, Math.max(0, index + delta));
    if (next !== index) this.play('menuMove');
    return next;
  }

  protected leave(): void {
    this.play('menuBack');
    this.app.scenes.pop();
  }

  private drawNotices(ctx: Ctx2D): void {
    if (this.toast && this.frames < this.toast.until) {
      const w = measureText(this.toast.text, { font: 'big' }) + 22;
      drawPanel(ctx, Math.round((VIEW.width - w) / 2), KIT.toastY, w, 21, { style: 'dark' });
      drawText(ctx, this.toast.text, VIEW.width / 2, KIT.toastY + 6, { font: 'big', align: 'center', color: this.toast.color, shadow: UI.ink });
    }
    if (failedSaves.has(this.app)) {
      drawPanel(ctx, 366, 0, 114, 19, { style: 'red' });
      drawText(ctx, 'SAVE FAILED!', 423, 6, { align: 'center', color: this.app.ticks % 40 < 28 ? '#ffffff' : UI.gold, shadow: UI.ink });
    }
  }
}

export interface DialogOption {
  label: string;
  /** Runs after the dialog closes. */
  run?: () => void;
}

export interface DialogSpec {
  title: string;
  text: string;
  options: DialogOption[];
  selected?: number;
  danger?: boolean;
}

export class DialogScene extends CareerScene {
  readonly overlay = true;
  private selected: number;

  constructor(
    app: App,
    private readonly spec: DialogSpec,
  ) {
    super(app);
    this.selected = spec.selected ?? 0;
  }

  protected onMenu(m: MenuInput): void {
    const { options } = this.spec;
    if (m.up || m.left) this.selected = this.step(this.selected, -1, options.length);
    else if (m.down || m.right) this.selected = this.step(this.selected, 1, options.length);
    else if (m.confirm || m.start) {
      this.play('menuConfirm');
      this.app.scenes.pop();
      options[this.selected].run?.();
    } else if (m.back) this.leave();
  }

  render(ctx: Ctx2D): void {
    drawDimmer(ctx);
    this.draw(ctx);
  }

  protected draw(ctx: Ctx2D): void {
    const { w, optionH, lineH } = KIT.dialog;
    const { title, text, options, danger } = this.spec;
    const lines = wrapText(text, w - 32);
    const h = 26 + lines.length * lineH + options.length * optionH + 10;
    const x = (VIEW.width - w) / 2;
    const y = Math.round((VIEW.height - h) / 2);
    drawPanel(ctx, x, y, w, h, { style: danger ? 'red' : 'steel', title });
    lines.forEach((line, i) => drawText(ctx, line, VIEW.width / 2, y + 17 + i * lineH, { align: 'center', color: UI.text, shadow: UI.ink }));
    const top = y + 24 + lines.length * lineH;
    options.forEach((option, i) => {
      const on = i === this.selected;
      const rowY = top + i * optionH;
      if (on) drawSelection(ctx, x + 40, rowY, w - 80, optionH - 1, this.t);
      drawText(ctx, option.label, VIEW.width / 2, rowY + 3, {
        font: 'big',
        align: 'center',
        color: on ? '#ffffff' : UI.textDim,
        shadow: UI.ink,
      });
    });
  }
}
