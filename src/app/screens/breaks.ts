import type { Ctx2D } from '../../gfx/canvas';
import { drawText } from '../../gfx/font';
import { periodLabel } from '../../gfx/hud';
import { UI, drawCursor, drawLogo, drawPanel, drawSelection } from '../../gfx/ui';
import { VIEW } from '../../shared/projection';
import { ATTR_KEYS, type AthleteDef, type Uniform } from '../../shared/types';
import { substitute } from '../../sim';
import type { GameState, TeamId } from '../../sim/types';
import type { App } from '../context';
import type { MatchRequest } from '../flow';
import type { Scene } from '../scene';
import { HOT, MenuScene, PAD_COLORS, backLabel, clashFreeUniforms, confirmLabel, drawTag, drawTeamBand, logoOf, speciesOf } from './common';
import { ATTR_LABELS } from './lineup';
import { comparisonRows, drawComparison, drawPeriodTable, leader, sumLines, teamLines } from './stats';
import { accepts, cycle, drawDim, drawFooter, drawHeader, drawHints, drawPortrait, mergeMenus, wrapText, type Hint } from './widgets';

const REPORT = {
  autoTicks: 480,
  lockTicks: 24,
  panel: { x: 90, y: 42, w: 300, h: 176 },
  table: { dx: 14, dy: 32 },
  tip: { dy: 86, portrait: 44 },
};

interface CoachTip {
  species: string;
  text: string;
}

const TIPS: readonly CoachTip[] = [
  { species: 'COACH GOOSE', text: 'If they have the ball, bite them. If they do not have the ball, also bite them.' },
  { species: 'COACH OWL', text: 'Who is open? No, really. Who? Look before you shoot.' },
  { species: 'COACH PENGUIN', text: 'Let go of the shot at the top of the jump. I would show you, but look at me.' },
  { species: 'COACH FLAMINGO', text: 'Balance is a choice. Shoot with your feet set. Or foot.' },
  { species: 'COACH PELICAN', text: 'Every missed shot is lunch. Get under the rim and open wide.' },
  { species: 'COACH OSTRICH', text: 'Save some turbo. An empty meter is how I ended up in the sand.' },
  { species: 'COACH ROOSTER', text: 'Two makes in a row and you heat up. Three and you are ON FRYER. Wake them up!' },
  { species: 'COACH CROW', text: 'Shove first, then steal. Remember their faces for later.' },
];

const COACH_HEADS: Record<string, string> = {
  'COACH GOOSE': 'goose', 'COACH OWL': 'owl', 'COACH PENGUIN': 'penguin', 'COACH FLAMINGO': 'flamingo',
  'COACH PELICAN': 'pelican', 'COACH OSTRICH': 'ostrich', 'COACH ROOSTER': 'rooster', 'COACH CROW': 'crow',
};

const COACH_UNIFORM: Uniform = { primary: '#3a3a52', secondary: '#ffc83a', trim: '#ffffff' };

function coachBird(species: string): AthleteDef {
  const attrs = Object.fromEntries(ATTR_KEYS.map((key) => [key, 5])) as AthleteDef['attrs'];
  return { id: species, name: species, attrs, appearance: { headId: COACH_HEADS[species], skinTone: 0, jerseyNumber: 0 }, archetype: 'custom' };
}

export function coachTip(state: GameState): CoachTip {
  return TIPS[(state.setup.seed + state.period * 3) % TIPS.length];
}

/** Short break after every period except halftime. It closes itself. */
export class QuarterReportScene implements Scene {
  readonly overlay = true;
  private ticks = 0;
  private readonly tip: CoachTip;
  private readonly uniforms: [Uniform, Uniform];

  constructor(
    private readonly app: App,
    private readonly state: GameState,
    private readonly onDone: () => void,
  ) {
    this.tip = coachTip(state);
    this.uniforms = clashFreeUniforms(state.setup.teams);
  }

  tick(): void {
    this.ticks++;
    const go = this.ticks > REPORT.lockTicks && accepts(this.app.input.menu('any'));
    if (!go && this.ticks < REPORT.autoTicks) return;
    this.app.audio.play('menuConfirm');
    this.app.scenes.pop();
    this.onDone();
  }

