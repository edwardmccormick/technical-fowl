import type { AnimId } from '../../sim/types';
import type { Pose } from './rig';

type K = Partial<Pose>;
type Key = [number, K];

export const BASE_POSE: Pose = {
  lean: 4,
  head: 0,
  an: [8, 18],
  af: [-8, 18],
  ln: [8, 6],
  lf: [-8, 6],
  rot: 0,
  hipY: Number.NaN,
  dx: 0,
  dy: 0,
  flip: false,
  ball: 'none',
  bounce: 0,
  sy: 1,
  mouth: false,
};

function mk(k: K): Pose {
  return { ...BASE_POSE, ...k };
}

function l(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function l2(a: [number, number], b: [number, number], t: number): [number, number] {
  return [l(a[0], b[0], t), l(a[1], b[1], t)];
}

function lerpPose(a: Pose, b: Pose, t: number): Pose {
  return {
    lean: l(a.lean, b.lean, t),
    head: l(a.head, b.head, t),
    an: l2(a.an, b.an, t),
    af: l2(a.af, b.af, t),
    ln: l2(a.ln, b.ln, t),
    lf: l2(a.lf, b.lf, t),
    rot: l(a.rot, b.rot, t),
    hipY: Number.isNaN(a.hipY) || Number.isNaN(b.hipY) ? a.hipY : l(a.hipY, b.hipY, t),
    dx: l(a.dx, b.dx, t),
    dy: l(a.dy, b.dy, t),
    flip: a.flip,
    ball: a.ball,
    bounce: l(a.bounce, b.bounce, t),
    sy: l(a.sy, b.sy, t),
    mouth: a.mouth,
  };
}

function track(keys: Key[], loop: boolean, common: K = {}): (p: number) => Pose {
  const ks = keys.map(([t, k]) => [t, mk({ ...common, ...k })] as [number, Pose]);
  if (loop) ks.push([1, ks[0][1]]);
  return (p) => {
    if (p <= ks[0][0]) return ks[0][1];
    for (let i = 0; i < ks.length - 1; i++) {
      const [t0, a] = ks[i];
      const [t1, b] = ks[i + 1];
      if (p < t1) return lerpPose(a, b, (p - t0) / (t1 - t0));
    }
    return ks[ks.length - 1][1];
  };
}

export interface AnimDef {
  loop: boolean;
  /** Loop length in seconds, or the default length of a one-shot if the request gives no duration. */
  len: number;
  frames: number;
  at(p: number, variant: number): Pose;
}

function def(loop: boolean, len: number, frames: number, keys: Key[], common: K = {}): AnimDef {
  const f = track(keys, loop, common);
  return { loop, len, frames, at: (p) => f(p) };
}

const RUN_LEG: [number, number][] = [
  [38, 12], [22, 30], [2, 22], [-22, 10], [-36, 32], [-16, 88], [26, 98], [46, 56],
];
const RUN_ARM: [number, number][] = [
  [-42, 60], [-32, 70], [-6, 80], [26, 86], [46, 92], [36, 86], [6, 80], [-26, 70],
];
const RUN_LIFT = [1.5, 0, 0, 0, 1.5, 0, 0, 0];
const DRIBBLE_ARM: [number, number][] = [
  [36, 56], [30, 44], [22, 30], [18, 22], [18, 22], [22, 30], [28, 44], [34, 54],
];

function bounceAt(p: number): number {
  return 1 - Math.abs(1 - 2 * p) ** 1.25;
}

function runCycle(amp: number, lean: number, dribble: boolean): (p: number) => Pose {
  const keys: Key[] = [];
  const sc = (v: [number, number]): [number, number] => [v[0] * amp, v[1] * (0.6 + 0.4 * amp)];
  const back = (v: [number, number]): [number, number] => [v[0] * 0.8 - 22, v[1]];
  for (let i = 0; i < 8; i++) {
    keys.push([
      i / 8,
      {
        lean,
        ln: sc(RUN_LEG[i]),
        lf: sc(RUN_LEG[(i + 4) % 8]),
        an: dribble ? DRIBBLE_ARM[i] : back(sc(RUN_ARM[(i + 4) % 8])),
        af: sc(RUN_ARM[i]),
        dy: RUN_LIFT[i] * amp,
        ball: dribble ? 'dribble' : 'none',
        bounce: dribble ? bounceAt(i / 8) : 0,
      },
    ]);
  }
  return track(keys, true);
}

function cycle(len: number, f: (p: number) => Pose): AnimDef {
  return { loop: true, len, frames: 8, at: (p) => f(p) };
}

function jumper(lean: number, air: K): AnimDef {
  return def(false, 0.8, 8, [
    [0, { lean: 10 + lean * 0.3, an: [35, 95], af: [45, 95], ln: [32, 62], lf: [8, 50] }],
    [0.22, { lean: 2 + lean * 0.6, an: [85, 95], af: [95, 90], ln: [6, 8], lf: [-6, 10] }],
    [0.42, { lean: -4 + lean, an: [140, 56], af: [148, 48], ...air }],
    [0.58, { lean: -2 + lean, an: [160, 6], af: [140, 40], ...air }],
    [0.8, { lean: lean * 0.8, an: [154, -40], af: [96, 40], ...air }],
    [1, { lean: 4 + lean * 0.4, an: [128, -20], af: [50, 40], ln: [12, 22], lf: [-10, 24] }],
  ], { ball: 'both' });
}

const TAKEOFF: K = { lean: 14, an: [30, 80], af: [40, 80], ln: [42, 60], lf: [-22, 25] };
const SLAM_LEGS_A: K = { ln: [-8, 72], lf: [-32, 98] };
const SLAM_LEGS_B: K = { ln: [34, 84], lf: [4, 104] };
const SLAM1_A: K = { lean: 16, an: [172, -50], af: [-36, 44], ...SLAM_LEGS_A, sy: 1.14, mouth: true, ball: 'n' };
const SLAM1_B: K = { lean: 26, an: [170, -58], af: [-50, 30], ...SLAM_LEGS_B, sy: 0.92, mouth: true, ball: 'n' };
const SLAM2_A: K = { lean: 16, an: [170, -50], af: [178, -52], ...SLAM_LEGS_A, sy: 1.14, mouth: true };
const SLAM2_B: K = { lean: 26, an: [168, -58], af: [176, -60], ...SLAM_LEGS_B, sy: 0.92, mouth: true };
const T_SLAM = 0.87;

const DUNKS: Key[][] = [
  // oneHand
  [
    [0, TAKEOFF],
    [0.22, { lean: 0, an: [150, 30], af: [30, 50], ln: [52, 82], lf: [-10, 40], ball: 'n' }],
    [0.5, { lean: -16, an: [192, 52], af: [60, 40], ln: [62, 96], lf: [10, 72], ball: 'n' }],
    [0.76, { lean: -6, an: [184, 10], af: [20, 40], ln: [16, 70], lf: [-14, 64], ball: 'n' }],
    [T_SLAM, SLAM1_A],
    [1, SLAM1_B],
  ],
  // twoHand
  [
    [0, TAKEOFF],
    [0.22, { lean: 0, an: [140, 50], af: [146, 50], ln: [50, 80], lf: [-10, 40] }],
    [0.5, { lean: -20, an: [188, 58], af: [194, 56], ln: [10, 104], lf: [-14, 98] }],
    [0.76, { lean: -6, an: [182, 8], af: [188, 6], ln: [20, 80], lf: [-8, 70] }],
    [T_SLAM, SLAM2_A],
    [1, SLAM2_B],
  ],
  // tomahawk
  [
    [0, TAKEOFF],
    [0.2, { lean: -6, an: [140, 60], af: [40, 60], ln: [30, 70], lf: [-20, 50], ball: 'n' }],
    [0.45, { lean: -32, an: [222, 82], af: [80, 30], ln: [-16, 102], lf: [-38, 90], ball: 'n' }],
    [0.62, { lean: -34, an: [228, 70], af: [86, 24], ln: [-20, 106], lf: [-42, 94], ball: 'n' }],
    [0.76, { lean: -10, an: [196, 24], af: [40, 40], ln: [6, 76], lf: [-22, 66], ball: 'n' }],
    [T_SLAM, SLAM1_A],
    [1, SLAM1_B],
  ],
  // windmill
  [
    [0, TAKEOFF],
    [0.14, { lean: 2, an: [64, 8], af: [30, 50], ln: [50, 62], lf: [-30, 60], ball: 'n' }],
    [0.28, { lean: 0, an: [0, 4], af: [50, 40], ln: [54, 66], lf: [-34, 64], ball: 'n' }],
    [0.42, { lean: -6, an: [-66, 4], af: [64, 34], ln: [56, 70], lf: [-36, 70], ball: 'n' }],
    [0.56, { lean: -12, an: [-128, 4], af: [74, 28], ln: [56, 72], lf: [-36, 72], ball: 'n' }],
    [0.72, { lean: -8, an: [-190, 4], af: [40, 40], ln: [30, 70], lf: [-24, 66], ball: 'n' }],
    [T_SLAM, { ...SLAM1_A, an: [-188, -50] }],
    [1, { ...SLAM1_B, an: [-190, -58] }],
  ],
  // spin360
  [
    [0, TAKEOFF],
    [0.2, { lean: 6, an: [40, 100], af: [50, 100], ln: [50, 84], lf: [10, 70] }],
    [0.3, { lean: 4, an: [50, 110], af: [60, 105], ln: [20, 80], lf: [56, 90], flip: true }],
    [0.5, { lean: -6, an: [150, 60], af: [156, 56], ln: [10, 70], lf: [50, 96], flip: true }],
    [0.62, { lean: -12, an: [184, 50], af: [190, 48], ln: [54, 90], lf: [14, 74] }],
    [0.76, { lean: -6, an: [182, 8], af: [188, 6], ln: [20, 80], lf: [-8, 70] }],
    [T_SLAM, SLAM2_A],
    [1, SLAM2_B],
  ],
  // frontFlip
  [
    [0, TAKEOFF],
    [0.14, { lean: 20, rot: 0, an: [50, 100], af: [56, 100], ln: [80, 110], lf: [60, 100] }],
    [0.66, { lean: 24, rot: 360, an: [56, 104], af: [62, 104], ln: [100, 130], lf: [86, 122] }],
    [0.76, { lean: -6, rot: 360, an: [182, 10], af: [188, 8], ln: [20, 76], lf: [-8, 66] }],
    [T_SLAM, { ...SLAM2_A, rot: 360 }],
    [1, { ...SLAM2_B, rot: 360 }],
  ],
  // cannonball
  [
    [0, TAKEOFF],
    [0.18, { lean: 30, an: [62, 70], af: [68, 70], ln: [108, 140], lf: [100, 132] }],
    [0.5, { lean: 42, an: [58, 84], af: [64, 84], ln: [128, 162], lf: [120, 154], sy: 0.9 }],
    [0.6, { lean: 40, an: [58, 84], af: [64, 84], ln: [128, 162], lf: [120, 154], sy: 0.9 }],
    [0.74, { lean: -14, an: [186, 6], af: [192, 4], ln: [-20, 12], lf: [-38, 28], sy: 1.18 }],
    [T_SLAM, SLAM2_A],
    [1, SLAM2_B],
  ],
  // superman
  [
    [0, TAKEOFF],
    [0.18, { lean: 6, rot: 50, head: -45, an: [150, 20], af: [156, 20], ln: [10, 20], lf: [-6, 30] }],
    [0.36, { lean: 0, rot: 88, head: -88, an: [180, 0], af: [174, 4], ln: [-4, 4], lf: [6, 12], sy: 1.08 }],
    [0.64, { lean: -4, rot: 90, head: -90, an: [182, 0], af: [176, 4], ln: [-8, 2], lf: [4, 16], sy: 1.1 }],
    [0.76, { lean: 4, rot: 44, head: -44, an: [178, -10], af: [184, -12], ln: [0, 40], lf: [-20, 50] }],
    [T_SLAM, SLAM2_A],
    [1, SLAM2_B],
  ],
];

const DUNK_TRACKS = DUNKS.map((keys) => track(keys, false, { hipY: 1, ball: 'both' }));

const STAND_LEGS: K = { ln: [10, 8], lf: [-10, 10] };
const CELEBRATE = [
  track([
    [0, { lean: -4, an: [120, 76], af: [-20, 60], ln: [10, 10], lf: [-10, 12] }],
    [0.5, { lean: -8, an: [166, 10], af: [-32, 84], ln: [14, 26], lf: [-14, 28], dy: 4 }],
  ], true),
  track([
    [0, { lean: -2, an: [100, 100], af: [106, 100], ln: [16, 14], lf: [-16, 16] }],
    [0.5, { lean: -10, an: [150, 40], af: [156, 40], ln: [20, 30], lf: [-20, 30], dy: 5 }],
  ], true),
];

export const ANIMS: Record<AnimId, AnimDef> = {
  stand: def(true, 0.9, 4, [
    [0, { lean: 3, an: [-26, 26], af: [-4, 18], ln: [10, 6], lf: [-10, 8] }],
    [0.5, { lean: 5, an: [-24, 34], af: [-2, 24], ln: [13, 14], lf: [-12, 16] }],
  ]),
  defend: def(true, 0.5, 4, [
    [0, { lean: 16, an: [70, 40], af: [-46, -30], ln: [38, 55], lf: [-28, 35] }],
    [0.5, { lean: 20, an: [62, 56], af: [-52, -18], ln: [43, 68], lf: [-32, 46] }],
  ]),
  run: cycle(0.5, runCycle(1, 12, false)),
  runTurbo: cycle(0.38, runCycle(1.22, 24, false)),
  dribbleStand: def(true, 0.6, 6, [
    [0, { an: [36, 56], bounce: 0 }],
    [0.25, { an: [24, 32], bounce: bounceAt(0.25) }],
    [0.5, { an: [18, 22], bounce: 1 }],
    [0.75, { an: [28, 44], bounce: bounceAt(0.75) }],
  ], { lean: 14, af: [62, 48], ln: [30, 42], lf: [-22, 28], ball: 'dribble' }),
  dribbleRun: cycle(0.5, runCycle(1, 14, true)),
  dribbleTurbo: cycle(0.38, runCycle(1.22, 26, true)),
  jumpShot: jumper(0, { ln: [4, 6], lf: [-8, 16] }),
  fadeaway: jumper(-24, { ln: [34, 24], lf: [14, 36] }),
  leaner: jumper(22, { ln: [-12, 26], lf: [-30, 44] }),
  hook: def(false, 0.7, 8, [
    [0, { lean: 8, an: [14, 30], af: [70, 50], ln: [30, 50], lf: [-12, 30] }],
    [0.3, { lean: 0, an: [-70, 14], af: [76, 44], ln: [56, 76], lf: [-4, 8] }],
    [0.55, { lean: -6, an: [-140, 8], af: [80, 40], ln: [62, 84], lf: [0, 4] }],
    [0.75, { lean: -8, an: [-192, 0], af: [70, 46], ln: [58, 80], lf: [0, 6] }],
    [1, { lean: -2, an: [-226, -24], af: [50, 50], ln: [30, 40], lf: [-6, 14] }],
  ], { ball: 'n' }),
  layup: def(false, 0.7, 8, [
    [0, { lean: 14, an: [30, 80], af: [40, 80], ln: [46, 50], lf: [-26, 20], ball: 'both' }],
    [0.3, { lean: 6, an: [100, 60], af: [60, 70], ln: [76, 96], lf: [-6, 5] }],
    [0.6, { lean: 2, an: [166, 8], af: [40, 60], ln: [72, 100], lf: [-8, 4] }],
    [0.8, { lean: 2, an: [152, -32], af: [30, 60], ln: [56, 80], lf: [-8, 8] }],
    [1, { lean: 4, an: [90, 20], af: [20, 40], ln: [26, 30], lf: [-10, 16] }],
  ], { ball: 'n' }),
  dunk: {
    loop: false,
    len: 0.9,
    frames: 10,
    at: (p, variant) => DUNK_TRACKS[((Math.round(variant) % DUNK_TRACKS.length) + DUNK_TRACKS.length) % DUNK_TRACKS.length](p),
  },
  oopReach: def(false, 0.6, 6, [
    [0, { lean: 10, an: [40, 60], af: [50, 60], ln: [36, 56], lf: [-16, 26] }],
    [0.4, { lean: -8, an: [186, 10], af: [166, 14], ln: [10, 30], lf: [-20, 46] }],
    [1, { lean: -13, an: [198, 4], af: [176, 10], ln: [16, 42], lf: [-26, 58] }],
  ], { ball: 'both' }),
  pass: def(false, 0.3, 6, [
    [0, { lean: 4, an: [25, 115], af: [35, 115], ln: [10, 10], lf: [-10, 10] }],
    [0.5, { lean: 16, an: [82, 6], af: [88, 6], ln: [40, 36], lf: [-28, 8] }],
    [1, { lean: 12, an: [76, -12], af: [82, -12], ln: [38, 32], lf: [-26, 8] }],
  ], { ball: 'both' }),
  passOverhead: def(false, 0.35, 6, [
    [0, { lean: -8, an: [170, 52], af: [176, 50], ln: [8, 8], lf: [-10, 10] }],
    [0.5, { lean: 10, an: [142, 4], af: [148, 4], ln: [30, 26], lf: [-22, 8] }],
    [1, { lean: 14, an: [104, -12], af: [110, -12], ln: [32, 26], lf: [-22, 8] }],
  ], { ball: 'both' }),
  catch: def(false, 0.25, 4, [
    [0, { lean: 6, an: [128, 14], af: [136, 12], ln: [16, 16], lf: [-12, 14] }],
    [1, { lean: 4, an: [30, 100], af: [38, 100], ln: [12, 12], lf: [-10, 12] }],
  ], { ball: 'both' }),
  pumpFake: def(false, 0.4, 6, [
    [0, { lean: 10, an: [35, 95], af: [45, 95], ln: [30, 56], lf: [8, 46] }],
    [0.5, { lean: -3, an: [122, 70], af: [132, 60], ln: [12, 18], lf: [-8, 22] }],
    [1, { lean: 8, an: [40, 95], af: [50, 95], ln: [28, 50], lf: [8, 42] }],
  ], { ball: 'both' }),
  spin: def(false, 0.4, 6, [
    [0, { lean: 14, an: [20, 90], af: [30, 90], ln: [32, 42], lf: [-20, 30] }],
    [0.25, { lean: 10, an: [10, 100], af: [24, 96], ln: [10, 26], lf: [-6, 36], flip: true }],
    [0.6, { lean: 12, an: [16, 96], af: [30, 90], ln: [-20, 30], lf: [30, 42], flip: true }],
    [0.8, { lean: 16, an: [24, 90], af: [34, 86], ln: [36, 46], lf: [-26, 20] }],
    [1, { lean: 12, an: [22, 80], af: [30, 80], ln: [26, 34], lf: [-20, 22] }],
  ], { ball: 'n' }),
  steal: def(false, 0.35, 6, [
    [0, { lean: 20, an: [-10, 40], af: [30, 50], ln: [36, 46], lf: [-20, 26] }],
    [0.4, { lean: 38, an: [60, 6], af: [-30, 40], ln: [58, 62], lf: [-38, 12] }],
    [0.7, { lean: 40, an: [98, 10], af: [-40, 30], ln: [60, 64], lf: [-40, 12] }],
    [1, { lean: 24, an: [50, 50], af: [-10, 40], ln: [44, 50], lf: [-26, 20] }],
  ]),
  shove: def(false, 0.35, 6, [
    [0, { lean: 10, an: [30, 110], af: [36, 110], ln: [26, 36], lf: [-16, 20] }],
    [0.45, { lean: 24, an: [86, 4], af: [92, 4], ln: [46, 46], lf: [-36, 10] }],
    [0.75, { lean: 26, an: [88, 0], af: [94, 0], ln: [48, 48], lf: [-38, 10] }],
    [1, { lean: 12, an: [50, 60], af: [56, 60], ln: [26, 30], lf: [-16, 16] }],
  ]),
  blockJump: def(false, 0.6, 6, [
    [0, { lean: 12, an: [20, 40], af: [-20, 40], ln: [36, 62], lf: [-10, 46] }],
    [0.35, { lean: 0, an: [177, 3], af: [40, 50], ln: [4, 4], lf: [-6, 10] }],
    [0.7, { lean: 2, an: [168, -14], af: [30, 50], ln: [6, 8], lf: [-8, 16] }],
    [1, { lean: 6, an: [110, 10], af: [20, 40], ln: [12, 20], lf: [-8, 22] }],
  ]),
  stagger: def(false, 0.5, 6, [
    [0, { lean: -8, an: [60, 30], af: [-30, 20], ln: [20, 16], lf: [-16, 20] }],
    [0.35, { lean: -24, an: [130, 20], af: [-70, -10], ln: [42, 10], lf: [-10, 40] }],
    [0.7, { lean: -18, an: [100, 40], af: [-40, 10], ln: [10, 30], lf: [-26, 10] }],
    [1, { lean: -4, an: [40, 30], af: [-10, 30], ln: [12, 14], lf: [-12, 14] }],
  ]),
  fall: def(false, 0.5, 6, [
    [0, { lean: -20, an: [110, 20], af: [-50, 0], ln: [30, 20], lf: [-5, 35] }],
    [0.4, { rot: -50, lean: -10, an: [150, 10], af: [120, 20], ln: [62, 40], lf: [40, 60] }],
    [0.75, { rot: -90, lean: 0, an: [110, 30], af: [196, -6], ln: [40, 46], lf: [14, 16] }],
    [1, { rot: -90, lean: 0, an: [24, 20], af: [198, -8], ln: [10, 10], lf: [0, 4] }],
  ]),
  getUp: def(false, 0.7, 8, [
    [0, { rot: -90, lean: 0, an: [24, 20], af: [198, -8], ln: [10, 10], lf: [0, 4] }],
    [0.3, { rot: -55, lean: 30, an: [-24, 10], af: [40, 40], ln: [62, 92], lf: [40, 70] }],
    [0.6, { rot: -10, lean: 36, an: [20, 20], af: [40, 30], ln: [72, 112], lf: [50, 100] }],
    [0.85, { lean: 20, an: [20, 30], af: [0, 30], ln: [40, 60], lf: [-10, 40] }],
    [1, { lean: 4, ...STAND_LEGS }],
  ]),
  hang: def(true, 0.9, 6, [
    [0, { lean: 7, ln: [26, 30], lf: [10, 42] }],
    [0.5, { lean: -7, ln: [-20, 26], lf: [-32, 46] }],
  ], { hipY: 1, an: [170, 6], af: [186, -4] }),
  land: def(false, 0.3, 5, [
    [0, { lean: 22, an: [40, 30], af: [-20, 40], ln: [50, 96], lf: [20, 86] }],
    [0.4, { lean: 26, an: [50, 30], af: [-10, 40], ln: [56, 106], lf: [26, 96] }],
    [1, { lean: 5, an: [8, 22], af: [-8, 24], ...STAND_LEGS }],
  ]),
  holdBall: def(true, 1, 4, [
    [0, { lean: 5, an: [25, 95], af: [35, 95], ...STAND_LEGS }],
    [0.5, { lean: 7, an: [28, 102], af: [38, 100], ln: [13, 14], lf: [-12, 16] }],
  ], { ball: 'both' }),
  celebrate: {
    loop: true,
    len: 0.8,
    frames: 6,
    at: (p, variant) => CELEBRATE[Math.abs(Math.round(variant)) % CELEBRATE.length](p),
  },
  dejected: def(true, 1.4, 4, [
    [0, { lean: 14, an: [128, 104], af: [136, 100], ln: [6, 6], lf: [-8, 8] }],
    [0.5, { lean: 19, an: [124, 110], af: [132, 106], ln: [8, 12], lf: [-8, 14] }],
  ]),
};

/** With the ball, these animations show their ball-handling twin. */
export const WITH_BALL: Partial<Record<AnimId, AnimId>> = {
  stand: 'holdBall',
  defend: 'dribbleStand',
  run: 'dribbleRun',
  runTurbo: 'dribbleTurbo',
};

export function frameOf(d: AnimDef, t: number, dur: number): { index: number; p: number } {
  if (d.loop) {
    const u = (((t / d.len) % 1) + 1) % 1;
    const index = Math.min(d.frames - 1, Math.floor(u * d.frames));
    return { index, p: index / d.frames };
  }
  const len = dur > 0 ? dur : d.len;
  const u = Math.max(0, Math.min(1, t / len));
  const index = Math.min(d.frames - 1, Math.floor(u * d.frames));
  return { index, p: index / (d.frames - 1) };
}
