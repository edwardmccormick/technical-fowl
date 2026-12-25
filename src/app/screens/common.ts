import type { Ctx2D } from '../../gfx/canvas';
import { drawText } from '../../gfx/font';
import { HUD } from '../../gfx/hud';
import { matchUniforms } from '../../gfx/matchRenderer';
import { darken, lighten, luminance } from '../../gfx/pixels';
import { UI, drawMenuBackdrop } from '../../gfx/ui';
import type { DeviceId, InputManager } from '../../input';
import { SPECIES, getTeam } from '../../meta';
import type { AthleteDef, Difficulty, HeadId, LogoSpec, TeamSetup, Uniform } from '../../shared/types';
import type { GameState } from '../../sim/types';
import type { App } from '../context';
import type { Scene } from '../scene';
import type { Hint } from './widgets';

export const PAD_COLORS: readonly string[] = HUD.padColors;
export const CPU_COLOR: string = HUD.cpuColor;
export const HOT = '#ff5a4a';

export const DIFFICULTIES: readonly Difficulty[] = ['rookie', 'pro', 'allstar', 'legend'];
export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  rookie: 'FLEDGLING',
  pro: 'PRO',
  allstar: 'ALL-STAR',
  legend: 'APEX BIRD',
};

export const QUARTER_LENGTHS = [60, 120, 180, 240] as const;

export const minutes = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** Steps through a list of options. A value that is not in the list counts as the first option. */
export function stepOption<T>(options: readonly T[], value: T, step: number): T {
  const at = Math.max(0, options.indexOf(value));
  return options[(at + step + options.length) % options.length];
}

/** Base for full-screen menu scenes: animation clock, title music, shared backdrop, last used device. */
export abstract class MenuScene implements Scene {
  protected ticks = 0;
  protected device: DeviceId;

  constructor(protected readonly app: App) {
    this.device = app.input.slots.find((d) => d !== null) ?? 'kb1';
  }

  protected get t(): number {
    return this.app.ticks / 60;
  }

  enter(): void {
    this.app.audio.playMusic('title');
  }

  resume(): void {
    this.app.audio.playMusic('title');
  }

  tick(): void {
    this.ticks++;
    this.device = this.app.input.deviceJustPressedAnything()[0] ?? this.device;
    this.update();
  }

  protected abstract update(): void;

  render(ctx: Ctx2D): void {
    drawMenuBackdrop(ctx, this.t);
    this.draw(ctx);
  }

  protected abstract draw(ctx: Ctx2D): void;
}

const isPad = (device: DeviceId): boolean => device.startsWith('gp');

export function confirmLabel(input: InputManager, device: DeviceId): string {
  return isPad(device) ? 'A' : device === 'kb1' ? 'ENTER' : input.describeBinding(device, 'shoot');
}

export function backLabel(device: DeviceId): string {
  return isPad(device) ? 'B' : device === 'kb1' ? 'ESC' : 'BKSP';
}

export function deviceName(device: DeviceId): string {
  return isPad(device) ? `GAMEPAD ${Number(device.slice(2)) + 1}` : device === 'kb1' ? 'KEYBOARD LEFT' : 'KEYBOARD RIGHT';
}

export function moveLabel(input: InputManager, device: DeviceId): string {
  if (isPad(device)) return 'STICK';
  const keys = (['up', 'left', 'down', 'right'] as const).map((a) => input.describeBinding(device, a));
  if (keys.join() === 'UP,LEFT,DOWN,RIGHT') return 'ARROWS';
  return keys.every((k) => k.length === 1) ? keys.join('') : keys[0];
}

export function menuHints(input: InputManager, device: DeviceId, confirm = 'SELECT', back = 'BACK'): Hint[] {
  return [
    [confirmLabel(input, device), confirm],
    [backLabel(device), back, HOT],
  ];
}

/** A tone of the uniform that is readable on the dark panels. */
export function brightTone(uniform: Uniform): string {
  const pick = [uniform.primary, uniform.secondary].find((c) => luminance(c) > 0.28) ?? lighten(uniform.primary, 0.45);
  return luminance(pick) < 0.45 ? lighten(pick, 0.3) : pick;
}

/** Colors that the match renderer will use for the two teams. */
export function clashFreeUniforms(teams: readonly [Pick<TeamSetup, 'uniform'>, Pick<TeamSetup, 'uniform'>]): [Uniform, Uniform] {
  return matchUniforms({ setup: { teams } } as unknown as GameState);
}

const FALLBACK_LOGO: LogoSpec = { shape: 'circle', icon: 'star' };

export function logoOf(teamId: string): LogoSpec {
  return getTeam(teamId)?.logo ?? FALLBACK_LOGO;
}

export function speciesOf(athlete: AthleteDef): (typeof SPECIES)[HeadId] {
  return SPECIES[athlete.appearance.headId as HeadId] ?? SPECIES.mallard;
}

/** Band in the team colors, for panel headers. */
export function drawTeamBand(ctx: Ctx2D, uniform: Uniform, x: number, y: number, w: number, h: number): void {
  const base = luminance(uniform.primary) > 0.55 ? darken(uniform.primary, 0.45) : uniform.primary;
  ctx.fillStyle = darken(base, 0.35);
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = base;
  ctx.fillRect(x, y, w, Math.ceil(h * 0.55));
  ctx.fillStyle = uniform.secondary;
  ctx.fillRect(x, y + h - 1, w, 1);
}

/** Small colored tab with a player tag, such as P1 or CPU. */
export function drawTag(ctx: Ctx2D, label: string, x: number, y: number, color: string): void {
  const w = label.length * 6 + 5;
  ctx.fillStyle = UI.ink;
  ctx.fillRect(Math.round(x - w / 2) - 1, y - 1, w + 2, 11);
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x - w / 2), y, w, 9);
  drawText(ctx, label, x + 0.5, y + 1, { align: 'center', color: UI.ink });
}
