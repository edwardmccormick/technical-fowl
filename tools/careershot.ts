// Renders the career screens with a fake app.
// Usage: npx tsx tools/careershot.ts <screen|all> <out.png|outDir>
import { savePng, createCanvas } from './headless';
import { createFakeApp, stubSprites, type FakeApp } from '../tests/app/career/fakeApp';
import { EditorScene, openNewBird } from '../src/app/career/editor';
import type { AfterMatch } from '../src/app/career/game';
import { LadderScene } from '../src/app/career/ladder';
import { ScoutScene, WingmanScene } from '../src/app/career/pregame';
import { ProfileSelectScene } from '../src/app/career/profileSelect';
import { ChampionScene, RewardsScene } from '../src/app/career/rewards';
import type { RunMatch } from '../src/app/flow';
import type { SpriteSystem } from '../src/gfx/sprites/api';
import {
  UNLOCKS,
  applyGameResult,
  createProfile,
  createSaveFile,
  ladderOrder,
  nextOpponent,
  type Profile,
  type SaveFile,
} from '../src/meta';
import { VIEW } from '../src/shared/projection';
import { emptyBoxLine } from '../src/sim/types';

async function loadSprites(): Promise<SpriteSystem> {
  try {
    const { createSpriteSystem } = await import('../src/gfx/sprites');
    const sprites = createSpriteSystem();
    sprites.listHeads();
    return sprites;
  } catch (error) {
    console.warn('The sprite system did not load. Stub boxes replace the birds.', error);
    return stubSprites();
  }
}

const noMatch: RunMatch = () => {};
const day = (n: number) => new Date(Date.UTC(2026, 0, 3 + n)).toISOString();

function veteran(name: string, wins: number, losses: number, edit: (profile: Profile) => void): Profile {
  let profile = createProfile(name, day(0));
  for (let i = 0; i < wins + losses; i++) {
    const won = i >= losses;
    const opponent = nextOpponent(profile)?.team ?? ladderOrder()[0];
    profile = applyGameResult(profile, {
      mode: 'career',
      won,
      teamScore: 48 + ((i * 7) % 19),
      oppScore: won ? 31 + ((i * 5) % 16) : 61 + ((i * 3) % 12),
      opponentTeamId: opponent.id,
      teammateAthleteId: ladderOrder()[4].roster[0].id,
      box: {
        ...emptyBoxLine(), points: 22 + (i % 9), fgm: 9, fga: 17, tpm: 2, tpa: 6, dunks: 4, assists: 5, rebounds: 7,
        steals: 3, blocks: 2, shoves: 6, turnovers: 2,
      },
      date: day(i),
    }).profile;
  }
  edit(profile);
  return profile;
}

const ducky = () =>
  veteran('BILLIAM', 13, 3, (p) => {
    p.nickname = 'SIR QUACKS';
    p.appearance = { headId: 'peacock', skinTone: 1, jerseyNumber: 23 };
    p.uniform = { primary: '#7a35e0', secondary: '#ffe23a', trim: '#ffffff' };
    p.attrs = { height: 5, weight: 4, speed: 7, power: 6, shooting: 5, dunking: 8, stealing: 6, blocking: 4 };
    p.perks = ['bigHead', 'hideTurbo'];
  });
const goose = () =>
  veteran('HONKERS', 4, 2, (p) => {
    p.nickname = 'REPEAT FELON';
    p.appearance = { headId: 'goose', skinTone: 0, jerseyNumber: 99 };
    p.attrs = { height: 5, weight: 5, speed: 5, power: 8, shooting: 2, dunking: 4, stealing: 9, blocking: 4 };
  });
const penguin = () => createProfile('NESTOR', day(9));

type Build = (app: FakeApp) => void;
const withProfiles = (app: FakeApp, ...profiles: Profile[]): SaveFile =>
  (app.save = { ...createSaveFile(), profiles, lastProfileId: profiles[0]?.id ?? null });

function editor(app: FakeApp, profile: Profile, tab: ConstructorParameters<typeof EditorScene>[2]): void {
  withProfiles(app, profile);
  app.scenes.push(new EditorScene(app, profile, tab));
}

function ladder(app: FakeApp, profile: Profile): void {
  withProfiles(app, profile);
  app.scenes.push(new LadderScene(app, profile.id, noMatch));
}

const afterMatch = (extra: Partial<AfterMatch>): AfterMatch => ({
  quit: false, won: true, score: [58, 44], opponentId: '', pointsAwarded: 0, unlocks: [], champion: false, complete: false, ...extra,
});
const unlocked = (...ids: string[]) => UNLOCKS.filter((unlock) => ids.includes(unlock.id));

