import type { Ctx2D } from '../../gfx/canvas';
import { drawText } from '../../gfx/font';
import { UI, drawPanel } from '../../gfx/ui';
import { INPUT_ACTIONS, type DeviceId, type InputAction } from '../../input';
import { DEFAULT_RULES } from '../../shared/types';
import type { App } from '../context';
import { DIFFICULTIES, DIFFICULTY_LABELS, HOT, MenuScene, QUARTER_LENGTHS, deviceName, menuHints, minutes, stepOption } from './common';
import { MenuList, cycle, drawChooser, drawFooter, drawHeader, wrapText, type MenuItem } from './widgets';

export const OPTIONS = {
  clockRates: [1, 1.5, 2, 3],
  /** The sim has no "off" switch, so the clock starts higher than any quarter can last. */
  shotClockOff: 999,
  volumeSteps: 10,
  captureTimeoutTicks: 360,
  panel: { x: 60, y: 38, w: 360, h: 180 },
  rowH: 18,
  helpY: 231,
  capture: { x: 130, w: 220, h: 50, upperY: 72, lowerY: 176 },
  remap: { panel: { x: 60, y: 54, w: 360, h: 190 }, rowH: 16, chooserY: 34 },
};

const VOLUMES = ['master', 'music', 'sfx'] as const;
type VolumeId = (typeof VOLUMES)[number];

const HELP: Record<string, string> = {
  difficulty: 'HOW HARD THE CPU BIRDS PECK.',
  quarter: 'GAME-CLOCK TIME IN EACH QUARTER.',
  clock: 'HOW FAST THE GAME CLOCK FLIES. TIME IS A FLAT BIRD.',
  shotClock: 'TURN IT OFF AND SOMEBODY WILL HOLD THE BALL FOREVER.',
  master: 'EVERYTHING, HONKS INCLUDED.',
  music: 'THE BAND. THEY ARE PAID IN SEED.',
  sfx: 'DUNKS, SQUEAKS, AND BRUISES.',
  controls: 'TEACH EVERY WING A NEW TRICK.',
  done: 'BACK TO THE NEST.',
};

export class OptionsScene extends MenuScene {
  private readonly menu = new MenuList(this.items());
  private saveFailed = false;

  private items(): MenuItem[] {
    const { difficulty, rules, audio } = this.app.save.settings;
    const bar = (id: VolumeId) => Math.round(audio[id] * OPTIONS.volumeSteps);
    return [
      { id: 'difficulty', label: 'DIFFICULTY', value: DIFFICULTY_LABELS[difficulty] },
      { id: 'quarter', label: 'QUARTER LENGTH', value: minutes(rules.periodSeconds) },
      { id: 'clock', label: 'CLOCK SPEED', value: `X${rules.clockRate}` },
      { id: 'shotClock', label: 'SHOT CLOCK', value: rules.shotClockSeconds >= OPTIONS.shotClockOff ? 'OFF' : 'ON' },
      { id: 'master', label: 'MASTER VOLUME', bar: bar('master') },
      { id: 'music', label: 'MUSIC', bar: bar('music') },
      { id: 'sfx', label: 'SOUND EFFECTS', bar: bar('sfx') },
      { id: 'controls', label: 'CONTROLS', note: 'REMAP' },
      { id: 'done', label: 'DONE' },
    ];
  }

  protected update(): void {
    const { app } = this;
    const event = this.menu.handle(app.input.menu('any'), app.audio);
    if (event.type === 'none') return;
    if (event.type === 'back') app.scenes.pop();
    else if (event.type === 'select' && event.id === 'done') app.scenes.pop();
    else if (event.type === 'select' && event.id === 'controls') app.scenes.push(new RemapScene(app, this.device));
    else this.change(event.id, event.type === 'left' ? -1 : 1);
  }

  private change(id: string, step: 1 | -1): void {
    const { settings } = this.app.save;
    const { rules } = settings;
    if (id === 'difficulty') settings.difficulty = stepOption(DIFFICULTIES, settings.difficulty, step);
    else if (id === 'quarter') rules.periodSeconds = stepOption<number>(QUARTER_LENGTHS, rules.periodSeconds, step);
    else if (id === 'clock') rules.clockRate = stepOption(OPTIONS.clockRates, rules.clockRate, step);
    else if (id === 'shotClock') {
      rules.shotClockSeconds = rules.shotClockSeconds >= OPTIONS.shotClockOff ? DEFAULT_RULES.shotClockSeconds : OPTIONS.shotClockOff;
    } else {
      const volume = VOLUMES.find((v) => v === id);
      if (!volume) return;
      const level = Math.round(settings.audio[volume] * OPTIONS.volumeSteps) + step;
      settings.audio[volume] = Math.max(0, Math.min(OPTIONS.volumeSteps, level)) / OPTIONS.volumeSteps;
      this.app.audio.setVolume({ [volume]: settings.audio[volume] });
      if (volume !== 'music') this.app.audio.play('swish');
    }
    this.saveFailed = !this.app.persist();
    this.menu.setItems(this.items());
  }

