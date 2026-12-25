import type { Uniform } from '../../shared/types';
import { VIEW } from '../../shared/projection';
import type { GameState, PlayerState, TeamId } from '../../sim/types';
import type { Ctx2D, Surface } from '../canvas';
import { drawText, measureText } from '../font';
import { PixelBuffer, bayer, blit, colorDistance, darken, lighten, luminance, rgb } from '../pixels';
import { UI, drawPanel } from '../ui';

export const HUD = {
  board: { x: 154, y: 3, teamW: 56, clockW: 60, h: 37 },
  meter: { w: 112, h: 18, margin: 4, top: 3, gap: 1, segments: 24 },
  shotClockWarn: 5,
  /** A shot clock rule of this many seconds or more means "off". */
  shotClockOff: 99,
  clockWarn: 10,
  callout: { y: 54, seconds: 1.5, slamSeconds: 0.07, maxWidth: 460 },
  indicatorMinY: 60,
  fryer: { player: 'ON FRYER!', team: 'TEAM FRYER', period: 2, show: 1.1 },
  edgeMargin: 14,
  /** Feet closer than this to a screen edge count as off screen. */
  offScreen: 6,
  edgeRowGap: 13,
  padColors: ['#ffd650', '#46d7ff', '#ff6ab0', '#8cf05a', '#ff9a4a', '#b89aff', '#f0f0f0', '#6af0c8'],
  cpuColor: '#a8a2c4',
} as const;

export interface PlayerAnchor {
  /** Screen position of the feet. */
  x: number;
  y: number;
  /** Screen y of the top of the head. */
  headY: number;
}

export interface Callout {
  text: string;
  team: TeamId | -1;
  age: number;
}

export function periodLabel(period: number, periods: number): string {
  if (period > periods) return period - periods === 1 ? 'OT' : `${period - periods}OT`;
  return ['1ST', '2ND', '3RD'][period - 1] ?? `${period}TH`;
}

export function clockLabel(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

export function controlTag(p: PlayerState): { label: string; color: string } {
  const c = p.slot.control;
  if (c.kind === 'cpu') return { label: 'CPU', color: HUD.cpuColor };
  return { label: `P${c.pad + 1}`, color: HUD.padColors[c.pad % HUD.padColors.length] };
}

function inkOn(uniform: Uniform): string {
  const options = [uniform.trim, uniform.secondary, '#ffffff', '#14102a'];
  return options.find((c) => colorDistance(c, uniform.primary) > 0.42) ?? (luminance(uniform.primary) > 0.5 ? '#14102a' : '#ffffff');
}

/** A tone of the team color that stays readable on dark panels. */
function brightTone(uniform: Uniform): string {
  const pick = luminance(uniform.primary) > 0.28 ? uniform.primary : luminance(uniform.secondary) > 0.28 ? uniform.secondary : lighten(uniform.primary, 0.45);
  return luminance(pick) < 0.42 ? lighten(pick, 0.25) : pick;
}

const FLAME_A = ['..#....', '..##...', '.###.#.', '.######', '##oo###', '#oooo##', '#ooooo#', '.#ooo#.', '..###..'];
const FLAME_B = ['....#..', '...##..', '.#.###.', '######.', '###oo##', '##oooo#', '#ooooo#', '.#ooo#.', '..###..'];
const art = new Map<string, Surface>();

function flameIcon(frame: number): Surface {
  const key = `flame${frame}`;
  let s = art.get(key);
  if (!s) {
    const b = new PixelBuffer(9, 11);
    (frame ? FLAME_B : FLAME_A).forEach((row, y) => [...row].forEach((c, x) => c !== '.' && b.set(x + 1, y + 1, rgb(c === 'o' ? '#ffe860' : '#ff5a1c'))));
    b.outline(rgb(UI.ink));
    s = b.toSurface();
    art.set(key, s);
  }
  return s;
}

function arrowIcon(color: string, dir: 'down' | 'left' | 'right'): Surface {
  const key = `arrow|${color}|${dir}`;
  let s = art.get(key);
  if (!s) {
    const b = new PixelBuffer(11, 11);
    for (let i = 0; i < 5; i++) {
      for (let j = -(4 - i); j <= 4 - i; j++) {
        const tone = rgb(i === 0 ? lighten(color, 0.6) : color);
        if (dir === 'down') b.set(5 + j, 2 + i, tone);
        else if (dir === 'right') b.set(3 + i, 5 + j, tone);
        else b.set(7 - i, 5 + j, tone);
      }
    }
    b.outline(rgb(UI.ink));
    s = b.toSurface();
    art.set(key, s);
  }
  return s;
}

function band(width: number, height: number, color: string): Surface {
  const key = `band|${width}|${height}|${color}`;
  let s = art.get(key);
  if (!s) {
    const b = new PixelBuffer(width, height);
    const dark = rgb(darken(color, 0.72));
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const fade = Math.min(x, width - 1 - x) / 46;
        if (fade <= bayer(x, y)) continue;
        b.set(x, y, y < 2 || y >= height - 2 ? rgb(color) : dark);
      }
    }
    s = b.toSurface();
    art.set(key, s);
  }
  return s;
}

