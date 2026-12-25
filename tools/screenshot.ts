// Usage: npx tsx tools/screenshot.ts <screen|all> <out.png|outDir> [--stub]
// Drives the real front-end scenes with scripted key presses and saves what they draw.
// --stub draws block athletes in place of the sprites module.
import { createCanvas, savePng } from './headless';
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { PAD, createFakeApp, type FakeApp } from '../tests/app/screens/fakeApp';
import { stubSprites } from '../tests/gfx/mockState';
import { createBots, botInputs } from '../tests/sim/helpers';
import type { MatchRequest } from '../src/app/flow';
import type { SpriteSystem } from '../src/gfx/sprites/api';
import { LEAGUE, bestPair, createProfile, makeTeamSetup } from '../src/meta';
import { DEFAULT_RULES, type ControlSource, type MatchSetup } from '../src/shared/types';
import { createMatch, startNextPeriod, stepMatch, substitute } from '../src/sim';
import type { GameState } from '../src/sim/types';

const root = new URL('../src/', import.meta.url);
if (!existsSync(new URL('app/career/index.ts', root))) {
  console.warn('src/app/career is missing. The tool uses empty career screens.');
  const source = 'export const openCareer = () => {}; export const openBuildABird = () => {};';
  registerHooks({
    resolve: (specifier, context, next) =>
      specifier === '../career'
        ? { url: `data:text/javascript,${encodeURIComponent(source)}`, format: 'module', shortCircuit: true }
        : next(specifier, context),
  });
}

async function loadSprites(): Promise<SpriteSystem> {
  if (process.argv.includes('--stub')) return stubSprites();
  try {
    const sprites = (await import('../src/gfx/sprites/index')).createSpriteSystem();
    sprites.getPortrait({ appearance: { headId: 'goose', skinTone: 0, jerseyNumber: 1 }, uniform: LEAGUE[0].uniform, height: 5, weight: 5, bigHead: false }, 40);
    return sprites;
  } catch (error) {
    console.warn('The sprites module failed to load. The tool uses block athletes.', error);
    return stubSprites();
  }
}

const sprites = await loadSprites();
const { openTitle, openMainMenu, runMatch } = await import('../src/app/screens');
const { HalftimeScene, QuarterReportScene } = await import('../src/app/screens/breaks');
const { FinalScene } = await import('../src/app/screens/final');
const { MatchScene } = await import('../src/app/matchScene');
const { PauseScene, ControlsScene } = await import('../src/app/screens/pause');

const cpu: ControlSource = { kind: 'cpu' };
const human = (pad: number): ControlSource => ({ kind: 'human', pad });

function makeRequest(teamA: number, teamB: number, controls: [ControlSource, ControlSource, ControlSource, ControlSource]): MatchRequest {
  const teams = [LEAGUE[teamA], LEAGUE[teamB]] as const;
  const ids = teams.map((t) => bestPair(t).map((a) => a.id) as [string, string]);
  const setup: MatchSetup = {
    teams: [makeTeamSetup(teams[0], ids[0], [controls[0], controls[1]]), makeTeamSetup(teams[1], ids[1], [controls[2], controls[3]])],
    rules: { ...DEFAULT_RULES, periodSeconds: 120 },
    seed: 11,
    difficulty: 'pro',
    arenaId: 'royal',
    modifiers: {},
  };
  return { setup, mode: 'exhibition', rosters: [teams[0].roster, teams[1].roster], title: 'THE PECKING ORDER - GAME 7' };
}

/** Plays with the scripted bots until the given period ends, or until the final buzzer. */
function playUntil(setup: MatchSetup, period: number): GameState {
  const state = createMatch(setup);
  const bots = createBots(setup.seed);
  for (let i = 0; i < 200000 && state.phase !== 'final'; i++) {
    if (state.phase === 'periodEnd') {
      if (state.period >= period) break;
      startNextPeriod(state);
    }
    stepMatch(state, botInputs(state, bots));
  }
  return state;
}

const nothing = () => {};