  protected draw(ctx: Ctx2D): void {
    const { panel, rowH, helpY } = OPTIONS;
    drawHeader(ctx, 'OPTIONS', 'RUFFLE SOME SETTINGS');
    drawPanel(ctx, panel.x, panel.y, panel.w, panel.h);
    this.menu.draw(ctx, panel.x + 10, panel.y + 9, panel.w - 20, this.t, { rowH, valueW: 120 });
    const help = this.saveFailed ? 'THE SAVE FAILED. THESE SETTINGS LAST UNTIL YOU CLOSE THE GAME.' : HELP[this.menu.current.id];
    drawText(ctx, help, 240, helpY, { align: 'center', color: this.saveFailed ? HOT : '#ffe08a', shadow: UI.ink });
    drawFooter(ctx, [['< >', 'CHANGE', '#46d7ff'], ...menuHints(this.app.input, this.device)]);
  }
}

const ACTION_LABELS: Record<InputAction, string> = {
  up: 'MOVE UP',
  down: 'MOVE DOWN',
  left: 'MOVE LEFT',
  right: 'MOVE RIGHT',
  turbo: 'TURBO',
  shoot: 'SHOOT / BLOCK',
  pass: 'PASS / STEAL',
  start: 'PAUSE',
  back: 'BACK',
};

export class RemapScene extends MenuScene {
  private target: DeviceId;
  private readonly menu: MenuList;
  private capturing: InputAction | null = null;
  private captureTicks = 0;

  constructor(app: App, device: DeviceId) {
    super(app);
    this.target = app.input.isConnected(device) ? device : 'kb1';
    this.menu = new MenuList(this.items());
  }

  exit(): void {
    this.app.input.cancelCapture();
  }

  private items(): MenuItem[] {
    return [
      ...INPUT_ACTIONS.map((action) => ({
        id: action,
        label: ACTION_LABELS[action],
        note: this.capturing === action ? 'PRESS SOMETHING...' : this.app.input.describeBinding(this.target, action),
      })),
      { id: 'reset', label: 'RESET TO DEFAULTS' },
      { id: 'done', label: 'DONE' },
    ];
  }

  protected update(): void {
    const { app } = this;
    if (this.capturing) {
      if (++this.captureTicks >= OPTIONS.captureTimeoutTicks || !app.input.isConnected(this.target)) app.input.cancelCapture();
      return;
    }
    const devices = app.input.connectedDevices();
    if (!devices.includes(this.target)) this.target = devices[0] ?? 'kb1';
    const m = app.input.menu('any');
    if (m.left || m.right) {
      this.target = devices[cycle(devices.indexOf(this.target), m.left ? -1 : 1, devices.length)];
      app.audio.play('menuMove');
    } else {
      const event = this.menu.handle(m, app.audio);
      if (event.type === 'back' || (event.type === 'select' && event.id === 'done')) {
        app.scenes.pop();
        return;
      }
      if (event.type === 'select') {
        if (event.id === 'reset') app.input.resetBindings(this.target);
        else this.capture(event.id as InputAction);
      }
    }
    this.menu.setItems(this.items());
  }

  private capture(action: InputAction): void {
    const { input, audio } = this.app;
    const device = this.target;
    this.capturing = action;
    this.captureTicks = 0;
    void input.captureNext(device).then((code) => {
      if (code) input.setBinding(device, action, code);
      audio.play(code ? 'menuConfirm' : 'menuBack');
      this.capturing = null;
      this.menu.setItems(this.items());
    });
  }

  protected draw(ctx: Ctx2D): void {
    const { panel, rowH, chooserY } = OPTIONS.remap;
    const { input } = this.app;
    drawHeader(ctx, 'CONTROLS', `${input.connectedDevices().length} DEVICES CONNECTED`);
    drawChooser(ctx, deviceName(this.target), 150, chooserY, 180, { active: !this.capturing, t: this.t, color: UI.gold });
    drawPanel(ctx, panel.x, panel.y, panel.w, panel.h);
    this.menu.draw(ctx, panel.x + 10, panel.y + 7, panel.w - 20, this.t, { rowH, color: this.capturing ? HOT : undefined, cursors: !this.capturing });
    if (this.capturing) {
      const left = Math.ceil((OPTIONS.captureTimeoutTicks - this.captureTicks) / 60);
      const lines = wrapText(`PRESS A ${this.target.startsWith('gp') ? 'BUTTON' : 'KEY'} FOR ${ACTION_LABELS[this.capturing]}`, 200);
      const { x, w, h, upperY, lowerY } = OPTIONS.capture;
      const y = this.menu.index < INPUT_ACTIONS.length / 2 ? lowerY : upperY;
      drawPanel(ctx, x, y, w, h, { style: 'red' });
      lines.forEach((line, i) => drawText(ctx, line, 240, y + 11 + i * 11, { align: 'center', color: '#ffffff', shadow: UI.ink }));
      drawText(ctx, `GIVING UP IN ${left}`, 240, y + 32, { align: 'center', color: '#ffb0a0', shadow: UI.ink });
    }
    drawFooter(ctx, this.capturing
      ? [[deviceName(this.target), 'IS LISTENING', HOT]]
      : [['< >', 'DEVICE', '#46d7ff'], ...menuHints(input, this.device, 'CHANGE')]);
  }
}

export function openOptions(app: App): void {
  app.scenes.push(new OptionsScene(app));
}