export interface Hud {
  drawIndicators(ctx: Ctx2D, state: GameState, anchors: PlayerAnchor[], t: number): void;
  drawBoard(ctx: Ctx2D, state: GameState, uniforms: [Uniform, Uniform], t: number): void;
  drawCallout(ctx: Ctx2D, callout: Callout | null, uniforms: [Uniform, Uniform]): void;
  drawPeriodBanner(ctx: Ctx2D, state: GameState, uniforms: [Uniform, Uniform]): void;
}

function drawMeter(ctx: Ctx2D, state: GameState, p: PlayerState, uniform: Uniform, t: number): void {
  const m = HUD.meter;
  const rightSide = p.team === 1;
  const x = rightSide ? VIEW.width - m.margin - m.w : m.margin;
  const y = m.top + (p.idx & 1) * (m.h + m.gap);
  ctx.fillStyle = UI.ink;
  ctx.fillRect(x, y, m.w, m.h);
  ctx.fillStyle = p.hasBall ? darken(uniform.primary, 0.35) : '#1a1438';
  ctx.fillRect(x + 1, y + 1, m.w - 2, m.h - 2);
  ctx.fillStyle = brightTone(uniform);
  ctx.fillRect(rightSide ? x + m.w - 3 : x + 1, y + 1, 2, m.h - 2);

  const tag = controlTag(p);
  const tagW = 21;
  const tagX = rightSide ? x + m.w - 5 - tagW : x + 5;
  ctx.fillStyle = tag.color;
  ctx.fillRect(tagX, y + 2, tagW, 9);
  drawText(ctx, tag.label, tagX + tagW / 2 + 0.5, y + 3, { align: 'center', color: UI.ink });
  const nameX = rightSide ? tagX - 3 : tagX + tagW + 3;
  const cooking = p.onFire && t % HUD.fryer.period < HUD.fryer.show;
  const title = cooking ? HUD.fryer.player : p.slot.athlete.name.slice(0, 12);
  drawText(ctx, title, nameX, y + 3, { align: rightSide ? 'right' : 'left', color: cooking ? '#ffe860' : '#ffffff', shadow: UI.ink });
  if (p.onFire) blit(ctx, flameIcon(Math.floor(t * 8) % 2), rightSide ? x + 2 : x + m.w - 11, y);

  if (p.slot.perks.includes('hideTurbo')) return;
  const barX = x + 5;
  const barY = y + m.h - 6;
  const free = p.onFire || state.setup.modifiers.unlimitedTurbo;
  const filled = free ? m.segments : Math.round(p.turbo * m.segments);
  const low = p.turbo < 0.25 && !free;
  for (let i = 0; i < m.segments; i++) {
    const slot = rightSide ? m.segments - 1 - i : i;
    const sx = barX + slot * 4;
    const on = i < filled;
    let color = '#33285c';
    if (on) {
      if (free) color = ['#ffe860', '#ffb52e', '#ff7a1c'][(i + Math.floor(t * 14)) % 3];
      else if (low) color = Math.floor(t * 8) % 2 ? '#ff4f3a' : '#a82a2a';
      else color = p.turboOn ? '#d8ffff' : i > m.segments * 0.66 ? '#5af07a' : i > m.segments * 0.33 ? '#c8e83c' : '#ffb52e';
    }
    ctx.fillStyle = color;
    ctx.fillRect(sx, barY, 3, 4);
    if (on) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx, barY, 3, 1);
    }
  }
}

