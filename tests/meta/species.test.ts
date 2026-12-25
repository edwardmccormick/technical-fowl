import { describe, expect, it } from 'vitest';
import {
  ATTR_KEYS,
  BASE_SPECIES_IDS,
  SECRET_SPECIES_IDS,
  type AttrKey,
  type Attributes,
  type HeadId,
} from '../../src/shared/types';
import { BOSS_TEAM, LEAGUE, SPECIES, applySpecies, athleteAiStyle } from '../../src/meta';

const flat = (value: number) =>
  Object.fromEntries(ATTR_KEYS.map((key) => [key, value])) as Attributes;
const modsOf = (id: HeadId) => Object.values(SPECIES[id].mods);
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

describe('species', () => {
  it('describes every species', () => {
    expect(Object.keys(SPECIES).sort()).toEqual([...BASE_SPECIES_IDS, ...SECRET_SPECIES_IDS].sort());
  });

  it('balances base species and keeps modifiers small', () => {
    for (const id of BASE_SPECIES_IDS) {
      expect(sum(modsOf(id)), id).toBe(0);
      for (const mod of modsOf(id)) expect(Math.abs(mod), id).toBeLessThanOrEqual(2);
    }
    for (const id of SECRET_SPECIES_IDS) {
      expect(sum(modsOf(id)), id).toBeGreaterThanOrEqual(0);
      for (const mod of modsOf(id)) expect(Math.abs(mod), id).toBeLessThanOrEqual(3);
    }
  });

  it('applies modifiers, clamps ratings and leaves the input unchanged', () => {
    const base = flat(5);
    expect(applySpecies(base, 'mallard')).toEqual(base);
    expect(applySpecies(base, 'kiwi')).toEqual({ ...base, dunking: 8, blocking: 7, height: 2 });
    expect(applySpecies(flat(10), 'ostrich')).toMatchObject({ speed: 10, dunking: 8 });
    expect(applySpecies(flat(0), 'ostrich')).toMatchObject({ speed: 2, dunking: 0 });
    expect(applySpecies(base, 'unknown')).toEqual(base);
    expect(base).toEqual(flat(5));
  });

  it('gives each athlete the style of its species', () => {
    for (const goose of BOSS_TEAM.roster) {
      expect(goose.appearance.headId).toBe('goose');
      expect(athleteAiStyle(goose).aggression).toBe(1);
    }
    const style = (headId: string) =>
      athleteAiStyle({ appearance: { headId, skinTone: 0, jerseyNumber: 0 } });
    expect(style('peacock').passBias).toBe(-1);
    expect(style('eagle').heroBall).toBe(1);
    expect(style('mallard')).toEqual({ passBias: 0, aggression: 0.4, heroBall: 0 });
  });

  it('uses every base species in the league, with ratings that fit', () => {
    const birds = LEAGUE.flatMap((team) => team.roster);
    const average = (key: AttrKey, id?: HeadId) => {
      const group = birds.filter((bird) => !id || bird.appearance.headId === id);
      return sum(group.map((bird) => bird.attrs[key])) / group.length;
    };
    expect(new Set(birds.map((bird) => bird.appearance.headId)).size).toBe(BASE_SPECIES_IDS.length);
    const strengths: [HeadId, AttrKey][] = [
      ['goose', 'stealing'], ['ostrich', 'speed'], ['flamingo', 'shooting'], ['penguin', 'stealing'],
      ['pelican', 'height'], ['peacock', 'dunking'], ['emu', 'power'], ['eagle', 'shooting'],
    ];
    for (const [id, key] of strengths) expect(average(key, id), id).toBeGreaterThan(average(key));
    expect(average('dunking', 'ostrich')).toBeLessThan(average('dunking'));
  });
});
