import { NEUTRAL_PAD, type PadInput } from '../shared/types';
import {
  type Bindings,
  type DeviceId,
  type InputAction,
  type StorageLike,
  DEVICE_IDS,
  GAMEPAD_IDS,
  INPUT_ACTIONS,
  INPUT_CONFIG,
  KEYBOARD_IDS,
  cloneBindings,
  codeLabel,
  defaultBindings,
  isKeyboard,
  loadBindings,
  saveBindings,
} from './bindings';

export interface KeyEventTarget {
  addEventListener(type: string, listener: (event: any) => void): void;
  removeEventListener(type: string, listener: (event: any) => void): void;
}

export interface InputEnv {
  target?: KeyEventTarget;
  getGamepads?: () => (Gamepad | null)[];
  storage?: StorageLike;
  /** Milliseconds. Drives menu key repeat. */
  now?: () => number;
}

export interface MenuInput {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  confirm: boolean;
  back: boolean;
  start: boolean;
}

export interface InputManager {
  /** Call once per rendered frame. All reads reflect the latest poll. */
  poll(): void;
  readonly slots: readonly (DeviceId | null)[];
  assign(slot: number, device: DeviceId): void;
  unassign(slot: number): void;
  autoAssign(): void;
  connectedDevices(): DeviceId[];
  isConnected(device: DeviceId): boolean;
  deviceJustPressedAnything(): DeviceId[];
  getPad(slot: number): PadInput;
  menu(slot: number | 'any'): MenuInput;
  getBindings(device: DeviceId): Bindings;
  setBinding(device: DeviceId, action: InputAction, code: string): void;
  resetBindings(device: DeviceId): void;
  /** Resolves with the next key or button on the device, or null if the capture is cancelled. */
  captureNext(device: DeviceId): Promise<string | null>;
  cancelCapture(): void;
  describeBinding(device: DeviceId, action: InputAction): string;
  dispose(): void;
}

const DIRECTIONS = ['up', 'down', 'left', 'right'] as const;
type Direction = (typeof DIRECTIONS)[number];

interface DeviceFrame {
  held: Set<string>;
  pressed: Set<string>;
  stickX: number;
  stickY: number;
}

const emptyFrame = (): DeviceFrame => ({ held: new Set(), pressed: new Set(), stickX: 0, stickY: 0 });

const emptyMenu = (): MenuInput => ({
  up: false,
  down: false,
  left: false,
  right: false,
  confirm: false,
  back: false,
  start: false,
});

export function applyDeadzone(x: number, y: number, deadzone = INPUT_CONFIG.deadzone): [number, number] {
  const length = Math.hypot(x, y);
  if (!(length > deadzone)) return [0, 0];
  const scale = Math.min(1, (length - deadzone) / (1 - deadzone)) / length;
  return [x * scale, y * scale];
}

