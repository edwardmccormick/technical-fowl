import type { Ctx2D } from '../../gfx/canvas';
import { drawText } from '../../gfx/font';
import { THEMES } from '../../gfx/arena/themes';
import { resolveArenaId } from '../../gfx/arena';
import { darken } from '../../gfx/pixels';
import { UI, drawLogo } from '../../gfx/ui';
import { getTeam } from '../../meta';
import { VIEW } from '../../shared/projection';
import type { MatchSetup, PlayerSlot, Uniform } from '../../shared/types';
import type { App } from '../context';
import type { Scene } from '../scene';
import { CPU_COLOR, DIFFICULTY_LABELS, PAD_COLORS, brightTone, clashFreeUniforms, confirmLabel, drawTag, logoOf } from './common';
import { accepts, drawHints, drawPortrait, fitStyle } from './widgets';

const VERSUS = {
  holdTicks: 260,
  skipAfterTicks: 20,
  slideTicks: 22,
  slamTicks: 30,
  slant: 0.34,
  titleH: 22,
  logo: { dx: 132, y: 66, size: 72 },
  nameY: 108,
  birds: { y: 153, size: 56, gap: 104 },
  footerY: 246,
};

/** Ease-out from a side offset to zero. */
const slide = (ticks: number): number => {
  const k = Math.max(0, 1 - ticks / VERSUS.slideTicks);
  return Math.round(k * k * VIEW.width * 0.6);
};

export class VersusScene implements Scene {
  private ticks = 0;
  private readonly uniforms: [Uniform, Uniform];

  constructor(
    private readonly app: App,
    private readonly setup: MatchSetup,
    private readonly title: string,
    private readonly onDone: () => void,
  ) {
    this.uniforms = clashFreeUniforms(setup.teams);
  }

  enter(): void {
    this.app.audio.playMusic('title');
  }

  tick(): void {
    this.ticks++;
    if (this.ticks === VERSUS.slamTicks) this.app.audio.play('dunk');
    const skip = this.ticks > VERSUS.skipAfterTicks && accepts(this.app.input.menu('any'));
    if (skip) this.app.audio.play('menuConfirm');
    if (skip || this.ticks >= VERSUS.holdTicks) this.onDone();
  }

  render(ctx: Ctx2D): void {
    this.drawFields(ctx);
    const offset = slide(this.ticks);
    for (const side of [0, 1] as const) this.drawSide(ctx, side, side === 0 ? -offset : offset);
    this.drawVs(ctx);

    ctx.fillStyle = UI.ink;
    ctx.fillRect(0, 0, VIEW.width, VERSUS.titleH);
    ctx.fillRect(0, VERSUS.footerY, VIEW.width, VIEW.height - VERSUS.footerY);
    ctx.fillStyle = UI.gold;
    ctx.fillRect(0, VERSUS.titleH, VIEW.width, 1);
    ctx.fillRect(0, VERSUS.footerY - 1, VIEW.width, 1);
    drawText(ctx, this.title, VIEW.width / 2, 7, { font: 'big', align: 'center', color: '#fff6c8', color2: '#ff9d24' });
    const arena = THEMES[resolveArenaId(this.setup.arenaId)].name;
    drawText(ctx, arena, 10, VERSUS.footerY + 9, { color: '#b8a8f0' });
    drawText(ctx, `CPU: ${DIFFICULTY_LABELS[this.setup.difficulty]}`, VIEW.width - 10, VERSUS.footerY + 9, { align: 'right', color: '#b8a8f0' });
    const device = this.app.input.slots.find((d) => d !== null) ?? 'kb1';
    if (this.ticks > VERSUS.slamTicks) drawHints(ctx, [[confirmLabel(this.app.input, device), 'TIP OFF']], VIEW.width / 2, VERSUS.footerY + 6);
  }

  private drawFields(ctx: Ctx2D): void {
    const drift = Math.floor(this.ticks / 2) % 32;
    for (let y = 0; y < VIEW.height; y++) {
      const edge = Math.round(VIEW.width / 2 + (VIEW.height / 2 - y) * VERSUS.slant);
      this.uniforms.forEach((uniform, side) => {
        const lane = Math.floor((y + drift) / 16) % 2;
        ctx.fillStyle = darken(uniform.primary, lane ? 0.52 : 0.6);
        ctx.fillRect(side === 0 ? 0 : edge, y, side === 0 ? edge : VIEW.width - edge, 1);
      });
      ctx.fillStyle = UI.ink;
      ctx.fillRect(edge - 4, y, 8, 1);
      ctx.fillStyle = UI.gold;
      ctx.fillRect(edge - 2, y, 4, 1);
    }
  }

  private drawSide(ctx: Ctx2D, side: 0 | 1, dx: number): void {
    const team = this.setup.teams[side];
    const uniform = this.uniforms[side];
    const cx = VIEW.width / 2 + (side === 0 ? -1 : 1) * VERSUS.logo.dx + dx;
    drawLogo(ctx, logoOf(team.teamId), uniform, cx, VERSUS.logo.y, VERSUS.logo.size);
    const name = team.name.toUpperCase();
    const style = fitStyle(name, 206, [{ font: 'big', scale: 2 }, { font: 'big' }]);
    drawText(ctx, name, cx, VERSUS.nameY, { ...style, align: 'center', color: '#ffffff', color2: brightTone(uniform), outline: UI.ink, shadow: UI.ink });
    const city = getTeam(team.teamId)?.city;
    if (city) drawText(ctx, city, cx, VERSUS.nameY + 23, { align: 'center', color: '#e8e0ff', shadow: UI.ink });
    team.players.forEach((slot, i) => this.drawBird(ctx, slot, uniform, cx + (i === 0 ? -0.5 : 0.5) * VERSUS.birds.gap, side === 1));
  }

  private drawBird(ctx: Ctx2D, slot: PlayerSlot, uniform: Uniform, cx: number, flip: boolean): void {
    const { y, size } = VERSUS.birds;
    const human = slot.control.kind === 'human' ? slot.control.pad : null;
    const color = human === null ? CPU_COLOR : PAD_COLORS[human];
    drawPortrait(ctx, this.app.sprites, slot.athlete, uniform, Math.round(cx - size / 2), y, size, { frame: uniform.secondary, flip });
    drawTag(ctx, human === null ? 'CPU' : `P${human + 1}`, cx, y - 5, color);
    drawText(ctx, slot.athlete.name, cx, y + size + 7, { font: 'big', align: 'center', color: '#ffffff', outline: UI.ink });
    if (slot.athlete.nickname) drawText(ctx, `"${slot.athlete.nickname}"`, cx, y + size + 20, { align: 'center', color: UI.gold, shadow: UI.ink });
  }

  private drawVs(ctx: Ctx2D): void {
    if (this.ticks < VERSUS.slamTicks - 6) return;
    const landed = this.ticks >= VERSUS.slamTicks;
    const shake = landed && this.ticks < VERSUS.slamTicks + 10 ? (this.ticks % 2 ? 2 : -2) : 0;
    drawText(ctx, 'VS', VIEW.width / 2 + 12 + shake, landed ? 46 : 28, {
      font: 'big', scale: 4, align: 'center', color: '#fff6c8', color2: '#ff6a1c', outline: UI.ink, shadow: '#7a20a0',
    });
  }
}
