export type Ramp = readonly [number, number, number, number];
export type Paint = number | Ramp;
export type Rgb = readonly [number, number, number];

export function rgb(r: number, g: number, b: number): number {
  return ((255 << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;
}

export function parseHex(hex: string): Rgb {
  let h = hex.trim().replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = Number.parseInt(h, 16);
  if (!Number.isFinite(n) || h.length !== 6) return [200, 60, 200];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function col(hex: string): number {
  const [r, g, b] = parseHex(hex);
  return rgb(r, g, b);
}

export function unpack(c: number): Rgb {
  return [c & 255, (c >> 8) & 255, (c >> 16) & 255];
}

export function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

export function mix(a: number, b: number, t: number): number {
  const m = mixRgb(unpack(a), unpack(b), t);
  return rgb(m[0], m[1], m[2]);
}

export function luma(c: Rgb): number {
  return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
}

export const SHADE = {
  hiTint: [255, 246, 214] as Rgb,
  shTint: [34, 18, 66] as Rgb,
  deepTint: [16, 8, 36] as Rgb,
  hi: 0.36,
  sh: 0.36,
  deep: 0.62,
  farShift: 0.55,
};

export const OUTLINE = col('#17121f');
export const INK = col('#17121f');
export const WHITE = col('#ffffff');

function pack(c: Rgb): number {
  return rgb(c[0], c[1], c[2]);
}

export function ramp(hex: string): Ramp {
  const base = parseHex(hex);
  const dark = luma(base) < 60;
  return [
    pack(mixRgb(base, dark ? [150, 150, 190] : SHADE.hiTint, dark ? 0.3 : SHADE.hi)),
    pack(base),
    pack(mixRgb(base, SHADE.shTint, SHADE.sh)),
    pack(mixRgb(base, SHADE.deepTint, SHADE.deep)),
  ];
}

export const PLUMAGE_TINTS: readonly (readonly [Rgb, number] | null)[] = [
  null,
  [[26, 24, 70], 0.34],
  [[255, 255, 255], 0.42],
  [[255, 84, 140], 0.34],
  [[40, 208, 176], 0.34],
  [[242, 190, 44], 0.4],
];

/** Plumage variant: tone 0 is the natural color, 1..5 are tints. */
export function tintHex(hex: string, tone: number, strength = 1): Rgb {
  const base = parseHex(hex);
  const t = PLUMAGE_TINTS[Math.max(0, Math.min(PLUMAGE_TINTS.length - 1, Math.round(tone) || 0))];
  return t ? mixRgb(base, t[0], t[1] * strength) : base;
}

function rampOf(base: Rgb): Ramp {
  const dark = luma(base) < 60;
  return [
    pack(mixRgb(base, dark ? [150, 150, 190] : SHADE.hiTint, dark ? 0.3 : SHADE.hi)),
    pack(base),
    pack(mixRgb(base, SHADE.shTint, SHADE.sh)),
    pack(mixRgb(base, SHADE.deepTint, SHADE.deep)),
  ];
}

export function featherRamp(hex: string, tone: number, strength = 1): Ramp {
  return rampOf(tintHex(hex, tone, strength));
}

export function farRamp(r: Ramp): Ramp {
  const t = SHADE.farShift;
  return [mix(r[0], r[1], t + 0.2), mix(r[1], r[2], t), mix(r[2], r[3], t), r[3]];
}

export function darker(r: Ramp): Ramp {
  return [r[1], r[2], r[3], r[3]];
}