  render(ctx: Ctx2D): void {
    const { state, app } = this;
    const { panel, table, tip } = REPORT;
    const { periods } = state.setup.rules;
    const overtime = state.period >= periods;
    const cx = panel.x + panel.w / 2;
    drawDim(ctx);
    drawPanel(ctx, panel.x, panel.y, panel.w, panel.h, { title: overtime ? 'STILL TIED' : `END OF ${periodLabel(state.period, periods)}` });
    const ahead = leader(state);
    const line = overtime ? 'NOBODY LEAVES UNTIL SOMEBODY WINS' : ahead === -1 ? 'ALL EVEN' : `${state.setup.teams[ahead].name} BY ${Math.abs(state.score[0] - state.score[1])}`;
    drawText(ctx, line, cx, panel.y + 15, { font: 'big', align: 'center', color: '#ffffff', shadow: UI.ink });
    drawPeriodTable(ctx, state, this.uniforms, panel.x + table.dx, panel.y + table.dy, panel.w - table.dx * 2);

    const ty = panel.y + tip.dy;
    drawPortrait(ctx, app.sprites, coachBird(this.tip.species), COACH_UNIFORM, panel.x + 16, ty + 6, tip.portrait, { frame: UI.gold });
    const bx = panel.x + 74;
    const bw = panel.w - 88;
    ctx.fillStyle = UI.ink;
    ctx.fillRect(bx, ty + 3, bw, 52);
    ctx.fillStyle = '#f6f0ff';
    ctx.fillRect(bx + 1, ty + 4, bw - 2, 50);
    for (let i = 0; i < 6; i++) ctx.fillRect(bx - i, ty + 22 + i, 1, 11 - i * 2);
    drawText(ctx, this.tip.species, bx + 7, ty + 8, { color: '#a02c4a' });
    wrapText(this.tip.text, bw - 14).slice(0, 3).forEach((text, i) => drawText(ctx, text, bx + 7, ty + 20 + i * 11, { color: '#1d1740' }));

    const device = app.input.slots.find((d) => d !== null) ?? 'kb1';
    drawHints(ctx, [[confirmLabel(app.input, device), overtime ? 'OVERTIME' : 'NEXT QUARTER']], cx, panel.y + panel.h - 23);
  }
}

const HALF = {
  score: { x: 116, y: 34, w: 248, h: 58 },
  compare: { x: 176, y: 96, w: 128, h: 151, rowH: 14 },
  side: { x: [8, 308], y: 96, w: 164, h: 151 },
  bird: { dy: 24, h: 42, portrait: 32 },
  bench: { dy: 109 },
  lockTicks: 24,
} as const;

/** Rows of a team panel: bird 0, bird 1, the ready button. */
const READY_ROW = 2;

interface Bench {
  pads: number[];
  row: number;
  /** Index into the bench list while the player looks for a replacement. */
  browsing: number | null;
  ready: boolean;
}

export class HalftimeScene extends MenuScene {
  private readonly sides: [Bench, Bench];
  private readonly uniforms: [Uniform, Uniform];

  constructor(
    app: App,
    private readonly state: GameState,
    private readonly request: MatchRequest,
    private readonly onDone: () => void,
  ) {
    super(app);
    this.uniforms = clashFreeUniforms(state.setup.teams);
    const side = (team: TeamId): Bench => {
      const pads = state.players.flatMap((p) => (p.team === team && p.slot.control.kind === 'human' ? [p.slot.control.pad] : []));
      return { pads, row: READY_ROW, browsing: null, ready: pads.length === 0 };
    };
    this.sides = [side(0), side(1)];
  }

  enter(): void {}

  resume(): void {}

  private bench(team: TeamId): AthleteDef[] {
    const floor = this.state.players.filter((p) => p.team === team).map((p) => p.slot.athlete.id);
    return this.request.rosters[team].filter((a) => !floor.includes(a.id));
  }

  private canSwap(team: TeamId, slot: number): boolean {
    return this.sides[team].pads.length > 0 && !this.request.lockedSlots?.[team][slot] && this.bench(team).length > 0;
  }

  protected update(): void {
    if (this.ticks <= HALF.lockTicks) return;
    const { input } = this.app;
    const humans = this.sides.some((side) => side.pads.length > 0);
    if (humans) {
      for (const team of [0, 1] as const) {
        const { pads } = this.sides[team];
        // A pad that lost its device must not block the match.
        const live = pads.some((pad) => input.slots[pad] !== null && input.isConnected(input.slots[pad]!));
        if (pads.length) this.steer(team, live ? mergeMenus(pads.map((pad) => input.menu(pad))) : input.menu('any'));
      }
    }
    const go = humans ? this.sides.every((side) => side.ready) : accepts(input.menu('any'));
    if (!go) return;
    this.app.scenes.pop();
    this.onDone();
  }