const SCREENS: Record<string, Build> = {
  'select-empty': (app) => app.scenes.push(new ProfileSelectScene(app, 'build', noMatch)),
  'select-three': (app) => {
    withProfiles(app, ducky(), goose(), penguin());
    app.scenes.push(new ProfileSelectScene(app, 'career', noMatch));
  },
  'select-actions': (app) => {
    withProfiles(app, ducky(), goose(), penguin());
    app.scenes.push(new ProfileSelectScene(app, 'career', noMatch));
    app.press('down', 'confirm');
  },
  'select-delete': (app) => {
    withProfiles(app, ducky(), goose(), penguin());
    app.scenes.push(new ProfileSelectScene(app, 'career', noMatch));
    app.press('confirm', 'up', 'confirm');
  },
  'name-fields': (app) => openNewBird(app),
  'name-entry': (app) => {
    openNewBird(app);
    app.press('confirm', 'back', 'back', 'down', 'right', 'right');
  },
  species: (app) => {
    editor(app, ducky(), { tab: 'SPECIES', inside: true });
    app.press('up', 'right');
  },
  'species-locked': (app) => {
    editor(app, goose(), { tab: 'SPECIES', inside: true });
    app.press('down', 'down');
  },
  kit: (app) => {
    editor(app, ducky(), { tab: 'KIT', inside: true });
    app.press('down', 'down');
  },
  'kit-team': (app) => editor(app, goose(), { tab: 'KIT', inside: true }),
  'skills-spent': (app) => {
    const profile = goose();
    profile.attrs.dunking = 4;
    profile.attrs.shooting = 2;
    editor(app, profile, { tab: 'SKILLS', inside: true });
    app.press('down', 'down', 'down', 'down', 'down', 'down', 'right');
  },
  'skills-left': (app) => {
    const profile = ducky();
    profile.attrs.shooting = 2;
    editor(app, profile, { tab: 'SKILLS', inside: true });
    app.press('down', 'down', 'down', 'down', 'down');
  },
  'skills-tab': (app) => editor(app, ducky(), { tab: 'SKILLS' }),
  perks: (app) => {
    editor(app, goose(), { tab: 'PERKS', inside: true });
    app.press('confirm', 'down', 'down', 'confirm', 'down', 'down');
  },
  stats: (app) => {
    editor(app, ducky(), { tab: 'STATS', inside: true });
    app.press('down', 'down', 'down', 'down', 'down', 'down', 'down', 'down', 'down', 'down', 'down', 'down', 'down');
  },
  save: (app) => editor(app, ducky(), { tab: 'SAVE', inside: true }),
  'ladder-start': (app) => ladder(app, penguin()),
  'ladder-mid': (app) => ladder(app, ducky()),
  'ladder-browse': (app) => {
    ladder(app, ducky());
    app.press('left', 'up', 'up');
  },
  'ladder-boss': (app) => ladder(app, veteran('BILLIAM', 30, 6, (p) => (p.appearance.headId = 'peacock'))),
  'ladder-champion': (app) => ladder(app, veteran('BILLIAM', 31, 6, (p) => (p.appearance.headId = 'peacock'))),
  'ladder-clucks': (app) => ladder(app, veteran('BILLIAM', 33, 6, (p) => (p.appearance.headId = 'peacock'))),
  'scout-clucks': (app) => {
    const profile = veteran('BILLIAM', 33, 6, () => {});
    withProfiles(app, profile);
    app.scenes.push(new ScoutScene(app, profile.id, nextOpponent(profile)!, () => {}));
  },
  'species-man-locked': (app) => {
    editor(app, goose(), { tab: 'SPECIES', inside: true });
    app.press('down', 'down', 'down', 'right', 'right', 'right', 'right', 'right');
  },
  'species-man': (app) => {
    editor(app, veteran('BILLIAM', 34, 6, (p) => (p.appearance.headId = 'man')), { tab: 'SPECIES', inside: true });
  },
  'wingman-man': (app) => {
    const profile = veteran('BILLIAM', 34, 6, (p) => (p.appearance.headId = 'peacock'));
    withProfiles(app, profile);
    app.scenes.push(new WingmanScene(app, profile.id, { team: ladderOrder()[0], position: 0, difficulty: 'rookie', strength: 0 }, () => {}));
    app.press('down', 'left');
  },
  'rewards-man': (app) => {
    const profile = ducky();
    withProfiles(app, profile);
    app.scenes.push(new RewardsScene(app, profile.id, afterMatch({ unlocks: unlocked('head:man') })));
    app.idle(60);
  },
  scout: (app) => {
    const profile = ducky();
    withProfiles(app, profile);
    app.scenes.push(new ScoutScene(app, profile.id, nextOpponent(profile)!, () => {}));
  },
  'scout-boss': (app) => {
    const profile = veteran('BILLIAM', 30, 6, () => {});
    withProfiles(app, profile);
    app.scenes.push(new ScoutScene(app, profile.id, nextOpponent(profile)!, () => {}));
  },
  wingman: (app) => {
    const profile = ducky();
    withProfiles(app, profile);
    app.scenes.push(new WingmanScene(app, profile.id, nextOpponent(profile)!, () => {}));
    app.press('down', ...Array<'right'>(9).fill('right'), 'down', 'right');
  },
  'wingman-join': (app) => {
    const profile = goose();
    withProfiles(app, profile);
    app.scenes.push(new WingmanScene(app, profile.id, nextOpponent(profile)!, () => {}));
    app.press('up');
  },
  'wingman-go': (app) => {
    const profile = goose();
    withProfiles(app, profile);
    app.scenes.push(new WingmanScene(app, profile.id, nextOpponent(profile)!, () => {}));
  },
  rewards: (app) => {
    const profile = ducky();
    withProfiles(app, profile);
    const unlocks = unlocked('head:rubberduck', 'modifier:bigHeads', 'arena:rooftop', 'team:thegeese');
    app.scenes.push(new RewardsScene(app, profile.id, afterMatch({ pointsAwarded: 2, unlocks })));
    app.idle(140);
  },
  'rewards-points': (app) => {
    const profile = ducky();
    withProfiles(app, profile);
    app.scenes.push(new RewardsScene(app, profile.id, afterMatch({ pointsAwarded: 2 })));
    app.idle(60);
  },
  'rewards-unlock': (app) => {
    const profile = goose();
    withProfiles(app, profile);
    app.scenes.push(new RewardsScene(app, profile.id, afterMatch({ unlocks: unlocked('head:kiwi') })));
    app.idle(60);
  },
  champion: (app) => {
    const profile = ducky();
    withProfiles(app, profile);
    app.scenes.push(new ChampionScene(app, profile.id, afterMatch({ champion: true, score: [61, 60] }), () => {}));
    app.idle(120);
  },
  complete: (app) => {
    const profile = ducky();
    withProfiles(app, profile);
    app.scenes.push(new ChampionScene(app, profile.id, afterMatch({ complete: true, score: [70, 52] }), () => {}));
    app.idle(120);
  },
  'hero-tall': (app) => {
    const profile = ducky();
    profile.appearance.headId = 'ostrich';
    profile.attrs = { height: 10, weight: 10, speed: 7, power: 6, shooting: 2, dunking: 3, stealing: 6, blocking: 4 };
    editor(app, profile, { tab: 'SKILLS', inside: true });
  },
  'hero-small': (app) => {
    const profile = ducky();
    profile.appearance.headId = 'puffin';
    profile.perks = [];
    profile.attrs = { height: 0, weight: 2, speed: 7, power: 6, shooting: 10, dunking: 3, stealing: 10, blocking: 4 };
    editor(app, profile, { tab: 'SKILLS', inside: true });
  },
  'select-full': (app) => {
    withProfiles(app, ...['DUCKY', 'WADDLES', 'BILLIAM', 'QUACKERS', 'FEATHERS', 'DRUMMY', 'EGGBERT', 'NESTOR'].map((name) => createProfile(name, day(1))));
    app.scenes.push(new ProfileSelectScene(app, 'build', noMatch));
    app.press('down', 'down', 'down', 'down', 'down', 'down', 'down');
  },
  'species-unlocked-info': (app) => {
    editor(app, ducky(), { tab: 'SPECIES', inside: true });
    app.press('left', 'left', 'left');
  },
  'skills-reset': (app) => {
    editor(app, ducky(), { tab: 'SKILLS', inside: true });
    app.press('down', 'down', 'down', 'down', 'down', 'down', 'down', 'down', 'confirm');
  },
  'hero-dunk': (app) => {
    app.ticks = 192;
    editor(app, goose(), { tab: 'PERKS', inside: true });
    app.press('down', 'down', 'down', 'down', 'confirm');
  },
  'editor-discard': (app) => {
    editor(app, goose(), { tab: 'NAME', inside: true });
    app.press('down', 'down', 'right', 'back', 'back');
  },
  'save-failed': (app) => {
    editor(app, ducky(), { tab: 'SAVE', inside: true });
    app.persist = () => false;
    app.press('confirm');
  },
};

const [screen = 'all', out = 'career.png'] = process.argv.slice(2);
const sprites = await loadSprites();

function shoot(name: string, path: string): void {
  const app = createFakeApp({ sprites, slots: name.startsWith('wingman') ? ['gp0', null, null, null] : name.includes('three') || name.includes('entry') ? ['kb1', null, null, null] : ['gp0', 'kb1', null, null] });
  app.ticks = 30;
  SCREENS[name](app);
  if (!name.startsWith('ladder')) app.idle(4);
  else app.idle(30);
  const { canvas, ctx } = createCanvas(VIEW.width, VIEW.height);
  app.scenes.render(ctx, 1);
  savePng(canvas, path, 3);
}

if (screen === 'all') for (const name of Object.keys(SCREENS)) shoot(name, `${out}/${name}.png`);
else if (SCREENS[screen]) shoot(screen, out);
else {
  console.error(`Unknown screen ${screen}. Screens: ${Object.keys(SCREENS).join(', ')}`);
  process.exit(1);
}
