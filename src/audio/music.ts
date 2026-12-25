export type MusicId = 'title' | 'game' | 'victory';

export interface MusicVoice {
  wave: 'square' | 'triangle' | 'noise';
  gain: number;
  /**
   * One token per sixteenth step. A note ("C4", "F#3") starts a note, "-" holds it, "." rests.
   * Noise voices use "k" (kick), "s" (snare) and "h" (hat).
   */
  pattern: string;
}

export interface MusicTrack {
  bpm: number;
  loop: boolean;
  voices: MusicVoice[];
}

export const MUSIC: Record<MusicId, MusicTrack> = {
  title: {
    bpm: 132,
    loop: true,
    voices: [
      {
        wave: 'square',
        gain: 0.11,
        pattern: `
          E4 - G4 . A4 - - . C5 - B4 A4 G4 - E4 .
          D4 - F4 . G4 - - . B4 - A4 G4 E4 - - .
          E4 - G4 . A4 - - . C5 - D5 C5 E5 - D5 .
          C5 - A4 . G4 - E4 . A4 - - - - - . .`,
      },
      {
        wave: 'triangle',
        gain: 0.28,
        pattern: `
          A2 . A2 . A3 . A2 . F2 . F2 . F3 . F2 .
          G2 . G2 . G3 . G2 . E2 . E2 . E3 . E2 .
          A2 . A2 . A3 . A2 . F2 . F2 . F3 . F2 .
          G2 . G2 . G3 . E3 . A2 . A2 . E2 . G2 .`,
      },
      { wave: 'noise', gain: 0.16, pattern: 'k . h . s . h . k . k . s . h h' },
    ],
  },
  game: {
    bpm: 104,
    loop: true,
    voices: [
      {
        wave: 'triangle',
        gain: 0.22,
        pattern: `
          D2 . . D2 . . F2 . . . G2 . A2 . . .
          D2 . . D2 . . F2 . . . C3 . A2 . G2 .`,
      },
      {
        wave: 'square',
        gain: 0.035,
        pattern: `
          . . . . A3 . . . . . . . F3 . . .
          . . . . C4 . . . . . . . . . A3 .`,
      },
      { wave: 'noise', gain: 0.07, pattern: 'k . h . s . h . k h . k s . h .' },
    ],
  },
  victory: {
    bpm: 140,
    loop: false,
    voices: [
      { wave: 'square', gain: 0.13, pattern: 'G4 . G4 G4 C5 - E5 - D5 - E5 F5 G5 - - - - - - -' },
      { wave: 'triangle', gain: 0.28, pattern: 'C3 - - - G2 - - - F2 - G2 - C3 - - - - - - -' },
      { wave: 'noise', gain: 0.15, pattern: 'k . s s k . s . k . s s k . . . . . . .' },
    ],
  },
};

const SEMITONES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function noteFrequency(token: string): number | null {
  const match = /^([A-G])(#?)(\d)$/.exec(token);
  if (!match) return null;
  const midi = 12 * (Number(match[3]) + 1) + SEMITONES[match[1]] + (match[2] ? 1 : 0);
  return 440 * 2 ** ((midi - 69) / 12);
}

export function parsePattern(pattern: string): string[] {
  return pattern.trim().split(/\s+/);
}
