import type { GameEvent, ShotKind, TeamId } from '../sim/types';
import { MUSIC, type MusicId, noteFrequency, parsePattern } from './music';
import { type Layer, SFX, type SfxName } from './sfx';

export const AUDIO_CONFIG = {
  volume: { master: 0.8, sfx: 0.9, music: 0.6, crowd: 0.5 },
  maxVoices: 16,
  crowd: { cutoff: 700, excitedCutoff: 1700, quiet: 0.1, loud: 0.55, swellHz: [0.13, 0.31], swellDepth: 0.03 },
  fireLoop: { enabled: true, cutoff: 1400, gain: 0.07, flickerHz: 11 },
  schedulerMs: 25,
  lookaheadSeconds: 0.12,
  cheer: { two: 0.55, three: 0.85, dunk: 1 },
};

export interface PlayOptions {
  volume?: number;
  /** Frequency multiplier. */
  pitch?: number;
  /** -1 left, 1 right. */
  pan?: number;
}

export interface Volumes {
  master: number;
  sfx: number;
  music: number;
  crowd: number;
}

export interface AudioListenerInfo {
  panFor?(playerIdx: number): number;
  /** The team of the local player. If it loses, the final event plays the lose jingle. */
  localTeam?: TeamId;
}

export interface AudioEngine {
  /** Call from a user gesture. Creates or resumes the AudioContext. */
  unlock(): void;
  play(name: SfxName, opts?: PlayOptions): void;
  handleEvents(events: readonly GameEvent[], listener?: AudioListenerInfo): void;
  /** Starts the crowd bed if it is not running. */
  setCrowdExcitement(level: number): void;
  stopCrowd(): void;
  setFireLoop(on: boolean): void;
  playMusic(id: MusicId): void;
  stopMusic(): void;
  setVolume(volumes: Partial<Volumes>): void;
  mute(muted: boolean): void;
  activeVoices(): number;
  dispose(): void;
}

interface Voice {
  out: GainNode;
  sources: AudioScheduledSourceNode[];
  end: number;
}

interface Bed {
  sources: AudioScheduledSourceNode[];
  out: GainNode;
  filter: BiquadFilterNode;
}

interface Graph {
  master: GainNode;
  sfx: GainNode;
  music: GainNode;
  crowd: GainNode;
  noise: AudioBuffer;
}

const DUNK_KINDS: ReadonlySet<ShotKind> = new Set<ShotKind>(['dunk', 'alleyOop', 'doubleDunk', 'putback']);

function defaultContext(): AudioContext | null {
  const scope = globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
  const Ctor = scope.AudioContext ?? scope.webkitAudioContext;
  return Ctor ? new Ctor() : null;
}