function menuAt(app: FakeApp): void {
  openMainMenu(app);
  app.run(60);
}

function joinTwo(app: FakeApp): void {
  app.connectPad(0);
  menuAt(app);
  app.keys('Enter');
  app.pad(0, PAD.a);
  app.run(20);
}

function teamsTwo(app: FakeApp): void {
  joinTwo(app);
  app.keys('Enter');
  app.pad(0, PAD.a);
  app.run(130);
}

function teamsSolo(app: FakeApp): void {
  menuAt(app);
  app.keys('Enter', 'Enter');
  app.run(130);
}

function lineupSolo(app: FakeApp): void {
  teamsSolo(app);
  app.keys('KeyD', 'KeyD', 'Enter', 'KeyS', 'Enter');
  app.run(40);
}

function pauseAt(app: FakeApp): InstanceType<typeof MatchScene> {
  const request = makeRequest(4, 9, [human(0), cpu, cpu, cpu]);
  const match = new MatchScene(app, request.setup, { final: nothing });
  app.scenes.reset(match);
  app.run(400);
  return match;
}

function halftime(app: FakeApp, controls: Parameters<typeof makeRequest>[2]): void {
  const request = makeRequest(4, 9, controls);
  app.scenes.reset(new HalftimeScene(app, playUntil(request.setup, 2), request, nothing));
  app.run(40);
}

function final(app: FakeApp, rewards: string[], allowRematch: boolean): void {
  const request = { ...makeRequest(12, 25, [human(0), cpu, cpu, cpu]), allowRematch };
  const state = playUntil(request.setup, 99);
  const winner = state.score[0] > state.score[1] ? 0 : 1;
  app.scenes.reset(new FinalScene(app, request, { state, quit: false, winner }, rewards, { onRematch: nothing, onContinue: nothing }));
  app.run(60);
}

