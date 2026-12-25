export const newSeed = (): number => (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) & 0x7fffffff;

/** Always differs from the input. */
export const nextSeed = (seed: number): number => (seed + 0x3c6ef35f) & 0x7fffffff;
