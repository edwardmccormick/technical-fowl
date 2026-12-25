import type { Ctx2D } from '../../gfx/canvas';
import { drawText } from '../../gfx/font';
import { UI, drawCursor, drawPanel } from '../../gfx/ui';
import { KEYBOARD_IDS, type DeviceId } from '../../input';
import type { App } from '../context';
import { CPU_COLOR, HOT, MenuScene, PAD_COLORS, backLabel, confirmLabel, deviceName, moveLabel } from './common';
import { TeamSelectScene } from './teamSelect';
import { accepts, drawFooter, drawHeader, drawHints, type Hint } from './widgets';

const JOIN = {
  slots: 4,
  perSide: 2,
  countdownTicks: 120,
  card: { x: 8, y: 36, w: 110, h: 158, gap: 8 },
  strip: { x: 8, y: 204, w: 464, h: 40 },
  side: { label: ['LEFT TEAM', 'RIGHT TEAM'], color: ['#ff7a5a', '#5ab4ff'] },
} as const;

interface Seat {
  side: 0 | 1;
  ready: boolean;
}

export class JoinScene extends MenuScene {
  private readonly seats: (Seat | null)[] = [null, null, null, null];
  private countdown = 0;

  constructor(app: App, first: DeviceId) {
    super(app);
    for (let slot = 0; slot < JOIN.slots; slot++) app.input.unassign(slot);
    this.device = first;
    this.join(first);
  }

  resume(): void {
    super.resume();
    this.countdown = 0;
    for (const seat of this.seats) if (seat) seat.ready = false;
  }

  /** Input slots per side, in player order. */
  humans(): [number[], number[]] {
    const on = (side: 0 | 1) => this.seats.flatMap((seat, slot) => (seat?.side === side ? [slot] : []));
    return [on(0), on(1)];
  }

  private join(device: DeviceId): void {
    const slot = this.seats.indexOf(null);
    if (slot < 0) return;
    const [left, right] = this.humans();
    this.app.input.assign(slot, device);
    this.seats[slot] = { side: left.length <= right.length ? 0 : 1, ready: false };
    this.countdown = 0;
  }

  /**
   * Only SHOOT or confirm adds a player. Both keyboard halves share one keyboard, so a player who
   * touches the arrow keys must not add a second one.
   */
  private asksToJoin(device: DeviceId): boolean {
    const { input } = this.app;
    // Menu and pad reads go through a slot, so the device borrows a free one.
    const slot = this.seats.indexOf(null);
    input.assign(slot, device);
    const yes = input.menu(slot).confirm || input.getPad(slot).shoot;
    input.unassign(slot);
    return yes;
  }

  private leave(slot: number): void {
    this.seats[slot] = null;
    this.app.input.unassign(slot);
    if (this.seats.every((seat) => seat === null)) this.close();
  }

  private close(): void {
    this.app.input.assign(0, this.device);
    this.app.scenes.pop();
  }

  protected update(): void {
    const { input, audio, scenes } = this.app;
    const newcomers = input.deviceJustPressedAnything().filter((d) => !input.slots.includes(d));
    const allReady = this.allReady();

    for (let slot = 0; slot < JOIN.slots; slot++) {
      const seat = this.seats[slot];
      if (!seat) continue;
      const m = input.menu(slot);
      if (m.back) {
        audio.play('menuBack');
        this.countdown = 0;
        if (seat.ready) seat.ready = false;
        else {
          this.leave(slot);
          if (scenes.top !== this) return;
        }
      } else if ((m.left || m.right) && !seat.ready) this.move(seat, m.left ? 0 : 1);
      else if (accepts(m)) {
        audio.play('menuConfirm');
        if (allReady) this.countdown = JOIN.countdownTicks;
        seat.ready = true;
      }
    }

    for (const device of newcomers) {
      if (!this.seats.includes(null)) break;
      if (!this.asksToJoin(device)) continue;
      this.join(device);
      audio.play('catch');
    }

    if (!this.allReady()) this.countdown = 0;
    else if (++this.countdown >= JOIN.countdownTicks) scenes.push(new TeamSelectScene(this.app, this.humans()));
  }

  private allReady(): boolean {
    const joined = this.seats.filter((seat) => seat !== null);
    return joined.length > 0 && joined.every((seat) => seat.ready);
  }

  private move(seat: Seat, side: 0 | 1): void {
    if (seat.side === side) return;
    const full = this.humans()[side].length >= JOIN.perSide;
    this.app.audio.play(full ? 'turboEmpty' : 'menuMove');
    if (!full) seat.side = side;
  }

  protected draw(ctx: Ctx2D): void {
    drawHeader(ctx, "WHO'S FLYING?", '1 TO 4 PLAYERS');
    for (let slot = 0; slot < JOIN.slots; slot++) this.drawCard(ctx, slot);
    this.drawStrip(ctx);
    const { input } = this.app;
    drawFooter(ctx, [
      ['< >', 'SWITCH TEAM', '#46d7ff'],
      [confirmLabel(input, this.device), 'READY'],
      [backLabel(this.device), 'LEAVE', HOT],
    ]);
  }

