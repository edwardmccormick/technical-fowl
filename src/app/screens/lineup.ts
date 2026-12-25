import { asImage, type Ctx2D } from '../../gfx/canvas';
import { drawText, measureText } from '../../gfx/font';
import { darken } from '../../gfx/pixels';
import { UI, drawBar, drawLogo, drawPanel, drawSelection } from '../../gfx/ui';
import { bestPair, type Team } from '../../meta';
import { ATTR_KEYS, type Archetype, type AthleteDef, type AttrKey, type Uniform } from '../../shared/types';
import type { App } from '../context';
import { CPU_COLOR, MenuScene, PAD_COLORS, brightTone, clashFreeUniforms, drawTag, drawTeamBand, menuHints, speciesOf } from './common';
import type { Pair } from './exhibition';
import { MatchOptionsScene } from './matchOptions';
import { accepts, athleteLook, cycle, drawFooter, drawHeader, drawPortrait, wrapText } from './widgets';

const LINEUP = {
  panel: { x: [8, 246], y: 34, w: 226, h: 213 },
  band: 17,
  portrait: 36,
  portraitGap: 6,
  portraitY: 30,
  card: { y: 80, h: 128 },
  stage: { w: 60, h: 72, floorH: 12 },
  barRow: 13,
  lockTicks: 34,
} as const;

export const ATTR_LABELS: Record<AttrKey, string> = {
  height: 'HGT',
  weight: 'WGT',
  speed: 'SPD',
  power: 'PWR',
  shooting: 'SHT',
  dunking: 'DNK',
  stealing: 'STL',
  blocking: 'BLK',
};

export const ARCHETYPE_LABELS: Record<Archetype, string> = {
  playmaker: 'PLAYMAKER',
  sharpshooter: 'SHARPSHOOTER',
  dunker: 'DUNKER',
  defender: 'DEFENDER',
  bruiser: 'BRUISER',
  rimProtector: 'RIM PROTECTOR',
  wing: 'WING',
  custom: 'CUSTOM BIRD',
};

interface Seat {
  /** Input slot of the player who chooses this bird, or null for a CPU side. */
  picker: number | null;
  /** Input slot that controls the bird in the match, or null for the CPU. */
  pilot: number | null;
  cursor: number;
  picked: AthleteDef | null;
}

export class LineupScene extends MenuScene {
  private readonly seats: Pair<Pair<Seat>>;
  private readonly uniforms: Pair<Uniform>;
  private lockTicks = 0;

  constructor(
    app: App,
    private readonly humans: Pair<number[]>,
    private readonly teams: Pair<Team>,
  ) {
    super(app);
    this.uniforms = clashFreeUniforms(teams);
    this.seats = [this.makeSeats(0), this.makeSeats(1)];
  }

  private makeSeats(side: 0 | 1): Pair<Seat> {
    const team = this.teams[side];
    const pads = this.humans[side];
    const pair = bestPair(team);
    const seat = (i: 0 | 1): Seat => ({
      picker: pads[i] ?? pads[0] ?? null,
      pilot: pads[i] ?? null,
      cursor: team.roster.indexOf(pair[i]),
      picked: pads.length ? null : pair[i],
    });
    return [seat(0), seat(1)];
  }

  resume(): void {
    super.resume();
    this.lockTicks = 0;
    this.seats.forEach((pair, side) => {
      const last = [...pair].reverse().find((seat) => seat.picker !== null);
      if (last) last.picked = null;
      if (this.humans[side].length === 2) pair[0].picked = null;
    });
  }

  private done(): boolean {
    return this.seats.flat().every((seat) => seat.picked !== null);
  }

  /** The seat that a player fills now, or -1 when both are filled. */
  private activeSeat(side: 0 | 1, slot: number): number {
    return this.seats[side].findIndex((seat) => seat.picker === slot && seat.picked === null);
  }

  protected update(): void {
    if (this.done()) {
      if (++this.lockTicks === LINEUP.lockTicks) {
        const picks = this.seats.map((pair) => pair.map((seat) => seat.picked)) as Pair<Pair<AthleteDef>>;
        this.app.scenes.push(new MatchOptionsScene(this.app, { humans: this.humans, teams: this.teams, picks }));
      }
      return;
    }
    for (const side of [0, 1] as const) {
      for (const slot of this.humans[side]) {
        this.steer(side, slot);
        if (this.app.scenes.top !== this) return;
      }
    }
  }

