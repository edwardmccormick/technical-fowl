import type { Ctx2D } from '../../gfx/canvas';
import { drawText } from '../../gfx/font';
import { darken } from '../../gfx/pixels';
import { UI, drawLogo, drawMenuBackdrop, drawPanel } from '../../gfx/ui';
import { VIEW } from '../../shared/projection';
import type { Uniform } from '../../shared/types';
import type { TeamId } from '../../sim/types';
import type { App } from '../context';
import type { MatchRequest, MatchResult } from '../flow';
import type { Scene } from '../scene';
import { brightTone, clashFreeUniforms, confirmLabel, drawTeamBand, logoOf, speciesOf } from './common';
import { birdOfTheGame, drawPeriodTable, teamLines, type BirdLine } from './stats';
import { MenuList, drawFooter, drawPortrait, drawStatTable, fitStyle, wrapText, type Hint, type TableColumn, type TableRow } from './widgets';

const FINAL = {
  /** Players still mash SHOOT when the screen opens. */
  lockTicks: 45,
  bannerH: 34,
  periods: { x: 8, y: 40, w: 224, h: 60 },
  star: { x: 238, y: 40, w: 234, h: 60, portrait: 42 },
  box: { x: 8, y: 104, w: 464, h: 88 },
  notes: { x: 8, y: 195, w: 304, h: 53, lines: 3, lineH: 10, pageTicks: 150 },
  menu: { x: 318, y: 195, w: 154, h: 53, rowH: 20 },
} as const;

const COLUMNS: readonly TableColumn[] = [
  { label: 'BIRD', w: 126, align: 'left' },
  { label: 'PTS', w: 38 },
  { label: 'FG', w: 48 },
  { label: '3P', w: 44 },
  { label: 'DNK', w: 38 },
  { label: 'AST', w: 38 },
  { label: 'REB', w: 38 },
  { label: 'STL', w: 38 },
  { label: 'BLK', w: 38 },
];

const QUOTES = [
  'We just wanted it more. Also, we shoved everybody.',
  'I saw the rim. The rim saw me. We had a moment.',
  'My wings are tired. My mouth is not.',
  'Honk if you were not paying attention to defense. Honk.',
  'I would like to thank bread.',
  'That was not a foul. There are no fouls. I checked.',
] as const;

export interface FinalHandlers {
  onRematch(): void;
  onContinue(): void;
}

export class FinalScene implements Scene {
  private ticks = 0;
  private readonly menu: MenuList;
  private readonly uniforms: [Uniform, Uniform];
  private readonly lines: [BirdLine[], BirdLine[]];
  private readonly star: BirdLine;
  private readonly winner: TeamId;

  constructor(
    private readonly app: App,
    private readonly request: MatchRequest,
    private readonly result: MatchResult,
    private readonly rewards: readonly string[],
    private readonly handlers: FinalHandlers,
  ) {
    const { state } = result;
    this.winner = result.winner === 1 ? 1 : 0;
    this.uniforms = clashFreeUniforms(state.setup.teams);
    this.lines = [teamLines(state, 0, request.rosters[0]), teamLines(state, 1, request.rosters[1])];
    this.star = birdOfTheGame(this.lines.flat(), result.winner);
    this.menu = new MenuList([
      ...(request.allowRematch === false ? [] : [{ id: 'rematch', label: 'REMATCH' }]),
      { id: 'continue', label: 'CONTINUE' },
    ]);
  }

  enter(): void {
    this.app.audio.playMusic('victory');
  }

  tick(): void {
    if (++this.ticks < FINAL.lockTicks) return;
    const event = this.menu.handle(this.app.input.menu('any'), this.app.audio);
    if (event.type !== 'select') return;
    if (event.id === 'rematch') this.handlers.onRematch();
    else this.handlers.onContinue();
  }

  render(ctx: Ctx2D): void {
    const t = this.app.ticks / 60;
    drawMenuBackdrop(ctx, t);
    this.drawBanner(ctx);
    this.drawPeriods(ctx);
    this.drawStar(ctx);
    this.drawBox(ctx);
    this.drawNotes(ctx);
    const { x, y, w, h, rowH } = FINAL.menu;
    drawPanel(ctx, x, y, w, h);
    const dy = Math.round((h - this.menu.items.length * rowH) / 2);
    this.menu.draw(ctx, x + 14, y + dy, w - 28, t, { rowH, align: 'center' });
    const device = this.app.input.slots.find((d) => d !== null) ?? 'kb1';
    const select: Hint = [confirmLabel(this.app.input, device), 'SELECT'];
    drawFooter(ctx, this.menu.items.length > 1 ? [['UP/DN', 'CHOOSE', '#46d7ff'], select] : [select]);
  }

