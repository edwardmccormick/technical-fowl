import type { Ctx2D } from '../../gfx/canvas';
import { drawText } from '../../gfx/font';
import { UI, drawPanel } from '../../gfx/ui';
import type { DeviceId, MenuInput } from '../../input';
import { VIEW } from '../../shared/projection';
import type { App } from '../context';
import type { MatchRequest } from '../flow';
import type { Scene } from '../scene';
import { PAD_COLORS, deviceName, menuHints, moveLabel } from './common';
import { ConfirmDialog, MenuList, accepts, drawDim, drawFooter, drawPortrait } from './widgets';
import type { GameState } from '../../sim/types';
import { clashFreeUniforms } from './common';

const PAUSE = {
  panel: { x: 140, y: 62, w: 200, h: 132 },
  careerNote: { y: 201, h: 17 },
  rowH: 20,
  controls: { x: 76, y: 40, w: 328, h: 196, rowH: 15 },
};

const QUIT_LINES: Record<MatchRequest['mode'], string> = {
  exhibition: 'THE GAME ENDS HERE AND NOBODY WINS. THE GEESE WILL HEAR ABOUT IT.',
  career: 'QUITTING RECORDS NOTHING: NO WIN, NO LOSS, NO STATS. THE GEESE WILL STILL KNOW.',
};

/** Menu input of the player who paused. If their device is gone, any device can answer. */
function pauserMenu(app: App, pad: number): MenuInput {
  const device = app.input.slots[pad];
  return app.input.menu(device && app.input.isConnected(device) ? pad : 'any');
}

export class PauseScene implements Scene {
  readonly overlay = true;
  private readonly menu = new MenuList([
    { id: 'resume', label: 'RESUME' },
    { id: 'controls', label: 'CONTROLS' },
    { id: 'quit', label: 'QUIT MATCH' },
  ]);

  constructor(
    private readonly app: App,
    private readonly state: GameState,
    private readonly pad: number,
    private readonly mode: MatchRequest['mode'],
    private readonly onQuit: () => void,
  ) {}

  private get device(): DeviceId {
    return this.app.input.slots[this.pad] ?? 'kb1';
  }

  tick(): void {
    const { app } = this;
    const m = pauserMenu(app, this.pad);
    // On a gamepad START is not confirm, so START closes the menu from any row.
    if (m.start && !m.confirm) {
      app.audio.play('menuBack');
      app.scenes.pop();
      return;
    }
    const event = this.menu.handle(m, app.audio);
    if (event.type === 'back') app.scenes.pop();
    if (event.type !== 'select') return;
    if (event.id === 'resume') app.scenes.pop();
    else if (event.id === 'controls') app.scenes.push(new ControlsScene(app, this.pad));
    else {
      app.scenes.push(new ConfirmDialog(app, {
        title: 'CHICKEN OUT?',
        lines: [QUIT_LINES[this.mode]],
        yes: 'QUIT',
        no: 'KEEP PLAYING',
        slot: app.input.isConnected(this.device) ? this.pad : 'any',
        onYes: this.onQuit,
      }));
    }
  }

  render(ctx: Ctx2D): void {
    const { panel, rowH } = PAUSE;
    const t = this.app.ticks / 60;
    const player = this.state.players.find((p) => p.slot.control.kind === 'human' && p.slot.control.pad === this.pad);
    drawDim(ctx);
    drawPanel(ctx, panel.x, panel.y, panel.w, panel.h, { title: 'TIME OUT' });
    if (player) {
      const uniform = clashFreeUniforms(this.state.setup.teams)[player.team];
      drawPortrait(ctx, this.app.sprites, player.slot.athlete, uniform, panel.x + 14, panel.y + 16, 34, { frame: PAD_COLORS[this.pad] });
      drawText(ctx, `P${this.pad + 1} NEEDS A MINUTE`, panel.x + 58, panel.y + 20, { color: PAD_COLORS[this.pad], shadow: UI.ink });
      drawText(ctx, player.slot.athlete.name, panel.x + 58, panel.y + 33, { font: 'big', color: '#ffffff', shadow: UI.ink });
    }
    this.menu.draw(ctx, panel.x + 12, panel.y + 60, panel.w - 24, t, { rowH, align: 'center' });
    if (this.mode === 'career') {
      const { y, h } = PAUSE.careerNote;
      ctx.fillStyle = UI.ink;
      ctx.fillRect(panel.x, y, panel.w, h);
      drawText(ctx, 'QUITTING RECORDS NOTHING', VIEW.width / 2, y + 5, { align: 'center', color: '#ffe08a' });
    }
    drawFooter(ctx, menuHints(this.app.input, this.device, 'SELECT', 'RESUME'));
  }
}

const CONTROL_ROWS = [
  ['turbo', 'TURBO', 'RUN FASTER, DUNK HARDER'],
  ['shoot', 'SHOOT', 'LET GO AT THE TOP OF THE JUMP'],
  ['pass', 'PASS', 'OR CALL FOR THE BALL'],
] as const;

export class ControlsScene implements Scene {
  readonly overlay = true;

  constructor(
    private readonly app: App,
    private readonly pad: number,
  ) {}

  tick(): void {
    const m = pauserMenu(this.app, this.pad);
    if (!m.back && !accepts(m)) return;
    this.app.audio.play('menuBack');
    this.app.scenes.pop();
  }

  render(ctx: Ctx2D): void {
    const { input } = this.app;
    const { x, y, w, h, rowH } = PAUSE.controls;
    const device = input.slots[this.pad] ?? 'kb1';
    const key = (action: 'turbo' | 'shoot' | 'pass') => input.describeBinding(device, action);
    drawDim(ctx);
    drawPanel(ctx, x, y, w, h, { title: 'CONTROLS' });
    drawText(ctx, `P${this.pad + 1} - ${deviceName(device)}`, VIEW.width / 2, y + 16, { align: 'center', color: PAD_COLORS[this.pad], shadow: UI.ink });
    const row = (i: number, button: string, name: string, note: string) => {
      const top = y + 29 + i * rowH;
      ctx.fillStyle = i % 2 ? '#241b52' : '#1b1542';
      ctx.fillRect(x + 10, top, w - 20, rowH - 1);
      drawText(ctx, button, x + 78, top + 4, { align: 'right', color: UI.gold, shadow: UI.ink });
      drawText(ctx, name, x + 88, top + 4, { color: '#ffffff', shadow: UI.ink });
      drawText(ctx, note, x + w - 16, top + 4, { align: 'right', color: '#b8a8f0' });
    };
    row(0, moveLabel(input, device), 'MOVE', 'WADDLE WITH PURPOSE');
    CONTROL_ROWS.forEach(([action, name, note], i) => row(i + 1, key(action), name, note));
    drawText(ctx, 'COMBOS', VIEW.width / 2, y + 95, { font: 'big', align: 'center', color: '#fff3c4', color2: UI.gold, shadow: UI.ink });
    const combo = (a: string, b: string) => `${a}+${b}`;
    row(5, `${key('turbo')} X2`, 'SPIN MOVE', 'WHILE RUNNING');
    row(6, combo(key('turbo'), key('shoot')), 'ALLEY-OOP', 'NO BALL, NEAR THE RIM');
    row(7, combo(key('turbo'), key('pass')), 'SHOVE', 'NOBODY IS CALLING THAT');
    row(8, key('shoot'), 'BLOCK', 'ON DEFENSE');
    row(9, key('pass'), 'STEAL', 'ON DEFENSE');
    drawFooter(ctx, menuHints(input, device, 'GOT IT').slice(0, 1));
  }
}