  private steer(side: 0 | 1, slot: number): void {
    const { audio, input, scenes } = this.app;
    const m = input.menu(slot);
    const pair = this.seats[side];
    const { roster } = this.teams[side];
    if (m.back) {
      audio.play('menuBack');
      const last = [...pair].reverse().find((seat) => seat.picker === slot && seat.picked !== null);
      if (last) last.picked = null;
      else scenes.pop();
      return;
    }
    const at = this.activeSeat(side, slot);
    if (at < 0) return;
    const seat = pair[at];
    const taken = pair[at === 0 ? 1 : 0].picked;
    const step = (m.right || m.down ? 1 : 0) - (m.left || m.up ? 1 : 0);
    if (step) {
      do seat.cursor = cycle(seat.cursor, step, roster.length);
      while (roster[seat.cursor] === taken);
      audio.play('menuMove');
    } else if (accepts(m)) {
      seat.picked = roster[seat.cursor];
      audio.play('menuConfirm');
      for (const other of pair) {
        if (other.picked === null && roster[other.cursor] === seat.picked) other.cursor = cycle(other.cursor, 1, roster.length);
      }
    }
  }

  protected draw(ctx: Ctx2D): void {
    drawHeader(ctx, 'PICK TWO BIRDS', this.done() ? 'FEATHERS LOCKED' : 'THE REST GET THE BENCH');
    for (const side of [0, 1] as const) this.drawSide(ctx, side);
    drawFooter(ctx, [['< >', 'BROWSE', '#46d7ff'], ...menuHints(this.app.input, this.device, 'PICK')]);
  }

  private drawSide(ctx: Ctx2D, side: 0 | 1): void {
    const { y, w, h } = LINEUP.panel;
    const x = LINEUP.panel.x[side];
    const team = this.teams[side];
    const uniform = this.uniforms[side];
    const pair = this.seats[side];
    drawPanel(ctx, x, y, w, h, { style: pair.every((seat) => seat.picked) ? 'gold' : 'steel' });
    drawTeamBand(ctx, uniform, x + 4, y + 4, w - 8, LINEUP.band);
    drawLogo(ctx, team.logo, uniform, x + 16, y + 12, 16);
    drawText(ctx, team.name, x + 30, y + 8, { font: 'big', color: '#ffffff', shadow: UI.ink });
    const left = pair.filter((seat) => !seat.picked).length;
    drawText(ctx, left ? `PICK ${left} MORE` : 'SET', x + w - 10, y + 9, { align: 'right', color: '#ffffff', shadow: UI.ink });

    this.drawRoster(ctx, side, x, y + LINEUP.portraitY);

    const top = y + LINEUP.card.y;
    if (this.humans[side].length === 2) {
      pair.forEach((seat, i) => this.drawHalfCard(ctx, seat, side, x + 7 + i * 108, top));
      ctx.fillStyle = '#55498c';
      ctx.fillRect(x + w / 2, top, 1, LINEUP.card.h);
      return;
    }
    const current = pair.find((seat) => seat.picked === null) ?? pair[this.humans[side].length ? 1 : Math.floor(this.ticks / 150) % 2];
    this.drawCard(ctx, current.picked ?? team.roster[current.cursor], uniform, x + 8, top);
  }

  private drawRoster(ctx: Ctx2D, side: 0 | 1, x: number, y: number): void {
    const { portrait, portraitGap, panel } = LINEUP;
    const { roster } = this.teams[side];
    const pair = this.seats[side];
    const total = roster.length * portrait + (roster.length - 1) * portraitGap;
    const left = Math.round(x + (panel.w - total) / 2);
    roster.forEach((athlete, i) => {
      const px = left + i * (portrait + portraitGap);
      const owner = pair.find((seat) => seat.picked === athlete);
      const pointers = pair.filter((seat, s) => seat.picked === null && seat.cursor === i && (this.humans[side].length === 2 || s === this.activeSeat(side, seat.picker ?? -1)));
      const color = pointers.length ? PAD_COLORS[pointers[0].picker ?? 0] : undefined;
      if (color && Math.floor(this.t * 6) % 2) {
        ctx.fillStyle = color;
        ctx.fillRect(px - 4, y - 4, portrait + 8, portrait + 8);
      }
      const bench = !owner && !pointers.length && pair.every((seat) => seat.picked);
      drawPortrait(ctx, this.app.sprites, athlete, this.uniforms[side], px, y, portrait, { frame: owner ? UI.gold : color, dim: bench });
      if (owner) drawTag(ctx, owner.pilot === null ? 'CPU' : `P${owner.pilot + 1}`, px + portrait / 2, y + portrait - 4, owner.pilot === null ? CPU_COLOR : PAD_COLORS[owner.pilot]);
      pointers.forEach((seat, n) => {
        const slot = seat.picker ?? 0;
        drawTag(ctx, `P${slot + 1}`, px + portrait / 2 + (n - (pointers.length - 1) / 2) * 20, y - 5, PAD_COLORS[slot]);
      });
    });
  }