  private steer(team: TeamId, m: ReturnType<typeof mergeMenus>): void {
    const { audio } = this.app;
    const side = this.sides[team];
    if (side.ready) {
      if (m.back) {
        side.ready = false;
        audio.play('menuBack');
      }
      return;
    }
    if (side.browsing !== null) {
      const bench = this.bench(team);
      const step = (m.right || m.down ? 1 : 0) - (m.left || m.up ? 1 : 0);
      if (step) {
        side.browsing = cycle(side.browsing, step, bench.length);
        audio.play('menuMove');
      } else if (m.back) {
        side.browsing = null;
        audio.play('menuBack');
      } else if (accepts(m)) {
        const { control, perks } = this.state.players[team * 2 + side.row].slot;
        substitute(this.state, team, side.row as 0 | 1, { athlete: bench[side.browsing], control, perks });
        side.browsing = null;
        side.row = READY_ROW;
        audio.play('whistle');
      }
      return;
    }
    const step = (m.down ? 1 : 0) - (m.up ? 1 : 0);
    if (step) {
      let row = side.row;
      do row = cycle(row, step, READY_ROW + 1);
      while (row !== READY_ROW && !this.canSwap(team, row));
      if (row !== side.row) audio.play('menuMove');
      side.row = row;
    } else if (accepts(m)) {
      audio.play('menuConfirm');
      if (side.row === READY_ROW) side.ready = true;
      else side.browsing = 0;
    }
  }

  protected draw(ctx: Ctx2D): void {
    const { score, compare } = HALF;
    const { state } = this;
    drawHeader(ctx, 'HALFTIME', 'ORANGE SLICES AND TRASH TALK');
    drawPanel(ctx, score.x, score.y, score.w, score.h, { style: 'gold' });
    drawPeriodTable(ctx, state, this.uniforms, score.x + 9, score.y + 8, score.w - 18);
    for (const team of [0, 1] as const) {
      drawLogo(ctx, logoOf(state.setup.teams[team].teamId), this.uniforms[team], team === 0 ? 58 : VIEW.width - 58, score.y + 28, 50);
    }

    const totals = ([0, 1] as const).map((team) => sumLines(teamLines(state, team, this.request.rosters[team])));
    drawPanel(ctx, compare.x, compare.y, compare.w, compare.h, { style: 'dark' });
    drawText(ctx, 'TEAM STATS', compare.x + compare.w / 2, compare.y + 9, { align: 'center', color: UI.gold, shadow: UI.ink });
    drawComparison(ctx, comparisonRows(totals[0], totals[1]), this.uniforms, compare.x + 7, compare.y + 21, compare.w - 14, compare.rowH - 1);

    for (const team of [0, 1] as const) this.drawTeam(ctx, team);
    drawFooter(ctx, this.hints());
  }

  private hints(): Hint[] {
    const { input } = this.app;
    const confirm = confirmLabel(input, this.device);
    const back = backLabel(this.device);
    if (this.sides.some((side) => side.browsing !== null)) return [['< >', 'BENCH', '#46d7ff'], [confirm, 'SEND IN'], [back, 'NEVER MIND', HOT]];
    return [['UP/DN', 'PICK A BIRD', '#46d7ff'], [confirm, 'SWAP / READY'], [back, 'NOT READY', HOT]];
  }