export function createHud(): Hud {
  return {
    drawBoard(ctx, state, uniforms, t) {
      for (const p of state.players) drawMeter(ctx, state, p, uniforms[p.team], t);
      const b = HUD.board;
      const total = b.teamW * 2 + b.clockW;
      ctx.fillStyle = UI.ink;
      ctx.fillRect(b.x, b.y - 1, total, b.h + 2);
      ctx.fillRect(b.x - 1, b.y, total + 2, b.h);
      ctx.fillStyle = '#c8922c';
      ctx.fillRect(b.x, b.y, total, b.h);
      ctx.fillStyle = '#ffe08a';
      ctx.fillRect(b.x, b.y, total, 1);
      ctx.fillStyle = UI.ink;
      ctx.fillRect(b.x + 1, b.y + 1, total - 2, b.h - 2);

      for (const team of [0, 1] as const) {
        const u = uniforms[team];
        const x = team === 0 ? b.x + 2 : b.x + b.teamW + b.clockW + 1;
        const w = b.teamW - 3;
        ctx.fillStyle = u.primary;
        ctx.fillRect(x, b.y + 2, w, 13);
        ctx.fillStyle = lighten(u.primary, 0.35);
        ctx.fillRect(x, b.y + 2, w, 1);
        ctx.fillStyle = darken(u.primary, 0.35);
        ctx.fillRect(x, b.y + 14, w, 1);
        const ink = inkOn(u);
        drawText(ctx, state.setup.teams[team].abbr, x + w / 2, b.y + 4, { font: 'big', align: 'center', color: ink, shadow: luminance(ink) > 0.45 ? UI.ink : null });
        ctx.fillStyle = '#120d2a';
        ctx.fillRect(x, b.y + 16, w, b.h - 18);
        drawText(ctx, String(state.score[team]), x + w / 2, b.y + 17, { font: 'big', scale: 2, align: 'center', color: '#fff6d8', color2: '#ffc83a' });
        if (state.possession === team) {
          const on = Math.floor(t * 3) % 4 !== 3;
          ctx.fillStyle = on ? '#ff8a34' : '#8c3a10';
          ctx.fillRect(team === 0 ? x + w - 5 : x + 1, b.y + 23, 4, 4);
        }
        if (state.teamFire[team].active) {
          const label = `${HUD.fryer.team} ${Math.ceil(state.teamFire[team].secondsLeft)}`;
          const labelW = measureText(label) + 16;
          const lx = team === 0 ? b.x : b.x + total - labelW;
          ctx.fillStyle = UI.ink;
          ctx.fillRect(lx, b.y + b.h, labelW, 11);
          blit(ctx, flameIcon(Math.floor(t * 8) % 2), lx + 1, b.y + b.h - 1);
          drawText(ctx, label, lx + 13, b.y + b.h + 2, { color: Math.floor(t * 6) % 2 ? '#ffe860' : '#ffb52e' });
        } else {
          for (let i = 0; i < Math.min(3, state.teamFire[team].coopStreak); i++) {
            ctx.fillStyle = '#ff8a1c';
            ctx.fillRect(x + 2 + i * 5, b.y + b.h - 4, 4, 2);
          }
        }
      }

      const cx = b.x + b.teamW + b.clockW / 2;
      const left = b.x + b.teamW;
      ctx.fillStyle = '#1d1740';
      ctx.fillRect(left, b.y + 2, b.clockW, b.h - 4);
      drawText(ctx, periodLabel(state.period, state.setup.rules.periods), cx, b.y + 3, { align: 'center', color: '#b8a8f0' });
      const lastSeconds = state.clock <= HUD.clockWarn && state.phase !== 'final';
      const clockColor = lastSeconds && Math.floor(t * 4) % 2 ? '#ff4f3a' : '#ffffff';
      const shotClockOn = state.setup.rules.shotClockSeconds < HUD.shotClockOff;
      drawText(ctx, clockLabel(state.clock), cx, b.y + (shotClockOn ? 12 : 18), { font: 'big', align: 'center', color: clockColor, shadow: UI.ink });
      if (!shotClockOn) return;
      const shot = Math.max(0, Math.ceil(state.shotClock));
      const urgent = shot <= HUD.shotClockWarn && state.phase === 'live';
      const pulse = urgent && Math.floor(t * 6) % 2 === 0;
      const boxW = pulse ? 30 : 26;
      const boxH = 13;
      const boxY = b.y + 22;
      ctx.fillStyle = urgent ? '#ff4f3a' : '#4a3f80';
      ctx.fillRect(Math.round(cx - boxW / 2), boxY, boxW, boxH);
      ctx.fillStyle = urgent ? (pulse ? '#a81420' : '#4a0a14') : '#0b0814';
      ctx.fillRect(Math.round(cx - boxW / 2) + 1, boxY + 1, boxW - 2, boxH - 2);
      drawText(ctx, String(shot), cx, b.y + 24, { font: 'big', align: 'center', color: urgent ? (pulse ? '#ffffff' : '#ff6a5a') : '#ffb52e' });
    },

    drawIndicators(ctx, state, anchors, t) {
      const edgeRows: number[] = [];
      state.players.forEach((p, i) => {
        const at = anchors[i];
        const hidden = p.slot.perks.includes('hideIndicator');
        const { label, color } = controlTag(p);
        const off = at.x < HUD.offScreen ? 'left' : at.x > VIEW.width - HUD.offScreen ? 'right' : null;
        if (off) {
          if (hidden) return;
          const ex = off === 'left' ? HUD.edgeMargin : VIEW.width - HUD.edgeMargin;
          const nudge = Math.floor(t * 4) % 2;
          let y = Math.round(at.y - 34);
          while (edgeRows.some((row) => Math.abs(row - y) < HUD.edgeRowGap)) y += 1;
          edgeRows.push(y);
          const plate = measureText(label) + 16;
          ctx.fillStyle = UI.ink;
          ctx.fillRect(off === 'left' ? 0 : VIEW.width - plate, y, plate, 11);
          blit(ctx, arrowIcon(color, off), off === 'left' ? 1 + nudge : VIEW.width - 12 - nudge, y);
          drawText(ctx, label, off === 'left' ? ex : ex + 1, y + 2, { align: off === 'left' ? 'left' : 'right', color });
          return;
        }
        const y = Math.max(HUD.indicatorMinY, Math.round(at.headY));
        if (p.oopReady) {
          drawOopCue(ctx, at.x, y, t);
          return;
        }
        if (hidden) return;
        const human = p.slot.control.kind === 'human';
        const bob = human && Math.floor(t * 3) % 2 ? 1 : 0;
        const plate = measureText(label) + 4;
        ctx.fillStyle = UI.ink;
        ctx.fillRect(Math.round(at.x - plate / 2), y - 20 - bob, plate, 11);
        ctx.fillRect(Math.round(at.x - plate / 2) - 1, y - 19 - bob, plate + 2, 9);
        blit(ctx, arrowIcon(color, 'down'), at.x - 5, y - 11 - bob);
        drawText(ctx, label, at.x, y - 18 - bob, { align: 'center', color });
      });
    },

    drawCallout(ctx, callout, uniforms) {
      if (!callout) return;
      const c = HUD.callout;
      const color = callout.team === -1 ? UI.gold : brightTone(uniforms[callout.team]);
      const slam = callout.age < c.slamSeconds;
      let scale = slam ? 4 : 2;
      while (scale > 1 && measureText(callout.text, { font: 'big', scale }) > c.maxWidth) scale /= 2;
      const h = 26;
      const width = Math.min(VIEW.width, measureText(callout.text, { font: 'big', scale: Math.min(2, scale) }) + 130);
      const leaving = callout.age > c.seconds - 0.15;
      if (leaving && Math.floor(callout.age * 40) % 2) return;
      blit(ctx, band(width, h, color), VIEW.width / 2 - width / 2, c.y);
      const flash = callout.age < 0.3 && Math.floor(callout.age * 30) % 2 === 0;
      drawText(ctx, callout.text, VIEW.width / 2, c.y + h / 2 - (9 * scale) / 2, {
        font: 'big', scale, align: 'center', color: '#ffffff', color2: flash ? '#ffffff' : color === '#ffffff' ? '#c8d0f0' : lighten(color, 0.15), outline: UI.ink,
      });
    },

    drawPeriodBanner(ctx, state, uniforms) {
      if (state.phase !== 'periodEnd' && state.phase !== 'final') return;
      const { rules, teams } = state.setup;
      const final = state.phase === 'final';
      const half = state.period * 2 === rules.periods;
      const title = final ? 'FINAL' : half ? 'HALFTIME' : `END OF ${periodLabel(state.period, rules.periods)}`;
      const columns = Math.max(rules.periods, state.period);
      const colW = 18;
      const w = 128 + columns * colW;
      const x = Math.round(VIEW.width / 2 - w / 2);
      const y = 96;
      drawPanel(ctx, x, y, w, final ? 88 : 70, { style: 'steel', title });
      for (let i = 0; i < columns; i++) {
        drawText(ctx, i < rules.periods ? String(i + 1) : 'OT', x + 72 + i * colW, y + 13, { align: 'center', color: UI.textDim });
      }
      for (const team of [0, 1] as const) {
        const ty = y + 24 + team * 19;
        const u = uniforms[team];
        ctx.fillStyle = UI.ink;
        ctx.fillRect(x + 8, ty - 1, w - 16, 17);
        ctx.fillStyle = u.primary;
        ctx.fillRect(x + 9, ty, 46, 15);
        const ink = inkOn(u);
        drawText(ctx, teams[team].abbr, x + 32, ty + 3, { font: 'big', align: 'center', color: ink, shadow: luminance(ink) > 0.45 ? UI.ink : null });
        for (let i = 0; i < columns; i++) {
          const value = state.periodScores[team][i];
          drawText(ctx, value === undefined ? '-' : String(value), x + 72 + i * colW, ty + 4, { align: 'center', color: UI.text });
        }
        const ahead = state.score[team] >= state.score[1 - team];
        drawText(ctx, String(state.score[team]), x + w - 14, ty + 3, { font: 'big', align: 'right', color: ahead ? '#ffe860' : '#a89cd0' });
      }
      if (final) {
        const winner = state.score[0] >= state.score[1] ? 0 : 1;
        drawText(ctx, `${teams[winner].name} WIN!`, VIEW.width / 2, y + 68, { font: 'big', align: 'center', color: '#ffffff', color2: brightTone(uniforms[winner]), outline: UI.ink });
      }
    },
  };
}

