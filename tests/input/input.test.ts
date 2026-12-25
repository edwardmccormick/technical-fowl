import { describe, expect, it } from 'vitest';
import { applyDeadzone, createInput, INPUT_CONFIG } from '../../src/input';
import { NEUTRAL_PAD } from '../../src/shared/types';

class FakeTarget {
  listeners = new Map<string, Set<(e: any) => void>>();
  addEventListener(type: string, fn: (e: any) => void) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(fn);
  }
  removeEventListener(type: string, fn: (e: any) => void) {
    this.listeners.get(type)?.delete(fn);
  }
  emit(type: string, event: object = {}) {
    this.listeners.get(type)?.forEach((fn) => fn({ preventDefault() {}, ...event }));
  }
  down(code: string, extra: object = {}) {
    this.emit('keydown', { code, ...extra });
  }
  up(code: string) {
    this.emit('keyup', { code });
  }
}

function fakePad(index: number) {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false }));
  return {
    index,
    connected: true,
    axes: [0, 0, 0, 0],
    buttons,
    press(i: number, value = 1) {
      buttons[i] = { pressed: value > 0.5, value, touched: true };
    },
    release(i: number) {
      buttons[i] = { pressed: false, value: 0, touched: false };
    },
  };
}

function setup(stored?: string) {
  const target = new FakeTarget();
  const pads: (ReturnType<typeof fakePad> | null)[] = [null, null, null, null];
  const data = new Map<string, string>();
  if (stored !== undefined) data.set(INPUT_CONFIG.storageKey, stored);
  const storage = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
  const clock = { t: 0 };
  const make = () =>
    createInput({ target, getGamepads: () => pads as unknown as Gamepad[], storage, now: () => clock.t });
  return { target, pads, storage, data, clock, make, input: make() };
}

describe('keyboard', () => {
  it('reports held states and normalizes diagonals', () => {
    const { input, target } = setup();
    input.assign(0, 'kb1');
    input.assign(1, 'kb2');
    target.down('KeyD');
    target.down('KeyW');
    target.down('KeyG');
    target.down('ArrowLeft');
    target.down('KeyJ');
    input.poll();
    const one = input.getPad(0);
    expect(one.mx).toBeCloseTo(Math.SQRT1_2);
    expect(one.my).toBeCloseTo(-Math.SQRT1_2);
    expect(one).toMatchObject({ shoot: true, turbo: false, pass: false });
    expect(input.getPad(1)).toEqual({ mx: -1, my: 0, turbo: true, shoot: false, pass: false });
    target.up('KeyG');
    input.poll();
    expect(input.getPad(0).shoot).toBe(false);
  });

  it('keeps a tap that is shorter than one frame for one poll', () => {
    const { input, target } = setup();
    input.assign(0, 'kb1');
    target.down('KeyG');
    target.up('KeyG');
    input.poll();
    expect(input.getPad(0).shoot).toBe(true);
    expect(input.menu(0).confirm).toBe(true);
    input.poll();
    expect(input.getPad(0).shoot).toBe(false);
    expect(input.menu(0).confirm).toBe(false);
  });

  it('clears keys on blur', () => {
    const { input, target } = setup();
    input.assign(0, 'kb1');
    target.down('KeyD');
    input.poll();
    target.emit('blur');
    input.poll();
    expect(input.getPad(0)).toEqual(NEUTRAL_PAD);
  });

  it('has no key shared between the two layouts', () => {
    const { input } = setup();
    const a = Object.values(input.getBindings('kb1')).flat();
    const b = Object.values(input.getBindings('kb2')).flat();
    expect(a.filter((code) => b.includes(code))).toEqual([]);
  });
});

describe('gamepad', () => {
  it('applies a radial deadzone with rescale', () => {
    expect(applyDeadzone(0.2, 0)).toEqual([0, 0]);
    expect(applyDeadzone(1, 0)).toEqual([1, 0]);
    expect(applyDeadzone(0.625, 0)[0]).toBeCloseTo(0.5);
    expect(Math.hypot(...applyDeadzone(1, 1))).toBeCloseTo(1);
  });

  it('maps buttons, and the d-pad overrides the stick', () => {
    const { input, pads } = setup();
    pads[0] = fakePad(0);
    input.assign(2, 'gp0');
    pads[0].axes = [1, 0, 0, 0];
    pads[0].press(7, 0.4);
    pads[0].press(3);
    pads[0].press(1);
    input.poll();
    expect(input.getPad(2)).toEqual({ mx: 1, my: 0, turbo: true, shoot: true, pass: true });
    pads[0].press(14);
    input.poll();
    expect(input.getPad(2).mx).toBe(-1);
  });

  it('keeps the slot and reports a disconnect', () => {
    const { input, pads } = setup();
    pads[1] = fakePad(1);
    input.assign(0, 'gp1');
    input.poll();
    expect(input.isConnected('gp1')).toBe(true);
    expect(input.connectedDevices()).toEqual(['kb1', 'kb2', 'gp1']);
    pads[1] = null;
    input.poll();
    expect(input.isConnected('gp1')).toBe(false);
    expect(input.slots[0]).toBe('gp1');
    expect(input.getPad(0)).toEqual(NEUTRAL_PAD);
  });
});

