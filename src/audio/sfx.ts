export interface Layer {
  /** Oscillator waveform, or filtered white noise. */
  src: OscillatorType | 'noise';
  /** Oscillator frequency, or noise filter cutoff, in Hz. */
  f: number;
  /** Frequency at the end of the layer, for sweeps. */
  to?: number;
  filter?: BiquadFilterType;
  q?: number;
  at?: number;
  dur: number;
  gain: number;
  attack?: number;
}

const tone = (src: OscillatorType, f: number, dur: number, gain: number, extra: Partial<Layer> = {}): Layer => ({
  src,
  f,
  dur,
  gain,
  ...extra,
});

const noise = (filter: BiquadFilterType, f: number, dur: number, gain: number, extra: Partial<Layer> = {}): Layer => ({
  src: 'noise',
  filter,
  f,
  dur,
  gain,
  ...extra,
});

const notes = (src: OscillatorType, freqs: number[], step: number, dur: number, gain: number): Layer[] =>
  freqs.map((f, i) => tone(src, f, dur, gain, { at: i * step }));

const crackle = (count: number): Layer[] =>
  Array.from({ length: count }, (_, i) =>
    noise('highpass', 2200 + ((i * 977) % 2600), 0.025, 0.25, { at: 0.08 + i * 0.047 }),
  );

export const SFX = {
  dribble: [tone('sine', 140, 0.11, 0.55, { to: 55 }), noise('lowpass', 500, 0.05, 0.2)],
  pass: [noise('bandpass', 500, 0.17, 0.35, { to: 2400, q: 1.4, attack: 0.05 })],
  catch: [noise('bandpass', 1500, 0.06, 0.55, { q: 0.9 }), tone('triangle', 190, 0.06, 0.25, { to: 110 })],
  release: [noise('highpass', 1800, 0.09, 0.14, { attack: 0.02 }), tone('sine', 420, 0.08, 0.12, { to: 620 })],
  swish: [
    noise('bandpass', 6200, 0.32, 0.5, { to: 1600, q: 1.1, attack: 0.03 }),
    noise('highpass', 4000, 0.2, 0.18, { at: 0.04 }),
  ],
  rim: [
    tone('square', 523, 0.28, 0.14),
    tone('sine', 787, 0.45, 0.22),
    tone('sine', 1244, 0.32, 0.16),
    tone('sine', 1863, 0.2, 0.1),
    noise('bandpass', 2800, 0.04, 0.3),
  ],
  backboard: [tone('triangle', 165, 0.2, 0.5, { to: 95 }), noise('lowpass', 900, 0.08, 0.35)],
  dunk: [
    tone('sine', 110, 0.42, 0.9, { to: 32 }),
    noise('lowpass', 1400, 0.25, 0.7, { to: 200 }),
    tone('square', 392, 0.3, 0.14, { at: 0.04 }),
    tone('sine', 611, 0.5, 0.2, { at: 0.04 }),
    tone('sine', 1033, 0.4, 0.14, { at: 0.08 }),
    tone('sine', 587, 0.3, 0.12, { at: 0.16 }),
  ],
  block: [noise('bandpass', 900, 0.12, 0.8, { to: 300, q: 0.7 }), tone('square', 220, 0.09, 0.25, { to: 70 })],
  steal: [noise('highpass', 2500, 0.07, 0.4), tone('square', 660, 0.09, 0.14, { to: 1320, at: 0.02 })],
  swipe: [noise('bandpass', 900, 0.1, 0.22, { to: 3000, q: 2, attack: 0.04 })],
  shove: [tone('sawtooth', 130, 0.16, 0.3, { to: 75 }), noise('lowpass', 700, 0.12, 0.55)],
  fall: [tone('sine', 90, 0.24, 0.7, { to: 36 }), noise('lowpass', 420, 0.2, 0.45)],
  jump: [tone('triangle', 190, 0.13, 0.14, { to: 430 })],
  land: [tone('sine', 100, 0.09, 0.3, { to: 55 }), noise('lowpass', 380, 0.07, 0.25)],
  whistle: [
    tone('square', 2350, 0.38, 0.11, { attack: 0.015 }),
    tone('square', 2430, 0.38, 0.11, { attack: 0.015 }),
    noise('bandpass', 2400, 0.36, 0.14, { q: 6 }),
  ],
  buzzer: [
    tone('sawtooth', 148, 1.1, 0.3, { attack: 0.01 }),
    tone('sawtooth', 153, 1.1, 0.3, { attack: 0.01 }),
    tone('square', 221, 1.1, 0.12, { attack: 0.01 }),
  ],
  shotClockWarn: [tone('square', 988, 0.09, 0.2)],
  turboEmpty: [tone('square', 260, 0.09, 0.16, { to: 180 }), tone('square', 180, 0.14, 0.16, { to: 90, at: 0.1 })],
  fireIgnite: [noise('bandpass', 250, 0.6, 0.7, { to: 3200, q: 0.8, attack: 0.18 }), ...crackle(8)],
  fireOut: [noise('highpass', 3000, 0.4, 0.22, { to: 600, attack: 0.02 })],
  cheer: [
    noise('bandpass', 900, 1.5, 0.55, { to: 1500, q: 0.6, attack: 0.28 }),
    noise('bandpass', 2100, 1.2, 0.25, { q: 1.2, attack: 0.4, at: 0.1 }),
  ],
  groan: [
    noise('bandpass', 620, 0.9, 0.35, { to: 260, q: 1.5, attack: 0.15 }),
    tone('triangle', 210, 0.7, 0.06, { to: 140, attack: 0.15 }),
  ],
  sting: notes('square', [659, 880, 1319], 0.06, 0.1, 0.13),
  oopCall: [tone('square', 700, 0.14, 0.11, { to: 1400 })],
  menuMove: [tone('square', 440, 0.045, 0.12)],
  menuConfirm: notes('square', [523, 784], 0.06, 0.09, 0.15),
  menuBack: notes('square', [392, 262], 0.06, 0.09, 0.15),
  tickUp: [tone('triangle', 880, 0.05, 0.25, { to: 1175 })],
  tickDown: [tone('triangle', 660, 0.05, 0.25, { to: 494 })],
  unlock: [...notes('square', [523, 659, 784, 1047, 1319], 0.085, 0.14, 0.14), tone('triangle', 1568, 0.5, 0.22, { at: 0.43 })],
  win: [
    ...notes('square', [392, 523, 659, 784, 659, 784], 0.11, 0.14, 0.14),
    tone('square', 1047, 0.6, 0.15, { at: 0.66 }),
    tone('triangle', 262, 0.6, 0.3, { at: 0.66 }),
  ],
  lose: [...notes('triangle', [392, 370, 349], 0.22, 0.24, 0.3), tone('triangle', 262, 0.7, 0.3, { at: 0.66, to: 233 })],
} satisfies Record<string, Layer[]>;

export type SfxName = keyof typeof SFX;
export const SFX_NAMES = Object.keys(SFX) as SfxName[];