  private drawCard(ctx: Ctx2D, slot: number): void {
    const { x: left, y, w, h, gap } = JOIN.card;
    const x = left + slot * (w + gap);
    const cx = x + w / 2;
    const seat = this.seats[slot];
    const device = this.app.input.slots[slot];
    const color = PAD_COLORS[slot];
    if (!seat || !device) {
      drawPanel(ctx, x, y, w, h, { style: 'dark' });
      drawText(ctx, `P${slot + 1}`, cx, y + 14, { font: 'big', scale: 2, align: 'center', color: '#4a3f80', shadow: UI.ink });
      if ((this.ticks + slot * 12) % 70 < 48) {
        ['PRESS', 'SHOOT', 'TO JOIN'].forEach((line, i) =>
          drawText(ctx, line, cx, y + 58 + i * 13, { font: 'big', align: 'center', color: '#c4b8e8', shadow: UI.ink }));
      }
      const { input } = this.app;
      const keyboard = KEYBOARD_IDS.find((id) => !input.slots.includes(id));
      const keys = [...(keyboard ? [`KEY ${input.describeBinding(keyboard, 'shoot')}`] : []), 'PAD A OR X'];
      keys.forEach((line, i) => drawText(ctx, line, cx, y + 102 + i * 11, { align: 'center', color: '#9d90c4' }));
      drawText(ctx, 'OR LEAVE IT', cx, y + 130, { align: 'center', color: '#6a5ca8' });
      drawText(ctx, 'TO THE CPU', cx, y + 140, { align: 'center', color: '#6a5ca8' });
      return;
    }
    drawPanel(ctx, x, y, w, h, { style: seat.ready ? 'gold' : 'steel' });
    drawText(ctx, `P${slot + 1}`, cx, y + 10, { font: 'big', scale: 2, align: 'center', color, outline: UI.ink });
    drawText(ctx, deviceName(device), cx, y + 33, { align: 'center', color: '#d8ccf8', shadow: UI.ink });

    const sideColor = JOIN.side.color[seat.side];
    ctx.fillStyle = UI.ink;
    ctx.fillRect(x + 8, y + 45, w - 16, 19);
    ctx.fillStyle = sideColor;
    ctx.fillRect(x + 9, y + 46, w - 18, 17);
    drawText(ctx, JOIN.side.label[seat.side], cx + (seat.side === 0 ? 5 : -5), y + 50, { font: 'big', align: 'center', color: UI.ink });
    if (seat.side === 0) drawCursor(ctx, x + 4, y + 54, this.t, 'left', color);
    else drawCursor(ctx, x + w - 4, y + 54, this.t, 'right', color);

    const { input } = this.app;
    const rows: [string, string][] = [
      ['MOVE', moveLabel(input, device)],
      ['TURBO', input.describeBinding(device, 'turbo')],
      ['SHOOT', input.describeBinding(device, 'shoot')],
      ['PASS', input.describeBinding(device, 'pass')],
    ];
    rows.forEach(([label, key], i) => {
      const ry = y + 71 + i * 12;
      ctx.fillStyle = i % 2 ? '#241b52' : '#1b1542';
      ctx.fillRect(x + 8, ry, w - 16, 11);
      drawText(ctx, label, x + 12, ry + 2, { color: '#b8a8f0' });
      drawText(ctx, key, x + w - 12, ry + 2, { align: 'right', color: UI.gold });
    });

    if (seat.ready) {
      drawText(ctx, 'READY!', cx, y + 127, { font: 'big', scale: 2, align: 'center', color: '#f0ffd8', color2: UI.good, outline: UI.ink });
    } else {
      const hint: Hint = [confirmLabel(input, device), 'READY UP'];
      if (this.ticks % 60 < 42) drawHints(ctx, [hint], cx, y + 129);
    }
  }

  private drawStrip(ctx: Ctx2D): void {
    const { x, y, w, h } = JOIN.strip;
    drawPanel(ctx, x, y, w, h, { style: 'dark' });
    this.humans().forEach((slots, side) => {
      const edge = side === 0 ? x + 14 : x + w - 14;
      const align = side === 0 ? 'left' : 'right';
      drawText(ctx, JOIN.side.label[side], edge, y + 8, { align, color: JOIN.side.color[side], shadow: UI.ink });
      const birds = [slots[0], slots[1]].map((slot) => (slot === undefined ? { text: 'CPU', color: CPU_COLOR } : { text: `P${slot + 1}`, color: PAD_COLORS[slot] }));
      birds.forEach((bird, i) =>
        drawText(ctx, bird.text, edge + (side === 0 ? 1 : -1) * i * 40, y + 20, { font: 'big', align, color: bird.color, shadow: UI.ink }));
    });
    const going = this.allReady();
    const seconds = Math.ceil((JOIN.countdownTicks - this.countdown) / 60);
    drawText(ctx, going ? `TIP-OFF PLANS IN ${seconds}` : 'VS', x + w / 2, y + (going ? 11 : 11), {
      font: 'big', scale: going ? 1 : 2, align: 'center', color: '#ffffff', color2: UI.gold, outline: UI.ink,
    });
    if (going) drawText(ctx, 'LAST CALL FOR MORE BIRDS', x + w / 2, y + 25, { align: 'center', color: '#b8a8f0' });
  }
}
