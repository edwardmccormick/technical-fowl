import { describe, expect, it } from 'vitest';
import {
  LEAGUE,
  MemoryStore,
  SCHEMA_VERSION,
  applyGameResult,
  checksum,
  createProfile,
  createSaveFile,
  createSaveStorage,
  exportProfile,
  importProfile,
  makeProfileTeamSetup,
  migrate,
  removeProfile,
  sanitizeName,
  toAthleteDef,
  upsertProfile,
  type SaveFile,
} from '../../src/meta';
import { emptyBoxLine } from '../../src/sim/types';

const NOW = '2026-01-02T03:04:05.000Z';
const KEY = 'technicalfowl.save';

const saveWith = (name: string) => upsertProfile(createSaveFile(), createProfile(name, NOW));
const nameIn = (save: SaveFile) => save.profiles[0]?.name;
const sealed = (value: unknown) => {
  const payload = JSON.stringify(value);
  return JSON.stringify({ checksum: checksum(payload), payload });
};

const V1_SAVE = {
  schemaVersion: 1,
  lastProfileId: 'p-old',
  settings: { difficulty: 'legend', volume: 0.4 },
  profiles: [
    {
      id: 'p-old',
      name: 'OLDIE',
      attrs: { height: 2, weight: 5, speed: 9, power: 5, shooting: 8, dunking: 5, stealing: 5, blocking: 5 },
      appearance: { headId: 'afro', skinTone: 4, jerseyNumber: 77 },
      wins: 7,
      losses: 2,
      winStreak: 4,
      earnedPoints: 4,
      perks: ['bigHead'],
    },
  ],
};

class FailingStore extends MemoryStore {
  failOnWrite = 0;
  mode: 'throw' | 'torn' | 'silent' = 'throw';
  writes = 0;

  override setItem(key: string, value: string): void {
    this.writes += 1;
    if (this.writes === this.failOnWrite) {
      if (this.mode === 'torn') super.setItem(key, value.slice(0, value.length / 2));
      if (this.mode !== 'silent') throw new Error('QuotaExceededError');
      return;
    }
    super.setItem(key, value);
  }

  arm(write: number, mode: FailingStore['mode']): void {
    this.writes = 0;
    this.failOnWrite = write;
    this.mode = mode;
  }
}

describe('profile', () => {
  it('cleans names', () => {
    expect(sanitizeName(' big-mike 2000!')).toBe('BIGMIKE');
    expect(sanitizeName('***')).toBe('DUCKY');
    expect(createProfile('abcdefghijk', NOW).name).toBe('ABCDEFGH');
  });

  it('becomes an athlete and hides a locked head', () => {
    const profile = createProfile('ACE', NOW);
    profile.appearance.headId = 'kingduck';
    expect(toAthleteDef(profile)).toMatchObject({ name: 'ACE', archetype: 'custom', appearance: { headId: 'mallard' } });
    profile.unlocks = ['head:kingduck'];
    expect(toAthleteDef(profile).appearance.headId).toBe('kingduck');
  });

  it('adds species modifiers in play and keeps the base allocation', () => {
    const profile = createProfile('ACE', NOW);
    profile.appearance.headId = 'ostrich';
    expect(toAthleteDef(profile).attrs).toMatchObject({ speed: 7, dunking: 3, shooting: 5 });
    expect(profile.attrs).toMatchObject({ speed: 5, dunking: 5 });
  });

  it('gives a created man the sure pass, and gives birds no traits', () => {
    const profile = createProfile('ACE', NOW);
    expect(toAthleteDef(profile)).not.toHaveProperty('traits');
    profile.appearance.headId = 'man';
    expect(toAthleteDef(profile)).not.toHaveProperty('traits');
    profile.unlocks = ['head:man'];
    expect(toAthleteDef(profile)).toMatchObject({
      traits: ['surePass'],
      attrs: { shooting: 8, height: 7, dunking: 2 },
    });
  });

  it('joins a team with a league teammate', () => {
    const profile = createProfile('ACE', NOW);
    expect(profile).toMatchObject({
      appearance: { headId: 'mallard', jerseyNumber: 0 },
      uniform: { primary: '#5b2a9d', secondary: '#ffc629', trim: '#ffc629' },
    });
    profile.uniform = 'team';
    const [team, other] = LEAGUE;
    const controls = [{ kind: 'human', pad: 0 }, { kind: 'cpu' }] as const;
    const setup = makeProfileTeamSetup(profile, team, other.roster[0].id, [...controls]);
    expect(setup.uniform).toEqual(team.uniform);
    expect(setup.players.map((slot) => slot.athlete.name)).toEqual(['ACE', other.roster[0].name]);
    profile.uniform = { primary: '#111111', secondary: '#eeeeee', trim: '#ff0000' };
    expect(makeProfileTeamSetup(profile, team, other.roster[0].id, [...controls]).uniform).toEqual(profile.uniform);
  });

  it('adds, replaces and removes profiles', () => {
    let save = saveWith('ONE');
    const first = save.profiles[0];
    save = upsertProfile(save, createProfile('TWO', NOW));
    save = upsertProfile(save, { ...first, nickname: 'UNO' });
    expect(save.profiles.map((profile) => profile.nickname)).toEqual(['UNO', '']);
    save = removeProfile(save, first.id);
    expect(save.lastProfileId).toBe(save.profiles[0].id);
    expect(nameIn(save)).toBe('TWO');
  });
});

