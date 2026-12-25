import '../../../tools/headless';
import { describe, expect, it } from 'vitest';
import { EditorScene } from '../../../src/app/career/editor';
import { LadderScene } from '../../../src/app/career/ladder';
import { MAX_HINT_LINES, unlockHintLines } from '../../../src/app/career/pages';
import { CAREER_CONFIG, Draft, SWATCHES, archetypeLabel, evenBuild, lastWingman, resolveClash, unlockProgress } from '../../../src/app/career/model';
import { openBuildABirdWith, openCareerWith } from '../../../src/app/career/open';
import { RewardsScene } from '../../../src/app/career/rewards';
import { colorDistance } from '../../../src/gfx/pixels';
import { createCanvas } from '../../../src/gfx/canvas';
import {
  LEAGUE,
  MemoryStore,
  UNLOCKS,
  budgetFor,
  createProfile,
  ladderOrder,
  nextOpponent,
  toAthleteDef,
  upsertProfile,
  validateBuild,
  validatePerks,
  type Profile,
} from '../../../src/meta';
import { ATTR_KEYS, type Uniform } from '../../../src/shared/types';
import { createFakeApp, fakeRunner, type FakeApp, type FakeOutcome, type Press } from './fakeApp';

const NOW = '2026-01-02T03:04:05.000Z';
const WIN: FakeOutcome = { score: [50, 40], stats: { points: 21, rebounds: 4, fgm: 9, fga: 15 } };
const LOSS: FakeOutcome = { score: [40, 50], stats: { points: 9 } };
const { run: noMatch } = fakeRunner([]);

const times = (count: number, key: Press): Press[] => Array<Press>(count).fill(key);

function seeded(edit: (profile: Profile) => void = () => {}): FakeApp {
  const app = createFakeApp();
  const profile = createProfile('TESTER', NOW);
  edit(profile);
  app.save = upsertProfile(app.save, profile);
  app.persist();
  return app;
}

const bird = (app: FakeApp) => app.save.profiles[0];

function openEditor(app: FakeApp, tab: 'SKILLS' | 'PERKS'): EditorScene {
  const scene = new EditorScene(app, bird(app), { tab, inside: true });
  app.scenes.push(scene);
  return scene;
}

/** Plays from the ladder menu with the default wingman. */
function playNext(app: FakeApp): void {
  app.press('enter', 'enter', 'enter');
  app.idle(1);
}

function leaveRewards(app: FakeApp): void {
  app.idle(200);
  while (app.scenes.top instanceof RewardsScene) {
    app.press('back');
    app.idle(1);
  }
}

describe('Build-A-Bird', () => {
  it('creates a valid saved bird from scripted inputs and returns to the caller', () => {
    const app = createFakeApp();
    let resumed = 0;
    const caller = { tick() {}, render() {}, resume: () => void resumed++ };
    app.scenes.push(caller);
    openBuildABirdWith(app, noMatch);
    app.press('enter');
    expect(app.scenes.top).toBeInstanceOf(EditorScene);

    // Clear DUCKY, type "BA", and use the END key.
    app.press('enter', ...times(5, 'back'), 'right', 'enter', 'left', 'enter');
    app.press('up', ...times(8, 'right'), 'enter');
    // Number 0 to 1.
    app.press('down', 'down', 'right');
    // Species tab: pick the goose.
    app.press('back', 'right', 'confirm', 'right', 'confirm');
    // Save tab.
    app.press('back', ...times(5, 'right'), 'confirm', 'confirm');

    expect(app.save.profiles).toHaveLength(1);
    const reloaded = createFakeApp({ store: app.store });
    expect(bird(reloaded)).toMatchObject({ name: 'BA', appearance: { headId: 'goose', jerseyNumber: 1 } });
    expect(validateBuild(bird(reloaded).attrs, budgetFor(bird(reloaded))).ok).toBe(true);
    app.press('back');
    expect(app.scenes.top).toBe(caller);
    expect(resumed).toBe(1);
  });

  it('refuses an empty name', () => {
    const app = createFakeApp();
    openBuildABirdWith(app, noMatch);
    app.press('enter', 'enter', ...times(5, 'back'), 'start');
    app.press('back');
    expect((app.scenes.top as EditorScene).draft.profile.name).toBe('DUCKY');
  });

  it('saves nothing if the player discards a new bird', () => {
    const app = createFakeApp();
    openBuildABirdWith(app, noMatch);
    app.press('enter', 'back', 'back', 'up', 'enter');
    expect(app.save.profiles).toHaveLength(0);
    expect(app.scenes.top).not.toBeInstanceOf(EditorScene);
  });

  it('deletes a bird only after the confirmation', () => {
    const app = seeded();
    openBuildABirdWith(app, noMatch);
    app.press('enter', 'up', 'enter', 'enter');
    expect(app.save.profiles).toHaveLength(1);
    app.press('enter', 'down', 'enter');
    expect(app.save.profiles).toHaveLength(0);
    expect(createFakeApp({ store: app.store }).save.profiles).toHaveLength(0);
  });

  it('keeps the bird and shows a dialog if the save fails', () => {
    const app = seeded();
    const scene = new EditorScene(app, bird(app), { tab: 'SAVE', inside: true });
    app.scenes.push(scene);
    app.persist = () => false;
    app.press('enter');
    expect(app.scenes.top).not.toBe(scene);
    const { ctx } = createCanvas(480, 270);
    expect(() => app.scenes.render(ctx, 1)).not.toThrow();
  });
});