function drawOopCue(ctx: Ctx2D, x: number, headY: number, t: number): void {
  const on = Math.floor(t * 10) % 2 === 0;
  const fill = on ? '#ffe83a' : '#ff3a6a';
  const ink = on ? '#7a0a2a' : '#ffffff';
  const w = 40;
  const h = 17;
  const px = Math.round(Math.max(w / 2 + 6, Math.min(VIEW.width - w / 2 - 6, x)));
  const py = Math.round(headY - 28);
  const spike = on ? 4 : 2;
  ctx.fillStyle = UI.ink;
  ctx.fillRect(px - w / 2 - 1, py - 1, w + 2, h + 2);
  for (let i = 0; i < 6; i++) {
    const sx = px - w / 2 + 2 + i * 7;
    ctx.fillRect(sx - 1, py - spike - 1, 5, spike + 1);
    ctx.fillStyle = fill;
    ctx.fillRect(sx, py - spike, 3, spike);
    ctx.fillStyle = UI.ink;
  }
  ctx.fillRect(px - w / 2 - spike - 1, py + 4, spike + 1, 8);
  ctx.fillRect(px + w / 2, py + 4, spike + 1, 8);
  ctx.fillStyle = fill;
  ctx.fillRect(px - w / 2, py, w, h);
  ctx.fillRect(px - w / 2 - spike, py + 5, spike, 6);
  ctx.fillRect(px + w / 2, py + 5, spike, 6);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = UI.ink;
    ctx.fillRect(px - 5 + i, py + h + i, 11 - i * 2, 1);
    ctx.fillStyle = fill;
    if (i < 4) ctx.fillRect(px - 4 + i, py + h + i, 9 - i * 2, 1);
  }
  drawText(ctx, 'LOB!', px + 1, py + 4, { font: 'big', align: 'center', color: ink });
}
