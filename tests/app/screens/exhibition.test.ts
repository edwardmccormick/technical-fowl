import { beforeEach, describe, expect, it } from 'vitest';
import { createCanvas } from '../../../tools/headless';
import { MatchScene } from '../../../src/app/matchScene';
import { openMainMenu, openTitle } from '../../../src/app/screens';
import { demoSetup } from '../../../src/app/screens/attract';
import { exhibitionArenas, exhibitionTeams } from '../../../src/app/screens/exhibition';
import { createProfile } from '../../../src/meta';
import type { MatchSetup } from '../../../src/shared/types';
import { stubSprites } from '../../gfx/mockState';
import { PAD, createFakeApp, type FakeApp } from './fakeApp';

const COUNTDOWN = 130;
const LOCK = 45;

let app: FakeApp;
beforeEach(() => {
  app = createFakeApp(stubSprites());
});

/** Leaves the versus screen and returns the setup that the match runs with. */
function tipOff(): MatchSetup {
  expect(app.topName()).toBe('VersusScene');
  app.run(30);
  app.keys('Enter');
  const { top } = app.scenes;
  expect(top).toBeInstanceOf(MatchScene);
  return (top as MatchScene).state.setup;
}

const controls = (setup: MatchSetup) => setup.teams.map((t) => t.players.map((p) => (p.control.kind === 'human' ? p.control.pad : 'cpu')));

function expectDistinctBirds(setup: MatchSetup): void {
  for (const team of setup.teams) expect(team.players[0].athlete.id).not.toBe(team.players[1].athlete.id);
}

describe('title and main menu', () => {
  it('goes from the title to the menu and back', () => {
    openTitle(app);
    app.keys('Enter');
    expect(app.topName()).toBe('MainMenuScene');
    app.keys('Escape');
    expect(app.topName()).toBe('TitleScene');
    expect(app.played).toContain('music:title');
  });
});

describe('attract mode', () => {
  const IDLE = 12 * 60 + 5;

  it('starts a CPU-only demo without music after the title is idle', () => {
    openTitle(app);
    app.run(IDLE - 100);
    app.keys('ArrowUp');
    app.run(IDLE - 100);
    expect(app.topName()).toBe('TitleScene');
    app.run(100);
    expect(app.topName()).toBe('AttractScene');
    app.scenes.render(createCanvas(480, 270).ctx, 1);
  });

  it('returns to the title on any key and to the menu on START', () => {
    openTitle(app);
    app.run(IDLE);
    app.keys('KeyA');
    expect(app.topName()).toBe('TitleScene');
    app.run(IDLE);
    app.keys('Enter');
    expect(app.topName()).toBe('MainMenuScene');
    app.keys('Escape');
    expect(app.topName()).toBe('TitleScene');
  });

  it('loops back to the title by itself', () => {
    openTitle(app);
    app.run(IDLE);
    app.run(45 * 60);
    expect(app.topName()).toBe('TitleScene');
  });

  it('always picks two different teams and four CPU birds', () => {
    for (let seed = 0; seed < 900; seed += 7) {
      const setup = demoSetup(seed);
      expect(setup.teams[0].teamId).not.toBe(setup.teams[1].teamId);
      expect(controls(setup)).toEqual([['cpu', 'cpu'], ['cpu', 'cpu']]);
    }
  });
});

