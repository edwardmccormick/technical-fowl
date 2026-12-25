import type { Ctx2D } from '../../gfx/canvas';
import { drawText } from '../../gfx/font';
import { darken } from '../../gfx/pixels';
import { UI, drawCursor, drawLogo, drawPanel } from '../../gfx/ui';
import { bestPair, teamRating, type Team } from '../../meta';
import type { AttrKey, Uniform } from '../../shared/types';
import type { App } from '../context';
import { CPU_COLOR, MenuScene, PAD_COLORS, brightTone, clashFreeUniforms, drawTag, drawTeamBand, menuHints } from './common';
import { exhibitionTeams, type Pair } from './exhibition';
import { LineupScene } from './lineup';
import { accepts, cycle, drawFooter, drawHeader, drawPortrait, drawStars, fitStyle, mergeMenus, wrapBalanced } from './widgets';

const TEAMS = {
  panel: { x: [8, 246], y: 34, w: 226, h: 152 },
  portrait: 46,
  logo: 52,
  bigStep: 5,
  lockTicks: 28,
  tierMax: 5,
  compare: { x: 8, y: 190, w: 464, h: 58, rowH: 11, labelW: 84, segments: 16 },
} as const;

const COMPARE: readonly { label: string; keys: readonly AttrKey[] }[] = [
  { label: 'OFFENSE', keys: ['shooting', 'dunking'] },
  { label: 'DEFENSE', keys: ['stealing', 'blocking'] },
  { label: 'MUSCLE', keys: ['height', 'weight', 'power'] },
  { label: 'WINGS', keys: ['speed'] },
];

/** 0..10: how well the best pair covers a group of attributes. */
function groupScore(team: Team, keys: readonly AttrKey[]): number {
  const pair = bestPair(team);
  const sum = keys.reduce((total, key) => {
    const [a, b] = pair.map((bird) => bird.attrs[key]);
    return total + Math.max(a, b) * 0.65 + Math.min(a, b) * 0.35;
  }, 0);
  return sum / keys.length;
}

/** Remembers the last matchup for the session. */
const lastTeams: Pair<string | null> = [null, null];

export class TeamSelectScene extends MenuScene {
  private readonly teams: Team[];
  private readonly index: Pair<number>;
  private readonly locked: Pair<boolean> = [false, false];
  private lockTicks = 0;

  constructor(
    app: App,
    private readonly humans: Pair<number[]>,
  ) {
    super(app);
    this.teams = exhibitionTeams(app.save);
    const find = (id: string | null, fallback: number) => {
      const at = this.teams.findIndex((team) => team.id === id);
      return at < 0 ? fallback : at;
    };
    this.index = [find(lastTeams[0], 0), find(lastTeams[1], 1)];
  }

  resume(): void {
    super.resume();
    this.lockTicks = 0;
    this.locked.fill(false);
  }

  /** The side that a player steers now: their own, then a side without humans. */
  private sideOf(slot: number): 0 | 1 {
    const own = this.humans[0].includes(slot) ? 0 : 1;
    const other = own === 0 ? 1 : 0;
    return this.locked[own] && this.humans[other].length === 0 ? other : own;
  }

  protected update(): void {
    if (this.locked[0] && this.locked[1]) {
      if (++this.lockTicks === TEAMS.lockTicks) {
        const teams: Pair<Team> = [this.teams[this.index[0]], this.teams[this.index[1]]];
        lastTeams[0] = teams[0].id;
        lastTeams[1] = teams[1].id;
        this.app.scenes.push(new LineupScene(this.app, this.humans, teams));
      }
      return;
    }
    const slots = this.humans.flat();
    const steering = slots.map((slot) => this.sideOf(slot));
    for (const side of [0, 1] as const) {
      const menus = slots.filter((_, i) => steering[i] === side).map((slot) => this.app.input.menu(slot));
      if (menus.length) this.steer(side, mergeMenus(menus));
      if (this.app.scenes.top !== this) return;
    }
  }

  private steer(side: 0 | 1, m: ReturnType<typeof mergeMenus>): void {
    const { audio, scenes } = this.app;
    const own = this.humans[side].length > 0;
    if (m.back) {
      audio.play('menuBack');
      if (this.locked[side]) this.locked[side] = false;
      else if (!own) this.locked[side === 0 ? 1 : 0] = false;
      else scenes.pop();
      return;
    }
    if (this.locked[side]) return;
    const step = (m.right ? 1 : 0) - (m.left ? 1 : 0) + ((m.down ? 1 : 0) - (m.up ? 1 : 0)) * TEAMS.bigStep;
    if (step) {
      this.index[side] = cycle(this.index[side], step, this.teams.length);
      audio.play('menuMove');
    } else if (accepts(m)) {
      this.locked[side] = true;
      audio.play('menuConfirm');
    }
  }