describe('slots and menus', () => {
  it('assigns one slot per device and auto-assigns the keyboard', () => {
    const { input } = setup();
    input.autoAssign();
    expect(input.slots).toEqual(['kb1', null, null, null]);
    input.assign(2, 'kb1');
    expect(input.slots).toEqual([null, null, 'kb1', null]);
    input.autoAssign();
    expect(input.slots[0]).toBeNull();
    input.unassign(2);
    expect(input.getPad(2)).toEqual(NEUTRAL_PAD);
  });

  it('reports the devices that pressed something', () => {
    const { input, target, pads } = setup();
    pads[3] = fakePad(3);
    input.poll();
    target.down('ArrowUp');
    pads[3].press(0);
    input.poll();
    expect(input.deviceJustPressedAnything()).toEqual(['kb2', 'gp3']);
    input.poll();
    expect(input.deviceJustPressedAnything()).toEqual([]);
  });

  it('repeats held directions after the delay', () => {
    const { input, target, clock } = setup();
    target.down('KeyS');
    const seen: number[] = [];
    for (let t = 0; t <= 600; t += 10) {
      clock.t = t;
      input.poll();
      if (input.menu('any').down) seen.push(t);
    }
    expect(seen).toEqual([0, 350, 460, 570]);
  });

  it('gives edges only for confirm, back and start, and reads the stick', () => {
    const { input, pads, target } = setup();
    pads[0] = fakePad(0);
    pads[0].press(0);
    pads[0].press(9);
    pads[0].axes = [0, -0.9, 0, 0];
    input.poll();
    expect(input.menu('any')).toMatchObject({ confirm: true, start: true, up: true, back: false });
    input.poll();
    expect(input.menu('any')).toMatchObject({ confirm: false, start: false, up: false });
    target.down('Escape');
    input.poll();
    expect(input.menu('any').back).toBe(true);
  });
});

describe('remapping', () => {
  it('swaps a conflicting key and persists', () => {
    const { input, make, target } = setup();
    input.setBinding('kb1', 'shoot', 'KeyH');
    expect(input.getBindings('kb1').shoot).toEqual(['KeyH']);
    expect(input.getBindings('kb1').pass).toEqual(['KeyG']);
    const again = make();
    again.assign(0, 'kb1');
    target.down('KeyH');
    again.poll();
    expect(again.getPad(0)).toMatchObject({ shoot: true, pass: false });
    expect(again.describeBinding('kb1', 'shoot')).toBe('H');
    again.resetBindings('kb1');
    expect(make().getBindings('kb1').shoot).toEqual(['KeyG']);
  });

  it('takes a key away from the other layout', () => {
    const { input } = setup();
    input.setBinding('kb1', 'turbo', 'KeyJ');
    expect(input.getBindings('kb2').turbo).toEqual(['KeyF']);
    input.resetBindings('kb1');
    expect(input.getBindings('kb2').turbo.length).toBeGreaterThan(0);
  });

  it('captures the next key and hides it from the menu', async () => {
    const { input, target } = setup();
    const pending = input.captureNext('kb1');
    target.down('KeyG');
    input.poll();
    expect(await pending).toBe('KeyG');
    expect(input.menu('any').confirm).toBe(false);
  });

  it('captures a new pad button, not one that is already held', async () => {
    const { input, pads } = setup();
    pads[0] = fakePad(0);
    input.assign(0, 'gp0');
    pads[0].press(0);
    input.poll();
    const pending = input.captureNext('gp0');
    input.poll();
    pads[0].press(4);
    input.poll();
    expect(await pending).toBe('b4');
    input.setBinding('gp0', 'pass', 'b4');
    expect(input.describeBinding('gp0', 'pass')).toBe('LB');
    expect(input.getPad(0).pass).toBe(false);
  });

  it('resolves null on cancel', async () => {
    const { input } = setup();
    const pending = input.captureNext('kb2');
    input.cancelCapture();
    expect(await pending).toBeNull();
  });

  it.each(['{nope', 'null', '{"version":99}', '{"version":1,"devices":{"kb1":{"shoot":[5]},"gp0":{"pass":["KeyA"]}}}'])(
    'loads defaults from corrupt storage %s',
    (stored) => {
      const { input } = setup(stored);
      expect(input.getBindings('kb1').shoot).toEqual(['KeyG']);
      expect(input.getBindings('gp0').pass).toEqual(['b1']);
    },
  );

  it('labels the default hints', () => {
    const { input } = setup();
    expect(input.describeBinding('kb1', 'turbo')).toBe('F');
    expect(input.describeBinding('gp0', 'turbo')).toBe('RT');
    expect(input.describeBinding('gp0', 'shoot')).toBe('X');
  });
});