describe('exhibition flow', () => {
  it('adds a second player only on SHOOT or confirm', () => {
    app.connectPad(0);
    openMainMenu(app);
    app.keys('Enter', 'ArrowRight', 'ArrowUp', 'KeyL', 'Backspace');
    app.pad(0, PAD.up, PAD.b);
    expect(app.input.slots).toEqual(['kb1', null, null, null]);
    app.keys('KeyK');
    app.pad(0, PAD.x);
    expect(app.input.slots).toEqual(['kb1', 'kb2', 'gp0', null]);
  });

  it('sets up one human against the CPU', () => {
    openMainMenu(app);
    app.keys('Enter');
    expect(app.topName()).toBe('JoinScene');
    app.keys('Enter');
    app.run(COUNTDOWN);
    expect(app.topName()).toBe('TeamSelectScene');
    app.keys('KeyD', 'KeyD', 'Enter', 'KeyD', 'Enter');
    app.run(LOCK);
    expect(app.topName()).toBe('LineupScene');
    app.keys('KeyD', 'Enter', 'Enter');
    app.run(LOCK);
    expect(app.topName()).toBe('MatchOptionsScene');
    app.keys('Enter');
    const setup = tipOff();
    expect(controls(setup)).toEqual([[0, 'cpu'], ['cpu', 'cpu']]);
    expectDistinctBirds(setup);
    expect(setup.arenaId).toBe('royal');
    expect(setup.rules).toEqual(app.save.settings.rules);
    expect(setup.modifiers).toEqual({});
  });

  it('puts two devices on opposite sides', () => {
    app.connectPad(0);
    openMainMenu(app);
    app.keys('Enter');
    app.pad(0, PAD.a);
    expect(app.input.slots.slice(0, 2)).toEqual(['kb1', 'gp0']);
    app.keys('Enter');
    app.pad(0, PAD.a);
    app.run(COUNTDOWN);
    app.keys('Enter');
    app.pad(0, PAD.a);
    app.run(LOCK);
    app.keys('Enter', 'Enter');
    app.pad(0, PAD.a, PAD.a);
    app.run(LOCK);
    app.pad(0, PAD.a);
    const setup = tipOff();
    expect(controls(setup)).toEqual([[0, 'cpu'], [1, 'cpu']]);
    expectDistinctBirds(setup);
    expect(setup.teams[0].uniform.primary).not.toBe(setup.teams[1].uniform.primary);
  });

  it('lets two humans share the right team, each with their own bird', () => {
    app.connectPad(0);
    openMainMenu(app);
    app.keys('Enter', 'KeyD');
    app.pad(0, PAD.a, PAD.right, PAD.a);
    app.keys('Enter');
    app.run(COUNTDOWN);
    expect(app.topName()).toBe('TeamSelectScene');
    app.keys('Enter', 'Enter');
    app.run(LOCK);
    app.keys('Enter');
    app.pad(0, PAD.a);
    app.run(LOCK);
    expect(app.topName()).toBe('MatchOptionsScene');
    app.keys('Enter');
    const setup = tipOff();
    expect(controls(setup)).toEqual([['cpu', 'cpu'], [0, 1]]);
    expectDistinctBirds(setup);
  });

  it('never puts three humans on one side', () => {
    app.connectPad(0);
    app.connectPad(1);
    openMainMenu(app);
    app.keys('Enter');
    app.pad(0, PAD.a, PAD.left);
    app.pad(1, PAD.a, PAD.right, PAD.left, PAD.a);
    app.pad(0, PAD.a);
    app.keys('Enter');
    app.run(COUNTDOWN);
    app.keys('Enter');
    app.pad(1, PAD.a);
    app.run(LOCK);
    app.keys('Enter');
    app.pad(0, PAD.a);
    app.pad(1, PAD.a, PAD.a);
    app.run(LOCK);
    app.keys('Enter');
    expect(controls(tipOff())).toEqual([[0, 1], [2, 'cpu']]);
  });

  it('backs out screen by screen and keeps a player 1 device', () => {
    openMainMenu(app);
    app.keys('Enter', 'Enter');
    app.run(COUNTDOWN);
    app.keys('Enter', 'Enter');
    app.run(LOCK);
    app.keys('Escape');
    expect(app.topName()).toBe('TeamSelectScene');
    app.keys('Escape');
    expect(app.topName()).toBe('JoinScene');
    app.keys('Escape');
    expect(app.topName()).toBe('MainMenuScene');
    expect(app.input.slots[0]).toBe('kb1');
  });

  it('opens only the arenas and teams that a profile unlocked', () => {
    expect(exhibitionArenas(app.save)).toEqual(['royal']);
    expect(exhibitionTeams(app.save)).toHaveLength(30);
    const profile = createProfile('DUCKY', '2026-01-01T00:00:00.000Z');
    profile.unlocks = ['arena:lunar', 'team:thegeese'];
    app.save.profiles = [profile];
    expect(exhibitionArenas(app.save)).toEqual(['royal', 'lunar']);
    expect(exhibitionTeams(app.save).map((t) => t.id)).toContain('thegeese');
  });

  it('renders every screen on the way', () => {
    const { ctx } = createCanvas(480, 270);
    const look = () => app.scenes.render(ctx, 1);
    openMainMenu(app);
    look();
    app.keys('Enter');
    look();
    app.keys('Enter');
    app.run(COUNTDOWN);
    look();
    app.keys('Enter', 'Enter');
    app.run(LOCK);
    look();
    app.keys('Enter', 'Enter');
    app.run(LOCK);
    look();
    app.keys('Enter');
    look();
    expect(app.topName()).toBe('VersusScene');
  });
});