  private drawCard(ctx: Ctx2D, athlete: AthleteDef, uniform: Uniform, x: number, y: number): void {
    const species = speciesOf(athlete);
    const { w: stageW, h: stageH, floorH } = LINEUP.stage;
    ctx.fillStyle = '#141032';
    ctx.fillRect(x, y, 210, stageH);
    const frame = this.app.sprites.getFrame(athleteLook(athlete, uniform), {
      anim: 'stand', t: this.t, dur: 0, variant: 0, facing: 1, hasBall: false,
    });
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, stageW, stageH);
    ctx.clip();
    ctx.fillStyle = darken(uniform.primary, 0.6);
    ctx.fillRect(x, y, stageW, stageH);
    ctx.fillStyle = darken(uniform.primary, 0.75);
    ctx.fillRect(x, y + stageH - floorH, stageW, floorH);
    // Tall birds keep their head in the picture and lose their feet.
    const floorY = Math.max(y + stageH - 3, y + 3 - frame.headTopDy);
    ctx.drawImage(asImage(frame.canvas), Math.round(x + stageW / 2 - 3 - frame.ax), Math.round(floorY - frame.ay));
    ctx.restore();

    const tx = x + stageW + 7;
    drawText(ctx, athlete.name, tx, y + 4, { font: 'big', color: '#ffffff', color2: brightTone(uniform), shadow: UI.ink });
    drawText(ctx, athlete.nickname ? `"${athlete.nickname}"` : 'NO NICKNAME YET', tx, y + 16, { color: athlete.nickname ? UI.gold : '#6a5ca8' });
    drawText(ctx, species.label, tx, y + 28, { color: UI.cool });
    const labelW = measureText(species.label);
    drawText(ctx, `#${athlete.appearance.jerseyNumber}`, tx + labelW + 8, y + 28, { color: '#9d90c4' });
    drawText(ctx, ARCHETYPE_LABELS[athlete.archetype], tx, y + 38, { color: '#d8ccf8' });
    wrapText(species.specialty, 140).slice(0, 2).forEach((line, i) => drawText(ctx, line, tx, y + 51 + i * 9, { color: '#b8a8f0' }));

    ATTR_KEYS.forEach((key, i) => {
      const bx = x + (i >= 4 ? 107 : 0);
      const by = y + 76 + (i % 4) * LINEUP.barRow;
      drawText(ctx, ATTR_LABELS[key], bx, by + 2, { color: '#d8ccf8' });
      drawBar(ctx, bx + 20, by, athlete.attrs[key]);
    });
  }

  private drawHalfCard(ctx: Ctx2D, seat: Seat, side: 0 | 1, x: number, y: number): void {
    const athlete = seat.picked ?? this.teams[side].roster[seat.cursor];
    const slot = seat.pilot ?? 0;
    if (!seat.picked) drawSelection(ctx, x - 1, y - 2, 106, 23, this.t, PAD_COLORS[slot]);
    drawText(ctx, athlete.name, x + 52, y, { align: 'center', color: '#ffffff', shadow: UI.ink });
    drawText(ctx, speciesOf(athlete).label, x + 52, y + 11, { align: 'center', color: seat.picked ? UI.good : PAD_COLORS[slot], shadow: UI.ink });
    ATTR_KEYS.forEach((key, i) => {
      const by = y + 24 + i * LINEUP.barRow;
      drawText(ctx, ATTR_LABELS[key], x, by + 2, { color: '#d8ccf8' });
      drawBar(ctx, x + 20, by, athlete.attrs[key]);
    });
  }
}
