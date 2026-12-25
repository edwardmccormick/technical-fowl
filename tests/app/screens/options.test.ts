import { beforeEach, describe, expect, it } from 'vitest';
import '../../../tools/headless';
import { openOptions } from '../../../src/app/screens';
import { OPTIONS } from '../../../src/app/screens/options';
import { MenuList, wrapText } from '../../../src/app/screens/widgets';
import { measureText } from '../../../src/gfx/font';
import { stubSprites } from '../../gfx/mockState';
import { createFakeApp, type FakeApp } from './fakeApp';

let app: FakeApp;
beforeEach(() => {
  app = createFakeApp(stubSprites());
  app.scenes.reset({ tick() {}, render() {} });
  openOptions(app);
});

const press = (code: string, times: number) => app.keys(...Array<string>(times).fill(code));
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('options', () => {
  it('stores rules and difficulty in the save', () => {
    app.keys('KeyD', 'KeyS', 'KeyD', 'KeyS', 'KeyD', 'KeyS', 'KeyD');
    const { difficulty, rules } = app.save.settings;
    expect(difficulty).toBe('allstar');
    expect(rules).toMatchObject({ periodSeconds: 240, clockRate: 2, shotClockSeconds: OPTIONS.shotClockOff });
    app.keys('KeyD');
    expect(rules.shotClockSeconds).toBe(24);
    expect(app.persists).toBe(5);
  });

  it('applies volumes at once and keeps them in range', () => {
    press('KeyS', 4);
    press('KeyA', 12);
    expect(app.save.settings.audio.master).toBe(0);
    expect(app.volumes.master).toBe(0);
    app.keys('KeyS', 'KeyD');
    expect(app.save.settings.audio.music).toBeCloseTo(0.8);
    expect(app.volumes.music).toBeCloseTo(0.8);
  });

  it('remaps a control and resets it', async () => {
    press('KeyW', 2);
    app.keys('Enter');
    expect(app.topName()).toBe('RemapScene');
    press('KeyS', 4);
    app.keys('Enter', 'KeyZ');
    await settle();
    expect(app.input.describeBinding('kb1', 'turbo')).toBe('Z');
    press('KeyS', 5);
    app.keys('Enter');
    expect(app.input.describeBinding('kb1', 'turbo')).toBe('F');
    app.keys('Escape');
    expect(app.topName()).toBe('OptionsScene');
  });

  it('gives up on a capture that nobody answers', async () => {
    press('KeyW', 2);
    app.keys('Enter', 'Enter');
    app.run(OPTIONS.captureTimeoutTicks + 1);
    await settle();
    expect(app.input.describeBinding('kb1', 'up')).toBe('W');
    app.keys('Escape');
    expect(app.topName()).toBe('OptionsScene');
  });
});

describe('widgets', () => {
  it('skips disabled menu rows', () => {
    const menu = new MenuList([{ id: 'a', label: 'A' }, { id: 'b', label: 'B', disabled: true }, { id: 'c', label: 'C' }]);
    menu.handle({ up: false, down: true, left: false, right: false, confirm: false, back: false, start: false }, app.audio);
    expect(menu.current.id).toBe('c');
  });

  it('wraps text to the width', () => {
    for (const line of wrapText('THE GEESE WILL HEAR ABOUT IT AND THEY WILL NOT BE KIND', 100)) {
      expect(measureText(line)).toBeLessThanOrEqual(100);
    }
  });
});
