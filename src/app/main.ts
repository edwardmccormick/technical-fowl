import { createAudio } from '../audio';
import { createSpriteSystem } from '../gfx/sprites';
import { createInput } from '../input';
import { BOSS_TEAM, LEAGUE, bestPair, createSaveStorage, defaultStore, makeTeamSetup } from '../meta';
import { DEFAULT_RULES, type MatchSetup } from '../shared/types';
import type { App } from './context';
import { startLoop } from './loop';
import { MatchScene } from './matchScene';
import { SceneStack } from './scene';
import { fitCanvas } from './screen';
import { openTitle } from './screens';

const canvas = document.getElementById('screen') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
ctx.imageSmoothingEnabled = false;
fitCanvas(canvas);

const storage = createSaveStorage(defaultStore());
const loaded = storage.load();

const app: App = {
  input: createInput(),
  audio: createAudio(),
  sprites: createSpriteSystem(),
  scenes: new SceneStack(),
  save: loaded.save,
  persist: () => storage.save(app.save).ok,
  ticks: 0,
};

app.audio.setVolume(app.save.settings.audio);
app.input.autoAssign();

const unlock = () => app.audio.unlock();
window.addEventListener('keydown', unlock);
window.addEventListener('pointerdown', unlock);
window.addEventListener('gamepadconnected', unlock);

function quickMatch(watch: boolean): void {
  const home = LEAGUE[0];
  const away = watch ? LEAGUE[1] : BOSS_TEAM;
  const pick = (t: typeof home) => bestPair(t).map((a) => a.id) as [string, string];
  const setup: MatchSetup = {
    teams: [
      makeTeamSetup(home, pick(home), [watch ? { kind: 'cpu' } : { kind: 'human', pad: 0 }, { kind: 'cpu' }]),
      makeTeamSetup(away, pick(away), [{ kind: 'cpu' }, { kind: 'cpu' }]),
    ],
    rules: DEFAULT_RULES,
    seed: (Date.now() & 0x7fffffff) >>> 0,
    difficulty: 'pro',
    arenaId: home.arenaId,
    modifiers: {},
  };
  app.scenes.reset(new MatchScene(app, setup, { final: () => quickMatch(watch) }));
}

// ?quick starts a match at once (P1 + CPU against the boss); ?watch runs CPU against CPU.
const params = new URLSearchParams(location.search);
if (params.has('watch')) quickMatch(true);
else if (params.has('quick')) quickMatch(false);
else openTitle(app);

startLoop({
  frame: () => {},
  tick: () => {
    // Polling per tick keeps press edges exact: a frame with two ticks must not see one press twice,
    // and a frame with no tick must not lose one.
    app.input.poll();
    app.ticks++;
    app.scenes.tick();
  },
  render: (alpha) => app.scenes.render(ctx, alpha),
});

canvas.focus();