const SCREENS: Record<string, (app: FakeApp) => void> = {
  title(app) {
    openTitle(app);
    app.run(190);
  },
  attract(app) {
    openTitle(app);
    app.run(1500);
  },
  menu: menuAt,
  join: (app) => {
    joinTwo(app);
    app.pad(0, PAD.a);
  },
  teams(app) {
    teamsTwo(app);
    app.keys('KeyD', 'KeyD', 'KeyD');
    app.pad(0, PAD.down, PAD.a);
  },
  teamsSolo(app) {
    teamsSolo(app);
    app.keys('KeyS', 'Enter', 'KeyS');
  },
  lineup(app) {
    lineupSolo(app);
    app.keys('Enter');
  },
  lineupCoop(app) {
    app.connectPad(0);
    menuAt(app);
    app.keys('Enter');
    app.pad(0, PAD.a, PAD.left, PAD.a);
    app.keys('Enter');
    app.run(130);
    app.keys('Enter', 'KeyD', 'Enter');
    app.run(40);
    app.keys('KeyD');
  },
  matchOptions(app) {
    lineupSolo(app);
    app.keys('Enter', 'Enter');
    app.run(50);
  },
  matchOptionsUnlocked(app) {
    const profile = createProfile('DUCKY', '2026-01-01T00:00:00.000Z');
    profile.unlocks = ['arena:volcano', 'modifier:bigHeads', 'modifier:moonGravity'];
    app.save.profiles = [profile];
    lineupSolo(app);
    app.keys('Enter', 'Enter');
    app.run(50);
    app.keys('KeyS', 'KeyD', 'KeyS', 'KeyS', 'KeyS', 'KeyD');
  },
  versus(app) {
    runMatch(app, makeRequest(4, 9, [human(0), cpu, human(1), cpu]), { onDone: nothing });
    app.run(70);
  },
  pause(app) {
    const { state } = pauseAt(app);
    app.scenes.push(new PauseScene(app, state, 0, 'exhibition', nothing));
    app.run(4);
  },
  quit(app) {
    const { state } = pauseAt(app);
    app.scenes.push(new PauseScene(app, state, 0, 'exhibition', nothing));
    app.keys('KeyW', 'Enter');
  },
  pauseCareer(app) {
    const { state } = pauseAt(app);
    app.scenes.push(new PauseScene(app, state, 0, 'career', nothing));
  },
  quitCareer(app) {
    SCREENS.pauseCareer(app);
    app.keys('KeyW', 'Enter');
  },
  shotClockOff(app) {
    const request = makeRequest(4, 9, [human(0), cpu, cpu, cpu]);
    request.setup.rules.shotClockSeconds = 999;
    app.scenes.reset(new MatchScene(app, request.setup, { final: nothing }));
    app.run(300);
  },
  pauseControls(app) {
    pauseAt(app);
    app.scenes.push(new ControlsScene(app, 0));
  },
  quarter(app) {
    const { setup } = makeRequest(4, 9, [human(0), cpu, cpu, cpu]);
    pauseAt(app);
    app.scenes.push(new QuarterReportScene(app, playUntil(setup, 1), nothing));
    app.run(4);
  },
  halftime(app) {
    halftime(app, [human(0), cpu, cpu, cpu]);
    app.keys('KeyW', 'Enter', 'KeyD');
  },
  halftimeTwo(app) {
    app.connectPad(0);
    app.input.assign(1, 'gp0');
    halftime(app, [human(0), cpu, human(1), cpu]);
    app.pad(0, PAD.up);
  },
  final: (app) => final(app, [], true),
  finalRewards: (app) => final(app, ['+2 ATTRIBUTE POINTS', 'UNLOCKED: TURKEY - STUFFING PEOPLE', 'DEFEATED THE HOT WINGS. 29 TEAMS TO GO.'], false),
  finalLong(app) {
    const request = makeRequest(12, 25, [human(0), cpu, cpu, cpu]);
    const state = playUntil(request.setup, 2);
    const starters = state.players.map((p) => p.slot.athlete.id);
    for (const slot of [0, 1] as const) {
      for (const team of [0, 1] as const) {
        const floor = [...starters, ...state.players.map((p) => p.slot.athlete.id)];
        const athlete = request.rosters[team].find((a) => !floor.includes(a.id))!;
        substitute(state, team, slot, { athlete, control: cpu, perks: [] });
      }
    }
    state.periodScores = [[21, 18, 25, 19, 10, 8, 12, 14], [19, 20, 22, 22, 10, 8, 12, 11]];
    state.score = [127, 124];
    state.period = 8;
    const rewards = Array.from({ length: 6 }, (_, i) => `REWARD LINE ${i + 1} THAT GOES ON FOR ABOUT THIS LONG`);
    app.scenes.reset(new FinalScene(app, request, { state, quit: false, winner: 0 }, rewards, { onRematch: nothing, onContinue: nothing }));
    app.run(60);
  },
  options(app) {
    menuAt(app);
    app.keys('KeyW', 'Enter', 'KeyS', 'KeyS', 'KeyS', 'KeyS', 'KeyS', 'KeyA');
  },
  remap(app) {
    app.connectPad(0);
    menuAt(app);
    app.keys('KeyW', 'Enter', 'KeyW', 'KeyW', 'Enter', 'KeyS', 'KeyS', 'KeyS', 'KeyS');
  },
  capture(app) {
    SCREENS.remap(app);
    app.keys('Enter');
    app.run(30);
  },
};

function shoot(name: string, path: string): void {
  const app = createFakeApp(sprites);
  SCREENS[name](app);
  const { canvas, ctx } = createCanvas(480, 270);
  app.scenes.render(ctx, 1);
  savePng(canvas, path, 3);
  console.log(`${name}: ${app.topName()} -> ${path}`);
}

const [name = 'all', out = '.'] = process.argv.slice(2);
if (name === 'all') for (const screen of Object.keys(SCREENS)) shoot(screen, `${out}/${screen}.png`);
else if (SCREENS[name]) shoot(name, out);
else {
  console.error(`Unknown screen "${name}". Use one of: ${Object.keys(SCREENS).join(', ')}, all.`);
  process.exit(1);
}