describe('attribute editor', () => {
  it('never leaves the budget or the caps under random input', () => {
    const app = seeded((profile) => {
      profile.earnedPoints = 6;
      profile.record.wins = 9;
    });
    const scene = openEditor(app, 'SKILLS');
    let seed = 7;
    for (let i = 0; i < 3000; i++) {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      const roll = (seed >> 8) % 10;
      app.press(roll < 5 ? 'right' : roll < 7 ? 'left' : roll < 9 ? 'down' : 'up');
      if (app.scenes.top !== scene) throw new Error('The editor closed');
      const check = validateBuild(scene.draft.profile.attrs, budgetFor(scene.draft.profile));
      expect(check.errors).toEqual([]);
      expect(check.total + scene.draft.remaining).toBe(46);
    }
    expect(scene.draft.profile.earnedPoints).toBe(6);
  });

  it('merges edits onto the newest career data', () => {
    const profile = createProfile('TESTER', NOW);
    const draft = new Draft(profile, false);
    draft.adjust('speed', -2);
    draft.adjust('dunking', 2);
    const merged = draft.mergeInto({ ...profile, earnedPoints: 4, record: { wins: 6, losses: 1 } });
    expect(merged).toMatchObject({ earnedPoints: 4, record: { wins: 6, losses: 1 } });
    expect(merged.attrs).toMatchObject({ speed: 3, dunking: 7 });
  });

  it('resets every budget to a legal build that spends all points', () => {
    for (let budget = 40; budget <= 80; budget++) {
      expect(validateBuild(evenBuild(budget), budget)).toMatchObject({ ok: true, remaining: 0 });
    }
  });

  it('names every build', () => {
    for (const a of ATTR_KEYS) {
      for (const b of ATTR_KEYS) {
        const attrs = Object.fromEntries(ATTR_KEYS.map((key) => [key, key === a || key === b ? 9 : 3])) as Profile['attrs'];
        expect(archetypeLabel(attrs)).toMatch(/^[A-Z -]{4,15}$/);
      }
    }
    expect(archetypeLabel(evenBuild(40))).toBe('ALL-AROUND BIRD');
  });
});

describe('perks', () => {
  it('stops at two perks and refuses locked ones', () => {
    const app = seeded((profile) => {
      profile.record.wins = 3;
    });
    const scene = openEditor(app, 'PERKS');
    app.press('enter', 'down', 'enter', 'down', 'enter', 'down', 'down', 'enter');
    const { profile } = scene.draft;
    expect(profile.perks).toEqual(['bigHead', 'hideIndicator']);
    app.press('up', 'up', 'up', 'enter', 'down', 'enter');
    expect(profile.perks).toEqual(['bigHead', 'hideTurbo']);
    expect(validatePerks(profile, profile.perks).ok).toBe(true);
  });
});

