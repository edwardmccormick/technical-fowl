import type { App } from '../../../src/app/context';
import { SceneStack } from '../../../src/app/scene';
import type { AudioEngine } from '../../../src/audio';
import type { SpriteSystem } from '../../../src/gfx/sprites/api';
import { createInput } from '../../../src/input';
import { createSaveFile } from '../../../src/meta';

/** Gamepad button indexes in the standard layout. */
export const PAD = { a: 0, b: 1, x: 2, start: 9, up: 12, down: 13, left: 14, right: 15 };

export interface FakeApp extends App {
  played: string[];
  volumes: Record<string, number>;
  persists: number;
  /** Runs fixed ticks the way main.ts does. */
  run(ticks?: number): void;
  /** Taps keyboard keys one after the other. */
  keys(...codes: string[]): void;
  connectPad(index: number): void;
  /** Taps gamepad buttons one after the other. */
  pad(index: number, ...buttons: number[]): void;
  topName(): string;
}

export function createFakeApp(sprites: SpriteSystem): FakeApp {
  const listeners = new Map<string, ((event: unknown) => void)[]>();
  const pads: (Gamepad | null)[] = [null, null, null, null];
  const played: string[] = [];
  const volumes: Record<string, number> = {};
  let ms = 0;

  const input = createInput({
    target: {
      addEventListener: (type, listener) => void listeners.set(type, [...(listeners.get(type) ?? []), listener]),
      removeEventListener: () => {},
    },
    getGamepads: () => pads,
    now: () => ms,
  });
  input.autoAssign();
  const send = (type: string, code: string) => listeners.get(type)?.forEach((listener) => listener({ code }));

  const audio: AudioEngine = {
    unlock() {},
    play: (name) => void played.push(name),
    handleEvents() {},
    setCrowdExcitement() {},
    stopCrowd() {},
    setFireLoop() {},
    playMusic: (id) => void played.push(`music:${id}`),
    stopMusic() {},
    setVolume: (next) => void Object.assign(volumes, next),
    mute() {},
    activeVoices: () => 0,
    dispose() {},
  };

  const app: FakeApp = {
    input,
    audio,
    sprites,
    scenes: new SceneStack(),
    save: createSaveFile(),
    persists: 0,
    persist() {
      app.persists++;
      return true;
    },
    ticks: 0,
    played,
    volumes,
    run(ticks = 1) {
      for (let i = 0; i < ticks; i++) {
        ms += 1000 / 60;
        input.poll();
        app.ticks++;
        app.scenes.tick();
      }
    },
    keys(...codes) {
      for (const code of codes) {
        send('keydown', code);
        app.run();
        send('keyup', code);
        app.run();
      }
    },
    connectPad(index) {
      const buttons = Array.from({ length: 16 }, () => ({ pressed: false, touched: false, value: 0 }));
      pads[index] = { connected: true, buttons, axes: [0, 0] } as unknown as Gamepad;
      app.run();
    },
    pad(index, ...buttons) {
      const state = pads[index]!.buttons as unknown as { pressed: boolean }[];
      for (const button of buttons) {
        state[button].pressed = true;
        app.run();
        state[button].pressed = false;
        app.run();
      }
    },
    topName: () => app.scenes.top?.constructor.name ?? 'none',
  };
  return app;
}