  private drawTeam(ctx: Ctx2D, team: TeamId): void {
    const { y, w, h } = HALF.side;
    const x = HALF.side.x[team];
    const side = this.sides[team];
    const uniform = this.uniforms[team];
    const color = PAD_COLORS[side.pads[0] ?? 0];
    drawPanel(ctx, x, y, w, h, { style: side.ready && side.pads.length ? 'gold' : 'steel' });
    drawTeamBand(ctx, uniform, x + 4, y + 4, w - 8, 14);
    drawText(ctx, this.state.setup.teams[team].name, x + w / 2, y + 7, { align: 'center', color: '#ffffff', shadow: UI.ink });

    for (const slot of [0, 1] as const) this.drawBird(ctx, team, slot, x + 7, y + HALF.bird.dy + slot * HALF.bird.h, w - 14);

    const by = y + HALF.bench.dy;
    if (side.browsing !== null) {
      this.drawCandidate(ctx, this.bench(team)[side.browsing], uniform, x + 7, by, w - 14, color);
      return;
    }
    if (side.pads.length === 0) {
      drawText(ctx, 'CPU TEAM', x + w / 2, by + 8, { align: 'center', color: '#9d90c4' });
      drawText(ctx, 'STICKING WITH THESE TWO', x + w / 2, by + 19, { align: 'center', color: '#6a5ca8' });
      return;
    }
    const on = side.row === READY_ROW && !side.ready;
    if (on) {
      drawSelection(ctx, x + 22, by + 6, w - 44, 20, this.t, color);
      drawCursor(ctx, x + 20, by + 16, this.t, 'right', color);
      drawCursor(ctx, x + w - 20, by + 16, this.t, 'left', color);
    }
    drawText(ctx, side.ready ? 'READY!' : 'PLAY ON', x + w / 2, by + 12, { font: 'big', align: 'center', color: side.ready ? UI.good : on ? '#ffffff' : '#9d90c4', shadow: UI.ink });
  }

  private drawBird(ctx: Ctx2D, team: TeamId, slot: 0 | 1, x: number, y: number, w: number): void {
    const { h, portrait } = HALF.bird;
    const side = this.sides[team];
    const p = this.state.players[team * 2 + slot];
    const { athlete, control } = p.slot;
    const on = side.row === slot && !side.ready;
    const color = PAD_COLORS[side.pads[0] ?? 0];
    if (on) drawSelection(ctx, x, y - 1, w, h - 2, this.t, color);
    drawPortrait(ctx, this.app.sprites, athlete, this.uniforms[team], x + 5, y + 3, portrait, { frame: on ? color : undefined });
    if (control.kind === 'human') drawTag(ctx, `P${control.pad + 1}`, x + 13, y + 30, PAD_COLORS[control.pad]);
    const tx = x + portrait + 12;
    drawText(ctx, athlete.name, tx, y + 3, { color: '#ffffff', shadow: UI.ink });
    const s = p.stats;
    const cell = (label: string, value: number, i: number) => {
      const cx = tx + (i % 3) * 34;
      const cy = y + 14 + Math.floor(i / 3) * 11;
      const valueText = String(value);
      drawText(ctx, valueText, cx, cy, { color: UI.gold, shadow: UI.ink });
      drawText(ctx, label, cx + valueText.length * 6 + 1, cy, { color: on ? '#e8e0ff' : '#9d90c4' });
    };
    cell('PT', s.points, 0);
    cell('RB', s.rebounds, 1);
    cell('AS', s.assists, 2);
    cell('DK', s.dunks, 3);
    cell('ST', s.steals, 4);
    cell('BK', s.blocks, 5);
    if (on) drawCursor(ctx, x - 1, y + 19, this.t, 'right', color);
    if (side.pads.length && this.request.lockedSlots?.[team][slot]) drawText(ctx, 'STAYS IN', x + w - 4, y + 3, { align: 'right', color: '#6a5ca8' });
  }

  private drawCandidate(ctx: Ctx2D, bird: AthleteDef, uniform: Uniform, x: number, y: number, w: number, color: string): void {
    ctx.fillStyle = UI.ink;
    ctx.fillRect(x, y, w, 37);
    drawSelection(ctx, x, y, w, 37, this.t, color);
    drawPortrait(ctx, this.app.sprites, bird, uniform, x + 14, y + 4, 28, { frame: color });
    drawCursor(ctx, x + 1, y + 18, this.t, 'left', color);
    drawCursor(ctx, x + w - 1, y + 18, this.t, 'right', color);
    drawText(ctx, bird.name, x + 48, y + 4, { color: '#ffffff', shadow: UI.ink });
    drawText(ctx, speciesOf(bird).label, x + 48, y + 14, { color: UI.gold, shadow: UI.ink });
    const best = [...ATTR_KEYS].sort((a, b) => bird.attrs[b] - bird.attrs[a]).slice(0, 2);
    drawText(ctx, best.map((key) => `${ATTR_LABELS[key]} ${bird.attrs[key]}`).join('  '), x + 48, y + 25, { color: '#ffffff', shadow: UI.ink });
  }
}