describe('The Pecking Order', () => {
  function openLadder(outcomes: FakeOutcome[], app = seeded()) {
    const runner = fakeRunner(outcomes);
    openCareerWith(app, runner.run);
    app.press('enter', 'enter');
    expect(app.scenes.top).toBeInstanceOf(LadderScene);
    return { app, ...runner };
  }

  it('records three wins, awards two points, advances and survives a reload', () => {
    const { app, requests, lines } = openLadder([WIN, WIN, WIN]);
    for (let i = 0; i < 3; i++) {
      playNext(app);
      if (i < 2) leaveRewards(app);
    }
    expect(app.scenes.top).toBeInstanceOf(RewardsScene);
    const saved = bird(createFakeApp({ store: app.store }));
    expect(saved.record).toEqual({ wins: 3, losses: 0 });
    expect(saved.earnedPoints).toBe(2);
    expect(budgetFor(saved)).toBe(42);
    expect(saved.totals).toMatchObject({ points: 63, rebounds: 12, fgm: 27 });
    expect(Object.keys(saved.defeated)).toEqual(ladderOrder().slice(0, 3).map((team) => team.id));
    expect(saved.defeated[ladderOrder()[0].id]).toMatchObject({ teamScore: 50, oppScore: 40 });
    expect(requests.map((request) => request.setup.teams[1].teamId)).toEqual(ladderOrder().slice(0, 3).map((team) => team.id));
    expect(lines[2]).toContain('+2 ATTRIBUTE POINTS!');
    expect(lines[0]).toContain('UNLOCKED: TURKEY');
    expect(lines[0].at(-1)).toBe(`NEXT UP: ${ladderOrder()[1].name.toUpperCase()}`);

    app.idle(200);
    app.press('enter');
    const editor = app.scenes.top as EditorScene;
    expect(editor).toBeInstanceOf(EditorScene);
    expect(editor.draft.remaining).toBe(2);
  });

  it('builds a legal career request', () => {
    const { app, requests } = openLadder([LOSS]);
    playNext(app);
    const [request] = requests;
    expect(request).toMatchObject({ mode: 'career', allowRematch: false, title: 'THE PECKING ORDER - GAME 1' });
    expect(request.lockedSlots![0]).toEqual([true, false]);
    const [side, opponent] = request.setup.teams;
    expect(side.players[0].athlete).toEqual(toAthleteDef(bird(app)));
    expect(side.players.map((slot) => slot.control)).toEqual([{ kind: 'human', pad: 0 }, { kind: 'cpu' }]);
    expect(side.teamId).not.toBe(opponent.teamId);
    for (const [i, team] of request.setup.teams.entries()) {
      const roster = request.rosters[i].map((athlete) => athlete.id);
      for (const slot of team.players) expect(roster).toContain(slot.athlete.id);
    }
    expect(request.setup.arenaId).toBe(ladderOrder()[0].arenaId);
    expect(request.setup.modifiers).toEqual({});
    expect(lastWingman(app.save, bird(app).id)?.athleteId).toBe(side.players[1].athlete.id);
  });

  it('keeps the same opponent after a loss', () => {
    const { app } = openLadder([LOSS]);
    playNext(app);
    expect(app.scenes.top).toBeInstanceOf(LadderScene);
    expect(bird(app).record).toEqual({ wins: 0, losses: 1 });
    expect(nextOpponent(bird(app))?.position).toBe(0);
  });

  it('changes no record and no stats after a quit', () => {
    const { app } = openLadder([{ ...WIN, quit: true }]);
    const before = structuredClone(bird(app));
    playNext(app);
    expect(app.scenes.top).toBeInstanceOf(LadderScene);
    expect(bird(app)).toEqual(before);
  });

  it('lets a second device join and control the wingman', () => {
    const { app, requests } = openLadder([LOSS]);
    app.press('enter', 'enter', 'up');
    app.pressing.push('gp0');
    app.press('confirm');
    app.pressing.length = 0;
    app.press('down', 'enter');
    expect(requests[0].setup.teams[0].players[1].control).toEqual({ kind: 'human', pad: 1 });
  });

  it('does not let a direction key join as player 2', () => {
    const { app } = openLadder([]);
    app.press('enter', 'enter', 'up');
    app.pressing.push('kb2');
    app.press('right');
    expect(app.input.slots[1]).toBeNull();
  });

  it('shows the champion screen after The Geese and opens the bonus teams', () => {
    const app = seeded((profile) => {
      for (const team of LEAGUE) profile.defeated[team.id] = { date: NOW, teamScore: 50, oppScore: 40 };
      profile.record.wins = LEAGUE.length;
    });
    const { lines } = openLadder([WIN], app);
    playNext(app);
    expect(lines[0]).toContain('TOP OF THE PECKING ORDER!');
    app.idle(60);
    app.press('enter');
    leaveRewards(app);
    expect(app.scenes.top).toBeInstanceOf(LadderScene);
    expect(nextOpponent(bird(app))?.team.kind).toBe('secret');
  });

  it('keeps a custom kit apart from every opponent', () => {
    const profile = createProfile('TESTER', NOW);
    const kits = [profile.uniform as Uniform, ...SWATCHES.map((primary) => ({ primary, secondary: '#ffffff', trim: '#ffffff' }))];
    for (const uniform of kits) {
      profile.uniform = uniform;
      for (const opponent of ladderOrder()) {
        const alt = resolveClash(profile, LEAGUE[0], opponent);
        const primary = (alt.opponent ? opponent.altUniform : opponent.uniform).primary;
        const distance = colorDistance(uniform.primary, primary);
        expect(distance, `${uniform.primary} against ${opponent.id}`).toBeGreaterThanOrEqual(CAREER_CONFIG.minColorDistance);
      }
    }
  });

  it('shows every unlock hint in full', () => {
    for (const { hint } of UNLOCKS) expect(unlockHintLines(hint).length, hint).toBeLessThanOrEqual(MAX_HINT_LINES);
  });

  it('keeps the team colors apart for every pairing', () => {
    const profile: Profile = { ...createProfile('TESTER', NOW), uniform: 'team' };
    for (const side of LEAGUE) {
      for (const opponent of ladderOrder()) {
        if (side.id === opponent.id) continue;
        const alt = resolveClash(profile, side, opponent);
        const a = (alt.side ? side.altUniform : side.uniform).primary;
        const b = (alt.opponent ? opponent.altUniform : opponent.uniform).primary;
        expect(colorDistance(a, b), `${side.id} against ${opponent.id}`).toBeGreaterThanOrEqual(CAREER_CONFIG.minColorDistance);
      }
    }
  });

  it('shows progress for every countable unlock', () => {
    const profile = createProfile('TESTER', NOW);
    const without = UNLOCKS.filter((unlock) => !unlockProgress(profile, unlock)).map((unlock) => unlock.hint);
    for (const hint of without) expect(hint).toMatch(/in one game$|^Defeat (The|the) /);
  });
});
