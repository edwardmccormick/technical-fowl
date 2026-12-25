import type { App } from '../../../src/app/context';
import type { MatchRequest, MatchResult, RunMatch } from '../../../src/app/flow';
import { SceneStack } from '../../../src/app/scene';
import type { AudioEngine } from '../../../src/audio';
import { createCanvas } from '../../../src/gfx/canvas';
import type { SpriteSystem } from '../../../src/gfx/sprites/api';
import type { DeviceId, InputManager, MenuInput } from '../../../src/input';
import { MemoryStore, createSaveStorage, type KeyValueStore } from '../../../src/meta';
import { createMatch } from '../../../src/sim';

export type Press = keyof MenuInput;

const idle = (): MenuInput => ({ up: false, down: false, left: false, right: false, confirm: false, back: false, start: false });

export interface FakeApp extends App {
  store: KeyValueStore;
  sounds: string[];
  /** Devices that report a button press during the next ticks. */
  pressing: DeviceId[];
  /** Runs one tick per press. "enter" sets confirm and start together, as the keyboard does. */
  press(...keys: (Press | 'enter')[]): void;
  idle(ticks: number): void;
}

/** Flat boxes in place of birds, for logic tests and for a sprite module that does not load. */
export function stubSprites(): SpriteSystem {
  const box = (w: number, h: number, color: string) => {
    const { canvas, ctx } = createCanvas(w, h);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    return canvas;
  };
  return {
    getFrame: (look) => ({ canvas: box(30, 62, look.uniform.primary), ax: 15, ay: 61, ball: null, headTopDy: -62 }),
    getPortrait: (look, size) => box(size, size, look.uniform.primary),
    listHeads: () => [],
  };
}

export function createFakeApp(opts: { store?: KeyValueStore; sprites?: SpriteSystem; slots?: InputManager['slots'] } = {}): FakeApp {
  const store = opts.store ?? new MemoryStore();
  const storage = createSaveStorage(store);
  const sounds: string[] = [];
  let menu = idle();
  const audio = new Proxy({} as AudioEngine, {
    get: (_, name) => (name === 'play' ? (sound: string) => sounds.push(sound) : () => 0),
  });
  const pressing: DeviceId[] = [];
  const slots: (DeviceId | null)[] = [...(opts.slots ?? ['kb1' as const, null, null, null])];
  const input = {
    slots,
    menu: () => menu,
    assign: (slot: number, device: DeviceId) => (slots[slot] = device),
    deviceJustPressedAnything: () => [...pressing],
  } as unknown as InputManager;
  const app: FakeApp = {
    input,
    audio,
    sprites: opts.sprites ?? stubSprites(),
    scenes: new SceneStack(),
    save: storage.load().save,
    persist: () => storage.save(app.save).ok,
    ticks: 0,
    store,
    sounds,
    pressing,
    press(...keys) {
      for (const key of keys) {
        menu = idle();
        if (key === 'enter') menu.confirm = menu.start = true;
        else menu[key] = true;
        app.ticks++;
        app.scenes.tick();
        menu = idle();
      }
    },
    idle(ticks) {
      for (let i = 0; i < ticks; i++) {
        app.ticks++;
        app.scenes.tick();
      }
    },
  };
  return app;
}

export interface FakeOutcome {
  score: [number, number];
  quit?: boolean;
  stats?: Partial<MatchResult['state']['players'][number]['stats']>;
}

/** Finishes each match at once with the next scripted outcome. */
export function fakeRunner(outcomes: FakeOutcome[]): { run: RunMatch; requests: MatchRequest[]; lines: string[][] } {
  const requests: MatchRequest[] = [];
  const lines: string[][] = [];
  const run: RunMatch = (_app, request, handlers) => {
    requests.push(request);
    const outcome = outcomes.shift();
    if (!outcome) throw new Error('The test scripted no outcome for this match');
    const state = createMatch(request.setup);
    state.score = [...outcome.score];
    Object.assign(state.players[0].stats, outcome.stats);
    const quit = outcome.quit ?? false;
    const winner = quit ? -1 : outcome.score[0] > outcome.score[1] ? 0 : 1;
    const result: MatchResult = { state, quit, winner };
    if (!quit) lines.push(handlers.onGame?.(result) ?? []);
    handlers.onDone(result);
  };
  return { run, requests, lines };
}