export function createInput(env: InputEnv = {}): InputManager {
  const browser = typeof window !== 'undefined';
  const target: KeyEventTarget | undefined = env.target ?? (browser ? window : undefined);
  const getGamepads =
    env.getGamepads ??
    (() => (typeof navigator !== 'undefined' && navigator.getGamepads ? Array.from(navigator.getGamepads()) : []));
  let storage = env.storage;
  if (!storage && browser) {
    try {
      storage = window.localStorage;
    } catch {
      storage = undefined;
    }
  }
  const now = env.now ?? (() => performance.now());

  const bindings = loadBindings(storage);
  const slots: (DeviceId | null)[] = [null, null, null, null];

  const keysDown = new Set<string>();
  // Keys that went down since the last poll. A tap shorter than one frame stays visible.
  const keysQueued = new Set<string>();
  let keyboard = { held: new Set<string>(), pressed: new Set<string>() };

  const frames = {} as Record<DeviceId, DeviceFrame>;
  for (const id of DEVICE_IDS) frames[id] = emptyFrame();
  const connected = new Set<DeviceId>(KEYBOARD_IDS);
  const menus = {} as Record<DeviceId, MenuInput>;
  for (const id of DEVICE_IDS) menus[id] = emptyMenu();
  const repeatAt = new Map<string, number>();

  let capture: { device: DeviceId; resolve: (code: string | null) => void } | null = null;
  // A captured press stays hidden until its release, so it cannot also act in the menu.
  const swallowed = new Set<string>();

  function isGameKey(code: string): boolean {
    return (
      code === 'Space' ||
      KEYBOARD_IDS.some((id) => INPUT_ACTIONS.some((action) => bindings[id][action].includes(code)))
    );
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const code = event.code;
    if (!code) return;
    // Browser shortcuts stay with the browser. macOS also drops keyup events while Meta is down.
    if (event.metaKey || (event.ctrlKey && !code.startsWith('Control'))) return;
    if (capture && isKeyboard(capture.device)) {
      event.preventDefault?.();
      if (event.repeat) return;
      swallowed.add(`key:${code}`);
      finishCapture(code);
      return;
    }
    if (isGameKey(code)) event.preventDefault?.();
    if (event.repeat) return;
    keysDown.add(code);
    keysQueued.add(code);
  };
  const onKeyUp = (event: KeyboardEvent) => {
    keysDown.delete(event.code);
    swallowed.delete(`key:${event.code}`);
  };
  const onBlur = () => {
    keysDown.clear();
    keysQueued.clear();
    swallowed.clear();
  };

  target?.addEventListener('keydown', onKeyDown);
  target?.addEventListener('keyup', onKeyUp);
  target?.addEventListener('blur', onBlur);

  function finishCapture(code: string | null): void {
    const pending = capture;
    capture = null;
    pending?.resolve(code);
  }

  function sampleGamepads(): void {
    let pads: (Gamepad | null)[];
    try {
      pads = getGamepads();
    } catch {
      pads = [];
    }
    GAMEPAD_IDS.forEach((id, index) => {
      const pad = pads[index];
      const previous = frames[id];
      const frame = emptyFrame();
      frames[id] = frame;
      if (!pad || pad.connected === false) {
        connected.delete(id);
        return;
      }
      connected.add(id);
      pad.buttons.forEach((button, i) => {
        const code = `b${i}`;
        const down = button.pressed || button.value > INPUT_CONFIG.triggerThreshold;
        if (!down) {
          swallowed.delete(`${id}:${code}`);
          return;
        }
        if (swallowed.has(`${id}:${code}`)) return;
        frame.held.add(code);
        if (!previous.held.has(code)) frame.pressed.add(code);
      });
      frame.stickX = pad.axes[0] ?? 0;
      frame.stickY = pad.axes[1] ?? 0;
    });

    if (capture && !isKeyboard(capture.device)) {
      const id = capture.device;
      const code = frames[id].pressed.values().next().value;
      if (code !== undefined) {
        swallowed.add(`${id}:${code}`);
        frames[id].held.delete(code);
        frames[id].pressed.delete(code);
        finishCapture(code);
      }
    }
  }

  function has(set: Set<string>, codes: readonly string[]): boolean {
    return codes.some((code) => set.has(code));
  }

  function actionHeld(device: DeviceId, action: InputAction): boolean {
    return has(frames[device].held, bindings[device][action]);
  }

  function directionState(device: DeviceId, direction: Direction): { held: boolean; pressed: boolean } {
    const frame = frames[device];
    let held = actionHeld(device, direction);
    const pressed = has(frame.pressed, bindings[device][direction]);
    if (!isKeyboard(device)) {
      const t = INPUT_CONFIG.menuStickThreshold;
      held ||=
        direction === 'left'
          ? frame.stickX < -t
          : direction === 'right'
            ? frame.stickX > t
            : direction === 'up'
              ? frame.stickY < -t
              : frame.stickY > t;
    }
    return { held, pressed };
  }

  function updateMenu(device: DeviceId, time: number): void {
    const menu = emptyMenu();
    menus[device] = menu;
    for (const direction of DIRECTIONS) {
      const key = `${device}:${direction}`;
      const { held, pressed } = directionState(device, direction);
      if (!held) {
        repeatAt.delete(key);
        continue;
      }
      const due = repeatAt.get(key);
      if (due === undefined || pressed) {
        menu[direction] = true;
        repeatAt.set(key, time + INPUT_CONFIG.repeatDelayMs);
      } else if (time >= due) {
        menu[direction] = true;
        repeatAt.set(key, time + INPUT_CONFIG.repeatIntervalMs);
      }
    }
    const { pressed } = frames[device];
    const map = bindings[device];
    const fixed = INPUT_CONFIG.menu[isKeyboard(device) ? device : 'pad'];
    menu.back = has(pressed, fixed.back) || has(pressed, map.back);
    menu.confirm = has(pressed, fixed.confirm);
    if (isKeyboard(device)) {
      menu.back ||= has(pressed, map.pass);
      menu.confirm ||= has(pressed, map.shoot) || has(pressed, map.turbo);
    }
    menu.start = has(pressed, map.start);
  }

  function getPad(slot: number): PadInput {
    const device = slots[slot];
    if (!device || !connected.has(device)) return { ...NEUTRAL_PAD };
    let mx = (actionHeld(device, 'right') ? 1 : 0) - (actionHeld(device, 'left') ? 1 : 0);
    let my = (actionHeld(device, 'down') ? 1 : 0) - (actionHeld(device, 'up') ? 1 : 0);
    if (mx !== 0 || my !== 0) {
      const length = Math.hypot(mx, my);
      mx /= length;
      my /= length;
    } else if (!isKeyboard(device) && !DIRECTIONS.some((d) => actionHeld(device, d))) {
      [mx, my] = applyDeadzone(frames[device].stickX, frames[device].stickY);
    }
    return {
      mx,
      my,
      turbo: actionHeld(device, 'turbo'),
      shoot: actionHeld(device, 'shoot'),
      pass: actionHeld(device, 'pass'),
    };
  }

  function setBinding(device: DeviceId, action: InputAction, code: string): void {
    const replaced = bindings[device][action];
    // Both keyboard layouts share one physical keyboard, so a key can serve only one of them.
    const peers: readonly DeviceId[] = isKeyboard(device) ? KEYBOARD_IDS : [device];
    let spare = replaced.filter((c) => c !== code);
    for (const peer of peers) {
      for (const other of INPUT_ACTIONS) {
        if (peer === device && other === action) continue;
        const codes = bindings[peer][other];
        if (!codes.includes(code)) continue;
        const rest = codes.filter((c) => c !== code);
        if (rest.length === 0 && spare.length > 0) {
          rest.push(spare[0]);
          spare = spare.slice(1);
        }
        bindings[peer][other] = rest;
      }
    }
    bindings[device][action] = [code];
    saveBindings(storage, bindings);
  }

  return {
    slots,
    poll() {
      const held = new Set<string>();
      const pressed = new Set<string>();
      for (const code of keysDown) if (!swallowed.has(`key:${code}`)) held.add(code);
      for (const code of keysQueued) {
        held.add(code);
        pressed.add(code);
      }
      keysQueued.clear();
      keyboard = { held, pressed };
      for (const id of KEYBOARD_IDS) frames[id] = { ...keyboard, stickX: 0, stickY: 0 };
      sampleGamepads();
      const time = now();
      for (const id of DEVICE_IDS) updateMenu(id, time);
    },
    assign(slot, device) {
      if (slot < 0 || slot >= slots.length) return;
      for (let i = 0; i < slots.length; i++) if (slots[i] === device) slots[i] = null;
      slots[slot] = device;
    },
    unassign(slot) {
      if (slot >= 0 && slot < slots.length) slots[slot] = null;
    },
    autoAssign() {
      if (slots[0] === null && !slots.includes('kb1')) slots[0] = 'kb1';
    },
    connectedDevices: () => DEVICE_IDS.filter((id) => connected.has(id)),
    isConnected: (device) => connected.has(device),
    deviceJustPressedAnything() {
      return DEVICE_IDS.filter((id) => {
        const { pressed } = frames[id];
        if (!isKeyboard(id)) return pressed.size > 0;
        const fixed = INPUT_CONFIG.menu[id];
        return (
          has(pressed, fixed.confirm) ||
          has(pressed, fixed.back) ||
          INPUT_ACTIONS.some((action) => has(pressed, bindings[id][action]))
        );
      });
    },
    getPad,
    menu(slot) {
      const merged = emptyMenu();
      const devices = slot === 'any' ? DEVICE_IDS : slots[slot] ? [slots[slot]!] : [];
      for (const id of devices) {
        for (const key of Object.keys(merged) as (keyof MenuInput)[]) merged[key] ||= menus[id][key];
      }
      return merged;
    },
    getBindings: (device) => cloneBindings(bindings[device]),
    setBinding,
    resetBindings(device) {
      const defaults = defaultBindings(device);
      for (const action of INPUT_ACTIONS) {
        for (const code of defaults[action]) {
          if (!isKeyboard(device)) continue;
          const peer = device === 'kb1' ? 'kb2' : 'kb1';
          for (const other of INPUT_ACTIONS) bindings[peer][other] = bindings[peer][other].filter((c) => c !== code);
        }
      }
      bindings[device] = defaults;
      if (isKeyboard(device)) {
        const peer = device === 'kb1' ? 'kb2' : 'kb1';
        const fallback = defaultBindings(peer);
        const used = new Set(INPUT_ACTIONS.flatMap((a) => [...bindings.kb1[a], ...bindings.kb2[a]]));
        for (const action of INPUT_ACTIONS) {
          if (bindings[peer][action].length === 0) {
            bindings[peer][action] = fallback[action].filter((code) => !used.has(code));
          }
        }
      }
      saveBindings(storage, bindings);
    },
    captureNext(device) {
      finishCapture(null);
      return new Promise((resolve) => {
        capture = { device, resolve };
      });
    },
    cancelCapture: () => finishCapture(null),
    describeBinding(device, action) {
      const code = bindings[device][action][0];
      return code === undefined ? '--' : codeLabel(code);
    },
    dispose() {
      finishCapture(null);
      target?.removeEventListener('keydown', onKeyDown);
      target?.removeEventListener('keyup', onKeyUp);
      target?.removeEventListener('blur', onBlur);
    },
  };
}
