export type DeviceId = 'kb1' | 'kb2' | 'gp0' | 'gp1' | 'gp2' | 'gp3';
export const KEYBOARD_IDS = ['kb1', 'kb2'] as const;
export const GAMEPAD_IDS = ['gp0', 'gp1', 'gp2', 'gp3'] as const;
export const DEVICE_IDS: readonly DeviceId[] = [...KEYBOARD_IDS, ...GAMEPAD_IDS];

export const INPUT_ACTIONS = ['up', 'down', 'left', 'right', 'turbo', 'shoot', 'pass', 'start', 'back'] as const;
export type InputAction = (typeof INPUT_ACTIONS)[number];

/** Keyboard codes are KeyboardEvent.code values. Gamepad codes are "b<button index>". */
export type Bindings = Record<InputAction, string[]>;

const KB1: Bindings = {
  up: ['KeyW'],
  down: ['KeyS'],
  left: ['KeyA'],
  right: ['KeyD'],
  turbo: ['KeyF'],
  shoot: ['KeyG'],
  pass: ['KeyH'],
  start: ['Enter'],
  back: ['Escape'],
};

const KB2: Bindings = {
  up: ['ArrowUp'],
  down: ['ArrowDown'],
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  turbo: ['KeyJ'],
  shoot: ['KeyK'],
  pass: ['KeyL'],
  start: ['ShiftRight', 'NumpadEnter'],
  back: ['Backspace'],
};

// The first code of each action is the one that on-screen hints show.
const PAD: Bindings = {
  up: ['b12'],
  down: ['b13'],
  left: ['b14'],
  right: ['b15'],
  turbo: ['b7', 'b5', 'b0'],
  shoot: ['b2', 'b3'],
  pass: ['b1'],
  start: ['b9'],
  back: ['b8'],
};

export const INPUT_CONFIG = {
  storageKey: 'dunkings.input',
  version: 1,
  deadzone: 0.25,
  triggerThreshold: 0.3,
  menuStickThreshold: 0.5,
  repeatDelayMs: 350,
  repeatIntervalMs: 110,
  /** Fixed menu keys and buttons. A bad remap cannot lock the player out of the menus. */
  menu: {
    kb1: { confirm: ['Enter', 'Space'], back: ['Escape'] },
    kb2: { confirm: ['NumpadEnter'], back: ['Backspace'] },
    pad: { confirm: ['b0', 'b2'], back: ['b1', 'b8'] },
  },
  defaults: { kb1: KB1, kb2: KB2, pad: PAD },
};

export function isKeyboard(device: DeviceId): device is 'kb1' | 'kb2' {
  return device === 'kb1' || device === 'kb2';
}

export function defaultBindings(device: DeviceId): Bindings {
  return cloneBindings(INPUT_CONFIG.defaults[isKeyboard(device) ? device : 'pad']);
}

export function cloneBindings(source: Bindings): Bindings {
  const out = {} as Bindings;
  for (const action of INPUT_ACTIONS) out[action] = [...source[action]];
  return out;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function validCodes(device: DeviceId, value: unknown): value is string[] {
  if (!Array.isArray(value)) return false;
  return value.every((code) => typeof code === 'string' && (isKeyboard(device) ? code.length > 0 : /^b\d+$/.test(code)));
}

export function loadBindings(storage: StorageLike | undefined): Record<DeviceId, Bindings> {
  const all = {} as Record<DeviceId, Bindings>;
  for (const device of DEVICE_IDS) all[device] = defaultBindings(device);
  try {
    const raw = storage?.getItem(INPUT_CONFIG.storageKey);
    if (!raw) return all;
    const data = JSON.parse(raw);
    if (data?.version !== INPUT_CONFIG.version) return all;
    for (const device of DEVICE_IDS) {
      for (const action of INPUT_ACTIONS) {
        const codes = data.devices?.[device]?.[action];
        if (validCodes(device, codes)) all[device][action] = [...codes];
      }
    }
  } catch {
    // Corrupt or unavailable storage must not stop the game.
  }
  return all;
}

export function saveBindings(storage: StorageLike | undefined, devices: Record<DeviceId, Bindings>): void {
  try {
    storage?.setItem(INPUT_CONFIG.storageKey, JSON.stringify({ version: INPUT_CONFIG.version, devices }));
  } catch {
    // A full or blocked storage keeps the bindings for this session only.
  }
}

const PAD_LABELS = [
  'A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'BACK', 'START', 'LS', 'RS', 'D-UP', 'D-DOWN', 'D-LEFT', 'D-RIGHT',
];

const KEY_LABELS: Record<string, string> = {
  ArrowUp: 'UP',
  ArrowDown: 'DOWN',
  ArrowLeft: 'LEFT',
  ArrowRight: 'RIGHT',
  Escape: 'ESC',
  Backspace: 'BKSP',
  ShiftLeft: 'L SHIFT',
  ShiftRight: 'R SHIFT',
  ControlLeft: 'L CTRL',
  ControlRight: 'R CTRL',
  AltLeft: 'L ALT',
  AltRight: 'R ALT',
  NumpadEnter: 'NUM ENT',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Semicolon: ';',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Minus: '-',
  Equal: '=',
};

export function codeLabel(code: string): string {
  const button = /^b(\d+)$/.exec(code);
  if (button) return PAD_LABELS[Number(button[1])] ?? `B${button[1]}`;
  return KEY_LABELS[code] ?? code.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'NUM ').toUpperCase();
}