export function createAudio(contextFactory: () => AudioContext | null = defaultContext): AudioEngine {
  let ctx: AudioContext | null = null;
  let graph: Graph | null = null;
  const volumes: Volumes = { ...AUDIO_CONFIG.volume };
  let muted = false;
  let voices: Voice[] = [];

  let crowdLevel: number | null = null;
  let crowd: Bed | null = null;
  let fireWanted = false;
  let fire: Bed | null = null;
  const burning = new Set<string>();

  let musicId: MusicId | null = null;
  let musicOut: GainNode | null = null;
  let musicTimer: ReturnType<typeof setInterval> | null = null;
  let musicStep = 0;
  let musicTime = 0;

  function gainNode(value: number, to: AudioNode): GainNode {
    const node = ctx!.createGain();
    node.gain.value = value;
    node.connect(to);
    return node;
  }

  function buildGraph(): Graph {
    const master = gainNode(muted ? 0 : volumes.master, ctx!.destination);
    const length = Math.floor(ctx!.sampleRate);
    const noise = ctx!.createBuffer(1, length, ctx!.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return {
      master,
      sfx: gainNode(volumes.sfx, master),
      music: gainNode(volumes.music, master),
      crowd: gainNode(volumes.crowd, master),
      noise,
    };
  }

  function noiseSource(): AudioBufferSourceNode {
    const source = ctx!.createBufferSource();
    source.buffer = graph!.noise;
    source.loop = true;
    return source;
  }

  function renderLayer(layer: Layer, start: number, pitch: number, out: AudioNode): AudioScheduledSourceNode {
    const at = start + (layer.at ?? 0);
    const end = at + layer.dur;
    const envelope = ctx!.createGain();
    envelope.gain.setValueAtTime(0.0001, at);
    envelope.gain.linearRampToValueAtTime(layer.gain, at + Math.min(layer.attack ?? 0.004, layer.dur));
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    envelope.connect(out);

    let source: AudioScheduledSourceNode;
    let frequency: AudioParam;
    if (layer.src === 'noise') {
      const filter = ctx!.createBiquadFilter();
      filter.type = layer.filter ?? 'bandpass';
      filter.Q.value = layer.q ?? 0.8;
      filter.connect(envelope);
      const buffer = noiseSource();
      buffer.connect(filter);
      source = buffer;
      frequency = filter.frequency;
    } else {
      const osc = ctx!.createOscillator();
      osc.type = layer.src;
      osc.connect(envelope);
      source = osc;
      frequency = osc.frequency;
    }
    frequency.setValueAtTime(layer.f * pitch, at);
    if (layer.to !== undefined) frequency.exponentialRampToValueAtTime(layer.to * pitch, end);
    source.start(at);
    source.stop(end + 0.02);
    return source;
  }

  function dropVoice(voice: Voice): void {
    for (const source of voice.sources) {
      try {
        source.stop();
      } catch {
        // The source already stopped.
      }
    }
    voice.out.disconnect();
  }

  function prune(): void {
    if (!ctx) return;
    const time = ctx.currentTime;
    voices = voices.filter((voice) => {
      if (voice.end > time) return true;
      voice.out.disconnect();
      return false;
    });
  }

  function play(name: SfxName, opts: PlayOptions = {}): void {
    if (!ctx || !graph) return;
    const layers: Layer[] = SFX[name];
    if (!layers) return;
    prune();
    while (voices.length >= AUDIO_CONFIG.maxVoices) dropVoice(voices.shift()!);

    let destination: AudioNode = graph.sfx;
    if (opts.pan && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, opts.pan));
      panner.connect(graph.sfx);
      destination = panner;
    }
    const out = gainNode(opts.volume ?? 1, destination);
    const start = ctx.currentTime;
    const pitch = opts.pitch ?? 1;
    const sources = layers.map((layer) => renderLayer(layer, start, pitch, out));
    const end = start + Math.max(...layers.map((layer) => (layer.at ?? 0) + layer.dur)) + 0.02;
    voices.push({ out, sources, end });
  }

  function createBed(cutoff: number, level: number, to: AudioNode, lfos: readonly number[], depth: number): Bed {
    const out = gainNode(level, to);
    const filter = ctx!.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    filter.connect(out);
    const noise = noiseSource();
    noise.connect(filter);
    noise.start();
    const sources: AudioScheduledSourceNode[] = [noise];
    for (const hz of lfos) {
      const lfo = ctx!.createOscillator();
      lfo.frequency.value = hz * (0.8 + Math.random() * 0.4);
      const amount = ctx!.createGain();
      amount.gain.value = depth;
      lfo.connect(amount);
      amount.connect(out.gain);
      lfo.start();
      sources.push(lfo);
    }
    return { out, filter, sources };
  }

  function stopBed(bed: Bed | null): void {
    if (!bed) return;
    for (const source of bed.sources) source.stop();
    bed.out.disconnect();
  }

  function applyCrowd(): void {
    if (!ctx || !graph || crowdLevel === null) return;
    const c = AUDIO_CONFIG.crowd;
    const level = c.quiet + (c.loud - c.quiet) * crowdLevel;
    const cutoff = c.cutoff + (c.excitedCutoff - c.cutoff) * crowdLevel;
    if (!crowd) {
      crowd = createBed(cutoff, level, graph.crowd, c.swellHz, c.swellDepth);
      return;
    }
    crowd.out.gain.setTargetAtTime(level, ctx.currentTime, 0.4);
    crowd.filter.frequency.setTargetAtTime(cutoff, ctx.currentTime, 0.4);
  }

  function applyFire(): void {
    if (!ctx || !graph) return;
    const f = AUDIO_CONFIG.fireLoop;
    if (fireWanted && f.enabled) {
      fire ??= createBed(f.cutoff, f.gain, graph.sfx, [f.flickerHz], f.gain / 2);
    } else {
      stopBed(fire);
      fire = null;
    }
  }

  function playStep(id: MusicId, step: number, at: number): void {
    const track = MUSIC[id];
    const stepSeconds = 60 / track.bpm / 4;
    for (const voice of track.voices) {
      const tokens = parsePattern(voice.pattern);
      if (!track.loop && step >= tokens.length) continue;
      const i = step % tokens.length;
      const token = tokens[i];
      if (voice.wave === 'noise') {
        const drum: Layer | null =
          token === 'k'
            ? { src: 'sine', f: 130, to: 40, dur: 0.12, gain: voice.gain * 2.5 }
            : token === 's'
              ? { src: 'noise', filter: 'bandpass', f: 1800, dur: 0.11, gain: voice.gain }
              : token === 'h'
                ? { src: 'noise', filter: 'highpass', f: 7000, dur: 0.035, gain: voice.gain * 0.6 }
                : null;
        if (drum) renderLayer(drum, at, 1, musicOut!);
        continue;
      }
      const f = noteFrequency(token);
      if (f === null) continue;
      let length = 1;
      while (tokens[i + length] === '-') length++;
      renderLayer({ src: voice.wave, f, dur: length * stepSeconds * 0.95, gain: voice.gain }, at, 1, musicOut!);
    }
  }

  function scheduleMusic(): void {
    if (!ctx || !musicId) return;
    const track = MUSIC[musicId];
    const stepSeconds = 60 / track.bpm / 4;
    // A hidden tab throttles timers. Skip the backlog instead of playing it in one burst.
    if (musicTime < ctx.currentTime - stepSeconds) musicTime = ctx.currentTime;
    const length = Math.max(...track.voices.map((v) => parsePattern(v.pattern).length));
    while (musicTime < ctx.currentTime + AUDIO_CONFIG.lookaheadSeconds) {
      if (!track.loop && musicStep >= length) {
        clearMusicTimer();
        musicId = null;
        return;
      }
      playStep(musicId, musicStep, musicTime);
      musicStep++;
      musicTime += stepSeconds;
    }
  }

  function clearMusicTimer(): void {
    if (musicTimer !== null) clearInterval(musicTimer);
    musicTimer = null;
  }

  function startMusic(): void {
    if (!ctx || !graph || !musicId) return;
    musicOut = gainNode(1, graph.music);
    musicStep = 0;
    musicTime = ctx.currentTime + 0.05;
    musicTimer = setInterval(scheduleMusic, AUDIO_CONFIG.schedulerMs);
    scheduleMusic();
  }

  function stopMusic(): void {
    clearMusicTimer();
    musicOut?.disconnect();
    musicOut = null;
    musicId = null;
  }

  function setBurning(key: string, on: boolean): void {
    if (on) burning.add(key);
    else burning.delete(key);
    fireWanted = burning.size > 0;
    applyFire();
  }

  function handleEvents(events: readonly GameEvent[], listener: AudioListenerInfo = {}): void {
    const heard = new Set<SfxName>();
    const sound = (name: SfxName, opts: PlayOptions = {}, player?: number) => {
      // Identical sounds in one tick only add loudness and use up voices.
      if (heard.has(name)) return;
      heard.add(name);
      const pan = player === undefined ? undefined : listener.panFor?.(player);
      play(name, pan === undefined ? opts : { ...opts, pan });
    };

    for (const event of events) {
      switch (event.type) {
        case 'tipoff':
          sound('whistle');
          break;
        case 'shotReleased':
          if (!DUNK_KINDS.has(event.kind)) sound('release', {}, event.player);
          break;
        case 'score': {
          const dunk = DUNK_KINDS.has(event.kind);
          if (dunk) sound('dunk', {}, event.player);
          else sound('swish', { volume: event.swish ? 1 : 0.55 }, event.player);
          const { cheer } = AUDIO_CONFIG;
          sound('cheer', { volume: dunk ? cheer.dunk : event.points >= 3 ? cheer.three : cheer.two });
          break;
        }
        case 'miss':
          sound('groan', { volume: 0.6 });
          break;
        case 'rim':
          sound('rim');
          break;
        case 'backboard':
          sound('backboard');
          break;
        case 'bounce':
          sound('dribble', { volume: Math.max(0.2, Math.min(1, event.speed / 20)) });
          break;
        case 'dribble':
          sound('dribble', { volume: 0.55, pitch: 0.95 + Math.random() * 0.1 }, event.player);
          break;
        case 'passThrown':
          sound('pass', { pitch: event.lob ? 0.75 : 1 }, event.player);
          break;
        case 'catch':
          sound('catch', {}, event.player);
          break;
        case 'steal':
          sound('steal', {}, event.player);
          break;
        case 'swipe':
          sound('swipe', {}, event.player);
          break;
        case 'block':
          sound('block', {}, event.player);
          sound('cheer', { volume: 0.5 });
          break;
        case 'shove':
          sound('shove', {}, event.player);
          if (event.knockdown) sound('fall', {}, event.target);
          break;
        case 'rebound':
          sound('catch', { pitch: 0.85 }, event.player);
          break;
        case 'jump':
          sound('jump', {}, event.player);
          break;
        case 'land':
          sound('land', {}, event.player);
          break;
        case 'turboEmpty':
          sound('turboEmpty', {}, event.player);
          break;
        case 'onFire':
          sound('fireIgnite', {}, event.player);
          setBurning(`p${event.player}`, true);
          break;
        case 'fireOut':
          sound('fireOut', {}, event.player);
          setBurning(`p${event.player}`, false);
          break;
        case 'heatingUp':
          sound('sting', { pitch: 0.8 }, event.player);
          break;
        case 'teamFire':
          sound('fireIgnite', { pitch: 0.85 });
          sound('cheer');
          setBurning(`t${event.team}`, true);
          break;
        case 'teamFireOut':
          sound('fireOut');
          setBurning(`t${event.team}`, false);
          break;
        case 'oopCall':
          sound('oopCall', {}, event.player);
          break;
        case 'goaltend':
          sound('whistle', {}, event.player);
          break;
        case 'shotClockViolation':
          sound('whistle');
          sound('groan', { volume: 0.7 });
          break;
        case 'outOfBounds':
          sound('whistle', { volume: 0.7 });
          break;
        case 'shotClockWarn':
          sound('shotClockWarn');
          break;
        case 'clockWarn':
          sound('shotClockWarn', { pitch: 0.75 });
          break;
        case 'periodEnd':
          sound('buzzer');
          break;
        case 'final':
          burning.clear();
          fireWanted = false;
          applyFire();
          sound('buzzer');
          sound(listener.localTeam !== undefined && listener.localTeam !== event.winner ? 'lose' : 'win');
          break;
        case 'callout':
          sound('sting', { volume: 0.8 });
          break;
        default: {
          const unhandled: never = event;
          return unhandled;
        }
      }
    }
  }

  return {
    unlock() {
      try {
        if (!ctx) {
          ctx = contextFactory();
          if (!ctx) return;
          graph = buildGraph();
          applyCrowd();
          applyFire();
          startMusic();
        }
        if (ctx.state === 'suspended') void ctx.resume()?.catch(() => {});
      } catch {
        ctx = null;
        graph = null;
      }
    },
    play,
    handleEvents,
    setCrowdExcitement(level) {
      crowdLevel = Math.max(0, Math.min(1, level));
      applyCrowd();
    },
    stopCrowd() {
      crowdLevel = null;
      stopBed(crowd);
      crowd = null;
    },
    setFireLoop(on) {
      if (!on) burning.clear();
      fireWanted = on;
      applyFire();
    },
    playMusic(id) {
      if (id === musicId) return;
      stopMusic();
      musicId = id;
      startMusic();
    },
    stopMusic,
    setVolume(next) {
      for (const key of Object.keys(next) as (keyof Volumes)[]) {
        const value = next[key];
        if (value !== undefined) volumes[key] = Math.max(0, Math.min(1, value));
      }
      if (!graph) return;
      graph.master.gain.value = muted ? 0 : volumes.master;
      graph.sfx.gain.value = volumes.sfx;
      graph.music.gain.value = volumes.music;
      graph.crowd.gain.value = volumes.crowd;
    },
    mute(value) {
      muted = value;
      if (graph) graph.master.gain.value = muted ? 0 : volumes.master;
    },
    activeVoices() {
      prune();
      return voices.length;
    },
    dispose() {
      stopMusic();
      stopBed(crowd);
      stopBed(fire);
      voices.forEach(dropVoice);
      voices = [];
      crowd = fire = null;
      crowdLevel = null;
      void ctx?.close?.()?.catch(() => {});
      ctx = null;
      graph = null;
    },
  };
}