describe('migrate', () => {
  it('upgrades a version 1 save', () => {
    const save = migrate(V1_SAVE);
    expect(save.schemaVersion).toBe(SCHEMA_VERSION);
    expect(save.settings).toMatchObject({ difficulty: 'legend', audio: { master: 0.4 } });
    expect(save.profiles[0]).toMatchObject({
      schemaVersion: SCHEMA_VERSION,
      name: 'OLDIE',
      ruleset: 'arcade',
      record: { wins: 7, losses: 2 },
      streaks: { current: 4, best: 4 },
      winsTowardPoints: 1,
      earnedPoints: 4,
      attrs: V1_SAVE.profiles[0].attrs,
      perks: ['bigHead'],
    });
  });

  it('leaves a current save unchanged', () => {
    const save = saveWith('ACE');
    save.settings.extra = { bindings: { shoot: 'KeyJ' } };
    expect(migrate(JSON.parse(JSON.stringify(save)))).toEqual(save);
  });

  it('replaces illegal values', () => {
    const save = saveWith('ACE');
    Object.assign(save.profiles[0], { attrs: { speed: 99 }, perks: ['superRebounder'], earnedPoints: 9999 });
    const profile = migrate(save).profiles[0];
    expect(profile.attrs.speed).toBe(5);
    expect(profile.perks).toEqual([]);
    expect(profile.earnedPoints).toBe(40);
  });

  it('drops teams, unlocks and heads that no longer exist', () => {
    const save = saveWith('ACE');
    const entry = { date: NOW, teamScore: 50, oppScore: 40 };
    Object.assign(save.profiles[0], {
      defeated: { solara: entry, [LEAGUE[0].id]: entry },
      unlocks: ['head:hotdog', 'head:chick'],
      appearance: { headId: 'hotdog', skinTone: 1, jerseyNumber: 5 },
    });
    const profile = migrate(save).profiles[0];
    expect(Object.keys(profile.defeated)).toEqual([LEAGUE[0].id]);
    expect(profile.unlocks).toEqual(['head:chick']);
    expect(profile.appearance.headId).toBe('mallard');
  });

  it('rejects values that are not saves and saves from newer versions', () => {
    for (const raw of [null, 4, [], {}, { schemaVersion: 'x' }, { schemaVersion: SCHEMA_VERSION + 1 }]) {
      expect(() => migrate(raw)).toThrow();
    }
  });
});