  private drawBanner(ctx: Ctx2D): void {
    const team = this.result.state.setup.teams[this.winner];
    const uniform = this.uniforms[this.winner];
    drawTeamBand(ctx, { ...uniform, primary: darken(uniform.primary, 0.2) }, 0, 0, VIEW.width, FINAL.bannerH);
    const text = `${team.name.toUpperCase()} WIN!`;
    const style = fitStyle(text, 370, [{ font: 'big', scale: 2 }, { font: 'big' }]);
    drawText(ctx, text, VIEW.width / 2, 8, { ...style, align: 'center', color: '#ffffff', color2: brightTone(uniform), outline: UI.ink, shadow: UI.ink });
    drawLogo(ctx, logoOf(team.teamId), uniform, 24, 17, 28);
    drawLogo(ctx, logoOf(team.teamId), uniform, VIEW.width - 24, 17, 28);
  }

  private drawPeriods(ctx: Ctx2D): void {
    const { x, y, w, h } = FINAL.periods;
    drawPanel(ctx, x, y, w, h, { style: 'dark' });
    drawPeriodTable(ctx, this.result.state, this.uniforms, x + 8, y + 8, w - 16);
  }

  private drawStar(ctx: Ctx2D): void {
    const { x, y, w, h, portrait } = FINAL.star;
    const { athlete, team, stats } = this.star;
    drawPanel(ctx, x, y, w, h, { style: 'gold' });
    drawPortrait(ctx, this.app.sprites, athlete, this.uniforms[team], x + 10, y + 9, portrait, { frame: UI.gold });
    const tx = x + portrait + 20;
    drawText(ctx, 'BIRD OF THE GAME', tx, y + 9, { color: UI.gold, shadow: UI.ink });
    drawText(ctx, athlete.name, tx, y + 20, { font: 'big', color: '#ffffff', color2: brightTone(this.uniforms[team]), shadow: UI.ink });
    drawText(ctx, speciesOf(athlete).label, tx, y + 32, { color: '#b8a8f0' });
    const facts: [number, string][] = [
      [stats.points, 'PTS'], [stats.rebounds, 'REB'], [stats.assists, 'AST'], [stats.steals, 'STL'], [stats.blocks, 'BLK'],
    ];
    const [points, ...rest] = facts;
    const top = rest.sort((a, b) => b[0] - a[0]).slice(0, 2);
    drawText(ctx, [points, ...top].map(([n, label]) => `${n} ${label}`).join('   '), tx, y + 43, { color: '#ffffff', shadow: UI.ink });
  }

  private drawBox(ctx: Ctx2D): void {
    const { x, y, w, h } = FINAL.box;
    drawPanel(ctx, x, y, w, h);
    const all = this.lines.flat();
    const rowH = Math.min(16, Math.floor((h - 24) / all.length));
    const rows = all.map(({ athlete, team, stats: s, idx }): TableRow => {
      const primary = this.uniforms[team].primary;
      return {
        cells: [
          `${athlete.name}${idx < 0 ? ' (BENCH)' : ''}`,
          `${s.points}`, `${s.fgm}/${s.fga}`, `${s.tpm}/${s.tpa}`, `${s.dunks}`, `${s.assists}`, `${s.rebounds}`, `${s.steals}`, `${s.blocks}`,
        ],
        color: athlete === this.star.athlete && team === this.star.team ? UI.gold : idx < 0 ? '#b8a8f0' : '#ffffff',
        fill: darken(primary, 0.62),
      };
    });
    drawStatTable(ctx, x + 9, y + 8, COLUMNS, rows, { rowH });
  }

  private drawNotes(ctx: Ctx2D): void {
    const { x, y, w, h, lines: perPage, lineH, pageTicks } = FINAL.notes;
    const width = w - 24;
    drawPanel(ctx, x, y, w, h, { style: 'dark' });
    if (this.rewards.length) {
      const lines = this.rewards.flatMap((line) => wrapText(line, width));
      const pages = Math.ceil(lines.length / perPage);
      const page = Math.floor(this.ticks / pageTicks) % pages;
      lines.slice(page * perPage, (page + 1) * perPage).forEach((line, i) =>
        drawText(ctx, line, x + 12, y + 18 + i * lineH, { color: '#ffffff', shadow: UI.ink }));
      drawText(ctx, 'THE SPOILS', x + 12, y + 8, { color: UI.gold, shadow: UI.ink });
      if (pages > 1) drawText(ctx, `${page + 1}/${pages}`, x + w - 10, y + 8, { align: 'right', color: '#9d90c4' });
      return;
    }
    const quote = QUOTES[this.result.state.setup.seed % QUOTES.length];
    drawText(ctx, 'POSTGAME PECKS', x + 12, y + 8, { color: UI.gold, shadow: UI.ink });
    const text = wrapText(`"${quote}"`, width);
    text.forEach((line, i) => drawText(ctx, line, x + 12, y + 19 + i * lineH, { color: '#ffffff', shadow: UI.ink }));
    drawText(ctx, `- ${this.star.athlete.name}`, x + 12, y + 20 + text.length * lineH, { color: '#b8a8f0' });
  }
}