  protected draw(ctx: Ctx2D): void {
    const teams: Pair<Team> = [this.teams[this.index[0]], this.teams[this.index[1]]];
    const uniforms = clashFreeUniforms(teams);
    drawHeader(ctx, 'PICK YOUR FLOCK', `${this.teams.length} TEAMS`);
    for (const side of [0, 1] as const) this.drawSide(ctx, side, teams[side], uniforms[side]);
    this.drawCompare(ctx, teams, uniforms);
    drawFooter(ctx, [['< >', 'BROWSE', '#46d7ff'], ['UP/DN', 'SKIP 5', '#46d7ff'], ...menuHints(this.app.input, this.device, 'LOCK IN')]);
  }

  private drawSide(ctx: Ctx2D, side: 0 | 1, team: Team, uniform: Uniform): void {
    const { y, w, h } = TEAMS.panel;
    const x = TEAMS.panel.x[side];
    const cx = x + w / 2;
    const locked = this.locked[side];
    const pilots = this.humans[side];
    const scout = this.humans.flat()[0];
    const active = !locked && (pilots.length > 0 || this.locked[side === 0 ? 1 : 0]);
    const color = PAD_COLORS[pilots[0] ?? scout];

    drawPanel(ctx, x, y, w, h, { style: locked ? 'gold' : active ? 'steel' : 'dark' });
    drawTeamBand(ctx, uniform, x + 4, y + 4, w - 8, 62);

    const { portrait, logo } = TEAMS;
    const [a, b] = bestPair(team);
    drawPortrait(ctx, this.app.sprites, a, uniform, x + 18, y + 13, portrait, { frame: uniform.secondary, flip: side === 1 });
    drawPortrait(ctx, this.app.sprites, b, uniform, x + w - 18 - portrait, y + 13, portrait, { frame: uniform.secondary, flip: side === 1 });
    drawLogo(ctx, team.logo, uniform, cx, y + 37, logo);
    if (active) {
      drawCursor(ctx, x + 5, y + 36, this.t, 'left', color);
      drawCursor(ctx, x + w - 5, y + 36, this.t, 'right', color);
    }

    drawText(ctx, team.city, cx, y + 70, { align: 'center', color: '#d8ccf8', shadow: UI.ink });
    const name = team.name.toUpperCase();
    const style = fitStyle(name, w - 14, [{ font: 'big', scale: 2 }, { font: 'big' }]);
    drawText(ctx, name, cx, y + (style.scale === 2 ? 80 : 84), { ...style, align: 'center', color: '#ffffff', color2: brightTone(uniform), outline: UI.ink });

    drawStars(ctx, x + 12, y + 104, team.tier, TEAMS.tierMax);
    drawText(ctx, `RATING ${teamRating(team)}`, x + w - 12, y + 105, { align: 'right', color: UI.gold, shadow: UI.ink });
    wrapBalanced(team.blurb, w - 24).forEach((line, i) => drawText(ctx, line, cx, y + 118 + i * 9, { align: 'center', color: '#c4b8e8' }));

    if (locked) {
      drawText(ctx, 'LOCKED IN', cx, y + h - 13, { align: 'center', color: UI.good, shadow: UI.ink });
    } else if (active) {
      drawText(ctx, pilots.length ? 'YOUR CALL' : `P${scout + 1} PICKS FOR THE CPU`, cx, y + h - 13, { align: 'center', color, shadow: UI.ink });
    }
    if (pilots.length === 0) drawTag(ctx, 'CPU', cx, y - 3, CPU_COLOR);
    pilots.forEach((slot, i) => drawTag(ctx, `P${slot + 1}`, cx + (i - (pilots.length - 1) / 2) * 20, y - 3, PAD_COLORS[slot]));
  }

  private drawCompare(ctx: Ctx2D, teams: Pair<Team>, uniforms: Pair<Uniform>): void {
    const { x, y, w, h, rowH, labelW, segments } = TEAMS.compare;
    drawPanel(ctx, x, y, w, h, { style: 'dark' });
    const cx = x + w / 2;
    const segW = 9;
    COMPARE.forEach(({ label, keys }, row) => {
      const top = y + 8 + row * rowH;
      drawText(ctx, label, cx, top + 1, { align: 'center', color: '#d8ccf8' });
      const scores = teams.map((team) => groupScore(team, keys));
      teams.forEach((_, side) => {
        const lit = Math.round((scores[side] / 10) * segments);
        const lead = scores[side] >= scores[side === 0 ? 1 : 0];
        const tone = brightTone(uniforms[side]);
        const dir = side === 0 ? -1 : 1;
        for (let i = 0; i < segments; i++) {
          const sx = cx + dir * (labelW / 2 + i * (segW + 1)) - (dir < 0 ? segW : 0);
          ctx.fillStyle = i < lit ? (lead ? tone : darken(tone, 0.35)) : '#241c48';
          ctx.fillRect(sx, top, segW, 8);
          if (i < lit) {
            ctx.fillStyle = darken(tone, lead ? 0.3 : 0.6);
            ctx.fillRect(sx, top + 6, segW, 2);
          }
        }
      });
    });
  }
}