describe('save storage', () => {
  it('returns a fresh save on the first run', () => {
    expect(createSaveStorage(new MemoryStore()).load()).toEqual({ save: createSaveFile(), recovered: null });
  });

  it('round-trips and keeps the previous save as the backup', () => {
    const store = new MemoryStore();
    const storage = createSaveStorage(store);
    expect(storage.save(saveWith('ONE'))).toEqual({ ok: true });
    expect(storage.save(saveWith('TWO'))).toEqual({ ok: true });
    expect(storage.load()).toEqual({ save: saveWith('TWO'), recovered: null });
    expect(store.getItem(`${KEY}.staging`)).toBeNull();
    store.removeItem(KEY);
    const loaded = storage.load();
    expect([nameIn(loaded.save), loaded.recovered]).toEqual(['ONE', 'backup']);
  });

  const failures = [1, 2, 3].flatMap((write) =>
    (['throw', 'torn', 'silent'] as const).map((mode) => [write, mode] as const),
  );

  it.each(failures)('survives a failure at write %i (%s)', (write, mode) => {
    const store = new FailingStore();
    const storage = createSaveStorage(store);
    storage.save(saveWith('ONE'));
    storage.save(saveWith('TWO'));
    store.arm(write, mode);
    expect(storage.save(saveWith('THREE')).ok).toBe(false);
    expect(nameIn(storage.load().save)).toBe('TWO');
    expect(storage.save(saveWith('FOUR'))).toEqual({ ok: true });
    expect(nameIn(storage.load().save)).toBe('FOUR');
  });

  it('recovers the first save from staging if its promotion fails', () => {
    const store = new FailingStore();
    const storage = createSaveStorage(store);
    store.arm(2, 'torn');
    expect(storage.save(saveWith('ONE')).ok).toBe(false);
    const loaded = storage.load();
    expect([nameIn(loaded.save), loaded.recovered]).toEqual(['ONE', 'staging']);
  });

  it('falls back when the primary is corrupt and protects the good backup', () => {
    const store = new FailingStore();
    const storage = createSaveStorage(store);
    storage.save(saveWith('ONE'));
    storage.save(saveWith('TWO'));
    store.setItem(KEY, store.getItem(KEY)!.replace('TWO', 'TWX'));
    expect(storage.load().recovered).toBe('backup');
    const backup = store.getItem(`${KEY}.backup`);
    storage.save(saveWith('THREE'));
    expect(store.getItem(`${KEY}.backup`)).toBe(backup);
    expect(nameIn(storage.load().save)).toBe('THREE');
  });

  it('returns a fresh save if every copy is corrupt', () => {
    const store = new MemoryStore();
    for (const suffix of ['', '.backup', '.staging']) store.setItem(KEY + suffix, '{"broken');
    expect(createSaveStorage(store).load()).toEqual({ save: createSaveFile(), recovered: 'fresh' });
  });

  it('does not throw if the store blocks reads', () => {
    const store = new MemoryStore();
    store.getItem = () => {
      throw new Error('SecurityError');
    };
    const storage = createSaveStorage(store);
    expect(storage.load().save).toEqual(createSaveFile());
    expect(storage.save(createSaveFile()).ok).toBe(false);
  });

  it('loads a stored version 1 save and refuses to overwrite a newer one', () => {
    const store = new MemoryStore();
    const storage = createSaveStorage(store);
    store.setItem(KEY, sealed(V1_SAVE));
    expect(storage.load()).toMatchObject({ recovered: null, save: { schemaVersion: SCHEMA_VERSION } });
    const newer = sealed({ schemaVersion: SCHEMA_VERSION + 1 });
    store.setItem(KEY, newer);
    expect(storage.save(saveWith('ACE')).ok).toBe(false);
    expect(store.getItem(KEY)).toBe(newer);
  });
});

describe('profile export', () => {
  it('round-trips a played profile', () => {
    const { profile } = applyGameResult(createProfile('ACE', NOW), {
      mode: 'career',
      won: true,
      teamScore: 44,
      oppScore: 41,
      opponentTeamId: LEAGUE[0].id,
      teammateAthleteId: LEAGUE[0].roster[1].id,
      box: { ...emptyBoxLine(), points: 30, fgm: 15, fga: 20 },
      date: NOW,
    });
    expect(importProfile(exportProfile(profile))).toEqual({ ok: true, profile });
  });

  it('rejects damaged or foreign text', () => {
    const text = exportProfile(createProfile('ACE', NOW));
    for (const bad of ['', '[]', '{"format":"other"}', text.replace('ACE', 'ACX'), text.slice(0, -5)]) {
      expect(importProfile(bad).ok).toBe(false);
    }
  });
});
