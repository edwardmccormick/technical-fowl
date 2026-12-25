import type { Ctx2D } from '../../gfx/canvas';
import { drawText } from '../../gfx/font';
import { UI, drawLogo } from '../../gfx/ui';
import type { AthleteDef, Uniform } from '../../shared/types';
import { benchStats } from '../../sim';
import { emptyBoxLine, type BoxLine, type GameState, type TeamId } from '../../sim/types';
import { brightTone, drawTeamBand, logoOf } from './common';

export interface BirdLine {
  athlete: AthleteDef;
  team: TeamId;
  stats: BoxLine;
  /** Player index on the floor, or -1 for a bird that left at halftime. */
  idx: number;
}

const played = (line: BoxLine): boolean => Object.values(line).some((n) => n > 0);

/** Lines of a team: the birds on the floor, then benched birds who did something. */
export function teamLines(state: GameState, team: TeamId, roster: readonly AthleteDef[]): BirdLine[] {
  const floor = state.players
    .filter((p) => p.team === team)
    .map((p): BirdLine => ({ athlete: p.slot.athlete, team, stats: p.stats, idx: p.idx }));
  const bench = benchStats(state).flatMap((entry): BirdLine[] => {
    const athlete = roster.find((a) => a.id === entry.athleteId);
    return entry.team === team && athlete && played(entry.stats) ? [{ athlete, team, stats: entry.stats, idx: -1 }] : [];
  });
  return [...floor, ...bench];
}

export function sumLines(lines: readonly BirdLine[]): BoxLine {
  const total = emptyBoxLine();
  for (const { stats } of lines) for (const key of Object.keys(total) as (keyof BoxLine)[]) total[key] += stats[key];
  return total;
}

const BIRD_WEIGHTS: Partial<Record<keyof BoxLine, number>> = {
  points: 1, assists: 1.5, rebounds: 1, steals: 2, blocks: 2, dunks: 0.5, turnovers: -1,
};
const WINNER_BONUS = 1.15;

function impact(line: BirdLine, winner: TeamId | -1): number {
  const raw = Object.entries(BIRD_WEIGHTS).reduce((sum, [key, weight]) => sum + line.stats[key as keyof BoxLine] * weight, 0);
  return raw * (line.team === winner ? WINNER_BONUS : 1);
}

export function birdOfTheGame(lines: readonly BirdLine[], winner: TeamId | -1): BirdLine {
  return lines.reduce((best, line) => (impact(line, winner) > impact(best, winner) ? line : best));
}

export function leader(state: GameState): TeamId | -1 {
  const [a, b] = state.score;
  return a === b ? -1 : a > b ? 0 : 1;
}

const PERIODS = { nameW: 62, rowH: 17, headH: 12, totalW: 30, maxOvertimes: 2 };

export function periodTableHeight(): number {
  return PERIODS.headH + PERIODS.rowH * 2;
}

/** Score by period. From the third overtime, one OT column holds the total of all overtimes. */
export function drawPeriodTable(
  ctx: Ctx2D,
  state: GameState,
  uniforms: readonly [Uniform, Uniform],
  x: number,
  y: number,
  w: number,
): void {
  const { periods } = state.setup.rules;
  const { nameW, rowH, headH, totalW, maxOvertimes } = PERIODS;
  const collapse = state.periodScores[0].length > periods + maxOvertimes;
  const count = collapse ? periods + 1 : Math.max(periods, state.periodScores[0].length);
  const colW = Math.floor((w - nameW - totalW) / count);
  const valueOf = (t: number, i: number): number | undefined =>
    collapse && i === periods ? state.periodScores[t].slice(periods).reduce((sum, n) => sum + n, 0) : state.periodScores[t][i];
  const label = (i: number) => (i < periods ? `Q${i + 1}` : i === periods ? 'OT' : `${i - periods + 1}OT`);
  const colX = (i: number) => x + nameW + i * colW + Math.floor(colW / 2);
  const totalX = x + w - totalW / 2;

  for (let i = 0; i < count; i++) {
    const now = i === Math.min(state.period, count) - 1;
    drawText(ctx, label(i), colX(i), y, { align: 'center', color: now ? UI.gold : '#9d90c4' });
  }
  drawText(ctx, 'T', totalX, y, { align: 'center', color: '#9d90c4' });
  state.setup.teams.forEach((team, t) => {
    const top = y + headH + t * rowH;
    drawTeamBand(ctx, uniforms[t], x, top, nameW - 4, rowH - 2);
    ctx.fillStyle = t ? '#1d1740' : '#282058';
    ctx.fillRect(x + nameW - 4, top, w - nameW + 4, rowH - 2);
    drawLogo(ctx, logoOf(team.teamId), uniforms[t], x + 9, top + 7, 12);
    drawText(ctx, team.abbr, x + 20, top + 3, { font: 'big', color: '#ffffff', shadow: UI.ink });
    for (let i = 0; i < count; i++) {
      const value = valueOf(t, i);
      drawText(ctx, value === undefined ? '-' : String(value), colX(i), top + 3, { font: 'big', align: 'center', color: value === undefined ? '#5a4d94' : UI.text });
    }
    drawText(ctx, String(state.score[t]), totalX, top + 3, { font: 'big', align: 'center', color: leader(state) === t ? UI.gold : '#ffffff', shadow: UI.ink });
  });
}

const percent = (made: number, tried: number): string => (tried ? `${Math.round((made / tried) * 100)}%` : '--');

/** Rows of [left value, label, right value] for the two teams. */
export function comparisonRows(a: BoxLine, b: BoxLine): [string, string, string][] {
  const row = (label: string, pick: (line: BoxLine) => string | number): [string, string, string] => [String(pick(a)), label, String(pick(b))];
  return [
    row('FG', (l) => percent(l.fgm, l.fga)),
    row('3PT', (l) => `${l.tpm}/${l.tpa}`),
    row('DUNKS', (l) => l.dunks),
    row('REB', (l) => l.rebounds),
    row('AST', (l) => l.assists),
    row('STL', (l) => l.steals),
    row('BLK', (l) => l.blocks),
    row('SHOVES', (l) => l.shoves),
    row('GIVEAWAYS', (l) => l.turnovers),
  ];
}

export function drawComparison(
  ctx: Ctx2D,
  rows: readonly [string, string, string][],
  uniforms: readonly [Uniform, Uniform],
  x: number,
  y: number,
  w: number,
  rowH: number,
): void {
  rows.forEach(([left, label, right], i) => {
    const top = y + i * rowH;
    ctx.fillStyle = i % 2 ? '#1d1740' : '#282058';
    ctx.fillRect(x, top, w, rowH - 1);
    const ty = top + Math.floor((rowH - 8) / 2);
    drawText(ctx, left, x + 5, ty, { color: brightTone(uniforms[0]), shadow: UI.ink });
    drawText(ctx, label, x + w / 2, ty, { align: 'center', color: '#9d90c4' });
    drawText(ctx, right, x + w - 5, ty, { align: 'right', color: brightTone(uniforms[1]), shadow: UI.ink });
  });
}
