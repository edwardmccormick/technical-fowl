import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUDIO_CONFIG, createAudio, MUSIC, noteFrequency, parsePattern, SFX_NAMES } from '../../src/audio';
import type { GameEvent } from '../../src/sim/types';

class Param {
  value = 0;
  setValueAtTime(v: number) {
    assertFinite(v);
  }
  linearRampToValueAtTime(v: number) {
    assertFinite(v);
  }
  exponentialRampToValueAtTime(v: number) {
    if (!(v > 0)) throw new Error(`bad exponential target ${v}`);
  }
  setTargetAtTime(v: number) {
    assertFinite(v);
  }
}

function assertFinite(v: number) {
  if (!Number.isFinite(v)) throw new Error(`bad value ${v}`);
}

function fakeContext() {
  const created: string[] = [];
  const node = (kind: string) => {
    created.push(kind);
    return {
      kind,
      gain: new Param(),
      frequency: new Param(),
      Q: new Param(),
      pan: new Param(),
      connect() {},
      disconnect() {},
      start() {},
      stop() {},
    };
  };
  const ctx = {
    currentTime: 0,
    sampleRate: 8000,
    state: 'suspended',
    destination: {},
    resumed: 0,
    async resume() {
      this.resumed++;
      this.state = 'running';
    },
    async close() {},
    createGain: () => node('gain'),
    createOscillator: () => node('osc'),
    createBufferSource: () => node('source'),
    createBiquadFilter: () => node('filter'),
    createStereoPanner: () => node('panner'),
    createBuffer: (_c: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
  };
  const engine = createAudio(() => ctx as unknown as AudioContext);
  return { ctx, created, engine };
}

const EVENTS: { [K in GameEvent['type']]: Extract<GameEvent, { type: K }> } = {
  tipoff: { type: 'tipoff' },
  shotReleased: { type: 'shotReleased', player: 0, kind: 'jumpShot', value: 2 },
  score: { type: 'score', player: 0, team: 0, points: 3, kind: 'jumpShot', assist: -1, swish: true },
  miss: { type: 'miss', player: 0, kind: 'layup' },
  rim: { type: 'rim' },
  backboard: { type: 'backboard' },
  bounce: { type: 'bounce', speed: 12 },
  dribble: { type: 'dribble', player: 1 },
  passThrown: { type: 'passThrown', player: 0, to: 1, lob: true },
  catch: { type: 'catch', player: 1 },
  steal: { type: 'steal', player: 2, from: 0 },
  swipe: { type: 'swipe', player: 2 },
  block: { type: 'block', player: 2, shooter: 0 },
  shove: { type: 'shove', player: 2, target: 0, knockdown: true },
  rebound: { type: 'rebound', player: 3, offensive: false },
  jump: { type: 'jump', player: 0 },
  land: { type: 'land', player: 0 },
  turboEmpty: { type: 'turboEmpty', player: 0 },
  onFire: { type: 'onFire', player: 0 },
  fireOut: { type: 'fireOut', player: 0 },
  heatingUp: { type: 'heatingUp', player: 0 },
  teamFire: { type: 'teamFire', team: 0 },
  teamFireOut: { type: 'teamFireOut', team: 0 },
  oopCall: { type: 'oopCall', player: 1 },
  goaltend: { type: 'goaltend', player: 2 },
  shotClockViolation: { type: 'shotClockViolation', team: 0 },
  outOfBounds: { type: 'outOfBounds', team: 1 },
  shotClockWarn: { type: 'shotClockWarn' },
  clockWarn: { type: 'clockWarn' },
  periodEnd: { type: 'periodEnd', period: 1 },
  final: { type: 'final', winner: 1 },
  callout: { type: 'callout', text: 'SKY HIGH!', team: -1 },
};

afterEach(() => {
  vi.useRealTimers();
});

describe('audio', () => {
  it('is a no-op without an AudioContext', () => {
    const audio = createAudio();
    expect(() => {
      audio.playMusic('title');
      audio.unlock();
      for (const name of SFX_NAMES) audio.play(name);
      audio.handleEvents(Object.values(EVENTS));
      audio.setCrowdExcitement(1);
      audio.setFireLoop(true);
      audio.setVolume({ master: 0.5 });
      audio.mute(true);
      audio.stopMusic();
      audio.dispose();
    }).not.toThrow();
    expect(audio.activeVoices()).toBe(0);
  });

  it('creates the context only on unlock and resumes it', () => {
    const { engine, created, ctx } = fakeContext();
    engine.play('rim');
    expect(created).toEqual([]);
    engine.unlock();
    expect(ctx.resumed).toBe(1);
  });

  it.each(SFX_NAMES)('plays %s', (name) => {
    const { engine, created } = fakeContext();
    engine.unlock();
    const before = created.length;
    engine.play(name, { volume: 0.5, pitch: 1.2, pan: -0.5 });
    expect(created.slice(before).some((k) => k === 'osc' || k === 'source')).toBe(true);
  });

  it.each(Object.values(EVENTS))('handles $type', (event) => {
    const { engine } = fakeContext();
    engine.unlock();
    engine.handleEvents([event], { panFor: () => 0.3, localTeam: 0 });
    expect(engine.activeVoices()).toBeGreaterThan(0);
    engine.dispose();
  });

  it('limits voices and frees finished ones', () => {
    const { engine, ctx } = fakeContext();
    engine.unlock();
    for (let i = 0; i < 100; i++) engine.play('buzzer');
    expect(engine.activeVoices()).toBe(AUDIO_CONFIG.maxVoices);
    ctx.currentTime = 10;
    expect(engine.activeVoices()).toBe(0);
  });

  it('plays one instance of a repeated sound per batch', () => {
    const { engine } = fakeContext();
    engine.unlock();
    engine.handleEvents([EVENTS.rim, EVENTS.rim, EVENTS.rim]);
    expect(engine.activeVoices()).toBe(1);
  });

  it('sequences music that was requested before unlock, and ends the victory sting', () => {
    vi.useFakeTimers();
    const { engine, ctx, created } = fakeContext();
    engine.playMusic('victory');
    engine.unlock();
    expect(vi.getTimerCount()).toBe(1);
    const before = created.length;
    for (let i = 0; i < 200; i++) {
      ctx.currentTime += 0.025;
      vi.advanceTimersByTime(25);
    }
    expect(created.length).toBeGreaterThan(before);
    expect(vi.getTimerCount()).toBe(0);
    engine.playMusic('game');
    engine.stopMusic();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('has valid tokens and equal bar lengths in every track', () => {
    for (const track of Object.values(MUSIC)) {
      for (const voice of track.voices) {
        const tokens = parsePattern(voice.pattern);
        expect(tokens.length % (track.loop ? 16 : 20)).toBe(0);
        for (const token of tokens) {
          const drum = voice.wave === 'noise' && ['k', 's', 'h'].includes(token);
          expect(drum || token === '.' || token === '-' || noteFrequency(token) !== null).toBe(true);
        }
      }
    }
  });
});
