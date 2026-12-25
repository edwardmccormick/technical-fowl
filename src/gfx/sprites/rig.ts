import type { AthleteLook } from './api';
import { OUTLINE, col, darker, farRamp, featherRamp, luma, mix, parseHex, ramp, type Ramp } from './color';
import { Grid } from './grid';
import type { SpeciesBody, TeamRamps } from './heads';

export type BallMode = 'none' | 'n' | 'f' | 'both' | 'dribble';

/**
 * Angles in degrees. Limb angles are absolute: 0 points down, 90 forward, 180 up. The second value
 * of an arm bends the forearm forward; the second value of a leg bends the shin backward.
 */
export interface Pose {
  lean: number;
  head: number;
  an: [number, number];
  af: [number, number];
  ln: [number, number];
  lf: [number, number];
  /** Whole-body rotation, positive tumbles forward. */
  rot: number;
  /** Pelvis height as a fraction of the standing hip height. NaN puts the lowest point on the floor. */
  hipY: number;
  dx: number;
  dy: number;
  /** Mirror the figure: the back-turned half of spins. */
  flip: boolean;
  ball: BallMode;
  bounce: number;
  /** Stretch (above 1) or squash (below 1) of the body lengths. */
  sy: number;
  /** Open beak. */
  mouth: boolean;
}

export const BODY = {
  baseHeight: 42,
  perHeight: 1.3,
  thigh: 0.245,
  shin: 0.235,
  torso: 0.36,
  neck: 0.05,
  upperArm: 0.235,
  forearm: 0.235,
  thighR: [3.0, 0.17],
  shankR: [1.15, 0.05],
  armR: [2.4, 0.13],
  elbowR: [2.2, 0.1],
  wristR: [1.8, 0.07],
  chestR: [6.2, 0.3],
  waistR: [5.3, 0.32],
  neckR: [2.5, 0.08],
  longNeckR: 2.0,
  toeLen: 6.2,
  toeR: 1,
  toeSplay: 26,
  ankleUp: 1.6,
  shoeUp: 4.6,
  shoeLen: 6.4,
  shoeScale: 1,
  sockSplit: 0.42,
  shortShorts: 0.5,
  handR: 2.3,
  fingerLen: 4.6,
  fingerSplay: 30,
  wingFeather: 5,
  shrug: 4,
  headTall: 17,
  raiseClear: 5,
  minStretch: 1.22,
  maxStretch: 2.6,
  shoulderBack: 2.6,
  neckDodge: [8, 1.5],
  headRotStep: 15,
  shortsCover: 0.8,
  shortsFlare: 1.5,
  headScale: 1,
  bigHeadScale: 1.55,
  tinyHeadKeep: 0.6,
  numberMaxTilt: 32,
  ballR: 5,
  tailLen: 7.5,
  fanLen: 25,
};

export interface Dims {
  k: number;
  thigh: number;
  shin: number;
  torso: number;
  neck: number;
  neckCurve: number;
  upperArm: number;
  forearm: number;
  thighR: number;
  shankR: number;
  armR: number;
  elbowR: number;
  wristR: number;
  chestR: number;
  waistR: number;
  neckR: number;
  toeLen: number;
  headScale: number;
  standHip: number;
  ankleUp: number;
  sp: SpeciesBody;
}

export function makeDims(height: number, weight: number, bigHead: boolean, bodyScale: number, sp: SpeciesBody): Dims {
  const hgt = Math.max(0, Math.min(10, height));
  const w = Math.max(0, Math.min(10, weight));
  const k = bodyScale;
  const B = (BODY.baseHeight + BODY.perHeight * hgt) * k;
  const r = (v: number[], m = 1) => Math.max(1, (v[0] + v[1] * w) * k * m);
  const keep = 1 - (1 - k) * (1 - BODY.tinyHeadKeep);
  const d: Dims = {
    k,
    thigh: B * BODY.thigh * (1 + (sp.legLen - 1) * 0.5),
    shin: B * BODY.shin * sp.legLen ** 1.25,
    torso: B * BODY.torso * (1 - (sp.legLen - 1) * 0.22),
    neck: B * BODY.neck + sp.neck * k,
    neckCurve: sp.curve,
    upperArm: B * BODY.upperArm,
    forearm: B * BODY.forearm,
    thighR: r(BODY.thighR, Math.sqrt(sp.round)),
    shankR: r(BODY.shankR, sp.legThick),
    armR: r(BODY.armR),
    elbowR: r(BODY.elbowR),
    wristR: r(BODY.wristR),
    chestR: r(BODY.chestR, sp.round * sp.chest),
    waistR: r(BODY.waistR, sp.round * sp.pear),
    neckR: sp.neck >= 7 ? BODY.longNeckR * k : r(BODY.neckR),
    toeLen: Math.max(3, BODY.toeLen * k * sp.foot),
    headScale: (bigHead ? BODY.bigHeadScale : BODY.headScale) * keep * sp.headK,
    standHip: 0,
    ankleUp: 0,
    sp,
  };
  d.ankleUp = (sp.feet === 'sneaker' ? BODY.shoeUp : BODY.ankleUp) * k;
  d.standHip = d.thigh + d.shin + d.ankleUp;
  return d;
}

export interface Pt {
  x: number;
  y: number;
}

export interface Skel {
  pelvis: Pt;
  waist: Pt;
  chestC: Pt;
  shoulders: Pt;
  collar: Pt;
  neck: Pt;
  shN: Pt;
  shF: Pt;
  elN: Pt;
  elF: Pt;
  haN: Pt;
  haF: Pt;
  hipN: Pt;
  hipF: Pt;
  knN: Pt;
  knF: Pt;
  anN: Pt;
  anF: Pt;
  toeN: Pt;
  toeF: Pt;
  headRot: number;
  raiseN: number;
  raiseF: number;
  /** Body tilt in degrees: lean plus rotation. */
  tilt: number;
  ball: { x: number; y: number; behind: boolean };
}

const RAD = Math.PI / 180;

function dir(deg: number, len: number): Pt {
  return { x: Math.sin(deg * RAD) * len, y: -Math.cos(deg * RAD) * len };
}

function add(a: Pt, b: Pt): Pt {
  return { x: a.x + b.x, y: a.y + b.y };
}

/** Joint positions relative to the anchor, y down. */
export function solve(p: Pose, d: Dims): Skel {
  const k = d.k;
  const spine = (len: number): Pt => ({ x: Math.sin(p.lean * RAD) * len * p.sy, y: Math.cos(p.lean * RAD) * len * p.sy });
  const pelvis: Pt = { x: 0, y: 0 };
  const waist = spine(2.6 * k);
  const chestC = spine(d.torso - d.chestR + 1.2 * k);
  const shoulders = spine(d.torso - d.armR * 0.6);
  const collar = spine(d.torso - 0.5 * k);
  const raise = (a: number) => Math.max(0, -Math.cos(a * RAD));
  const rN = raise(p.an[0]);
  const rF = raise(p.af[0]);
  const na = p.lean * 0.45 + rN * (BODY.neckDodge[0] + d.sp.neck * BODY.neckDodge[1]);
  const neck = add(collar, { x: Math.sin(na * RAD) * (d.neck + 1.5 * k) + (0.6 + rN * 1.6) * k, y: Math.cos(na * RAD) * (d.neck + 1.5 * k) });
  const need = d.neck + 1.5 * k + BODY.headTall * d.headScale + BODY.raiseClear * k;
  const full = Math.max(BODY.minStretch, Math.min(BODY.maxStretch, need / (d.upperArm + d.forearm)));
  const stretch = (r: number) => (1 + (full - 1) * r ** 1.4) * p.sy;
  const shN = add(shoulders, { x: (-2.6 - rN * BODY.shoulderBack) * k, y: rN * BODY.shrug * k });
  const shF = add(shoulders, { x: 2.2 * k, y: (0.5 + rF * BODY.shrug) * k });
  const hipN = add(pelvis, { x: -0.9 * k, y: 0 });
  const hipF = add(pelvis, { x: 1.5 * k, y: 0.4 * k });
  const arm = (sh: Pt, a: [number, number], r: number) => {
    const m = stretch(r);
    const el = add(sh, dir(a[0], d.upperArm * m));
    const ha = add(el, dir(a[0] + a[1], d.forearm * m));
    return [el, ha];
  };
  const leg = (hip: Pt, l: [number, number]) => {
    const kn = add(hip, dir(l[0], d.thigh * p.sy));
    const an = add(kn, dir(l[0] - l[1], d.shin * p.sy));
    const toe = add(an, dir(l[0] - l[1] + 84, d.toeLen));
    return [kn, an, toe];
  };
  const [elN, haN] = arm(shN, p.an, rN);
  const [elF, haF] = arm(shF, p.af, rF);
  const [knN, anN, toeN] = leg(hipN, p.ln);
  const [knF, anF, toeF] = leg(hipF, p.lf);
  const pts = [pelvis, waist, chestC, shoulders, collar, neck, shN, shF, elN, elF, haN, haF, hipN, hipF, knN, knF, anN, anF, toeN, toeF];

  const piv = spine(d.torso * 0.45);
  const pivY = piv.y;
  if (p.rot !== 0) {
    const cs = Math.cos(p.rot * RAD);
    const sn = Math.sin(p.rot * RAD);
    for (const q of pts) {
      const x = q.x - piv.x;
      const y = q.y - piv.y;
      q.x = piv.x + x * cs + y * sn;
      q.y = piv.y - x * sn + y * cs;
    }
  }

  let shift: number;
  if (Number.isNaN(p.hipY)) {
    const hs = d.headScale;
    const headC = add(neck, { x: Math.sin(p.rot * RAD) * 9 * hs, y: Math.cos(p.rot * RAD) * 9 * hs });
    const up = d.ankleUp;
    const low = Math.min(
      anN.y - up,
      anF.y - up,
      toeN.y - up * 0.8,
      toeF.y - up * 0.8,
      haN.y - d.wristR,
      haF.y - d.wristR,
      pelvis.y - d.waistR,
      chestC.y - d.chestR,
      knN.y - d.shankR - 1,
      knF.y - d.shankR - 1,
      headC.y - 7 * hs,
    );
    shift = -low;
  } else {
    shift = p.hipY * d.standHip + pivY - piv.y;
  }
  shift += p.dy * k;
  for (const q of pts) {
    q.x += p.dx * k;
    q.y = -(q.y + shift);
  }

  const unit = (a: Pt, b: Pt, len: number): Pt => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const n = Math.hypot(dx, dy) || 1;
    return { x: (dx / n) * len, y: (dy / n) * len };
  };
  const R = BODY.ballR;
  const reach = R * 0.5 + BODY.fingerLen * k * 0.6;
  let ball: Skel['ball'];
  if (p.ball === 'f') {
    const o = unit(elF, haF, reach);
    ball = { x: haF.x + o.x, y: haF.y + o.y, behind: true };
  } else if (p.ball === 'both') {
    const o = unit(elN, haN, reach);
    ball = { x: (haN.x + haF.x) / 2 + o.x, y: (haN.y + haF.y) / 2 + o.y, behind: false };
  } else if (p.ball === 'dribble') {
    const top = haN.y + BODY.fingerLen * k * 0.5 + R;
    const b = Math.max(0, Math.min(1, p.bounce));
    ball = { x: haN.x + 2 + b * 2, y: Math.min(-R, top + (-R - top) * b), behind: false };
  } else {
    const o = unit(elN, haN, reach);
    ball = { x: haN.x + o.x, y: haN.y + o.y, behind: false };
  }

  let headRot = (((p.rot + p.head) % 360) + 360) % 360;
  headRot = (Math.round(headRot / BODY.headRotStep) * BODY.headRotStep) % 360;
  return {
    pelvis, waist, chestC, shoulders, collar, neck, shN, shF, elN, elF, haN, haF, hipN, hipF, knN, knF, anN, anF, toeN, toeF,
    headRot,
    raiseN: rN,
    raiseF: rF,
    tilt: p.lean * 0.6 + p.rot,
    ball,
  };
}

export interface Palette {
  plum: Ramp;
  plumFar: Ramp;
  wing: Ramp;
  wingFar: Ramp;
  neck: Ramp;
  leg: Ramp;
  legFar: Ramp;
  tail: Ramp;
  jersey: Ramp;
  shorts: Ramp;
  shortsFar: Ramp;
  trim: Ramp;
  second: Ramp;
  shoe: Ramp;
  shoeFar: Ramp;
  sock: Ramp;
  sockFar: Ramp;
  number: number;
  team: TeamRamps;
}

export function makePalette(look: AthleteLook, sp: SpeciesBody): Palette {
  const tone = look.appearance.skinTone;
  const plum = featherRamp(sp.plum, tone);
  const wing = sp.wing ? featherRamp(sp.wing, tone) : darker(plum);
  const jersey = ramp(look.uniform.primary);
  const trim = ramp(look.uniform.trim);
  const second = ramp(look.uniform.secondary);
  const lp = luma(parseHex(look.uniform.primary));
  const pick = [look.uniform.secondary, look.uniform.trim, lp > 128 ? '#17121f' : '#ffffff'].find(
    (h) => Math.abs(luma(parseHex(h)) - lp) > 70,
  );
  const leg = ramp(sp.leg);
  const shoe: Ramp = [col('#ffffff'), col('#eceef4'), col('#b4b8cc'), col('#4a4660')];
  const sock = ramp('#f4f4f8');
  const shorts: Ramp = [jersey[1], mix(jersey[1], jersey[2], 0.45), jersey[2], jersey[3]];
  return {
    plum,
    plumFar: farRamp(plum),
    wing,
    wingFar: farRamp(wing),
    neck: sp.neckCol ? ramp(sp.neckCol) : plum,
    leg,
    legFar: farRamp(leg),
    tail: sp.tailCol ? featherRamp(sp.tailCol, tone) : darker(plum),
    jersey,
    shorts,
    shortsFar: farRamp(shorts),
    trim,
    second,
    shoe,
    shoeFar: farRamp(shoe),
    sock,
    sockFar: farRamp(sock),
    number: col(pick ?? '#ffffff'),
    team: { primary: jersey, secondary: second, trim },
  };
}

const DIGITS = [
  '111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001',
  '111100111001111', '111100111101111', '111001001001001', '111101111101111', '111101111001111',
];

function drawNumber(g: Grid, cx: number, cy: number, n: number, c: number, s: number, mirror: boolean): void {
  let text = String(Math.max(0, Math.min(99, Math.round(n) || 0)));
  if (mirror) text = text.split('').reverse().join('');
  const w = (text.length * 4 - 1) * s;
  let x = Math.round(cx - w / 2);
  const y = Math.round(cy - 2.5 * s);
  g.onlyFilled = true;
  for (const ch of text) {
    const bits = DIGITS[ch.charCodeAt(0) - 48];
    for (let i = 0; i < 15; i++) {
      if (bits[i] === '1') g.rect(x + (mirror ? 2 - (i % 3) : i % 3) * s, y + Math.floor(i / 3) * s, s, s, c);
    }
    x += 4 * s;
  }
  g.onlyFilled = false;
}

function lerpPt(a: Pt, b: Pt, t: number): Pt {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

function rotv(v: Pt, deg: number): Pt {
  const cs = Math.cos(deg * RAD);
  const sn = Math.sin(deg * RAD);
  return { x: v.x * cs - v.y * sn, y: v.x * sn + v.y * cs };
}

function unitv(a: Pt, b: Pt): Pt {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const n = Math.hypot(dx, dy) || 1;
  return { x: dx / n, y: dy / n };
}

function wing(part: Grid, sh: Pt, el: Pt, ha: Pt, d: Dims, body: Ramp, tip: Ramp, raise: number): void {
  const k = d.k;
  const f = BODY.wingFeather * k;
  const u1 = unitv(sh, el);
  const u2 = unitv(el, ha);
  const b1 = { x: -u1.y, y: u1.x };
  const b2 = { x: -u2.y, y: u2.x };
  if (d.sp.human) {
    part.cap(sh.x, sh.y, d.armR, el.x, el.y, d.elbowR, body);
    part.cap(el.x, el.y, d.elbowR, ha.x, ha.y, d.wristR, body);
    part.ell(ha.x + u2.x * k, ha.y + u2.y * k, BODY.handR * k, BODY.handR * k, body);
    return;
  }
  const blade = (base: Pt, vx: number, vy: number, len: number, w: number, c: number) => {
    const n = Math.hypot(vx, vy) || 1;
    const ux = vx / n;
    const uy = vy / n;
    part.tri(base.x - uy * w, base.y + ux * w, base.x + uy * w, base.y - ux * w, base.x + ux * len, base.y + uy * len, c);
  };
  blade(lerpPt(sh, el, 0.55), b1.x - u1.x * 0.3, b1.y - u1.y * 0.3, f * 0.8 + d.armR, 2.6 * k, tip[2]);
  const ts = [0.1, 0.4, 0.7, 1];
  ts.forEach((t, i) => {
    blade(lerpPt(el, ha, t), b2.x - u2.x * 0.55, b2.y - u2.y * 0.55, f * (1 + i * 0.16) + d.wristR, 2.2 * k, i % 2 ? tip[1] : tip[2]);
  });
  const splay = BODY.fingerSplay * (1 + raise * 0.5);
  const fan = raise > 0.6 ? [1.3, -1.3, 0.65, -0.65, 0] : [1, -1, 0];
  for (const m of fan) {
    const a = m * splay;
    const v = rotv(u2, a);
    const len = BODY.fingerLen * k * (m === 0 ? 1.15 : 0.9) * (1 + raise * 0.55);
    part.cap(ha.x, ha.y, 1.25 * k, ha.x + v.x * len, ha.y + v.y * len, 0.85 * k, tip);
  }
  part.cap(sh.x, sh.y, d.armR, el.x, el.y, d.elbowR, body);
  part.cap(el.x, el.y, d.elbowR, ha.x, ha.y, d.wristR, body);
}

function sneaker(part: Grid, kn: Pt, an: Pt, toe: Pt, d: Dims, shoe: Ramp, accent: Ramp): void {
  const k = d.k * BODY.shoeScale;
  const u = unitv(an, toe);
  const n = { x: -u.y, y: u.x };
  const s = unitv(an, kn);
  const L = BODY.shoeLen * d.k * d.sp.foot;
  const at = (a: number, b: number): Pt => ({ x: an.x + u.x * a + n.x * b, y: an.y + u.y * a + n.y * b });
  const top = { x: an.x + s.x * 3.4 * k, y: an.y + s.y * 3.4 * k };
  part.cap(top.x, top.y, 2.4 * k, an.x, an.y, 2.6 * k, shoe);
  const heel = at(-0.8 * k, 0.6 * k);
  const tip = at(L, 1.5 * k);
  part.cap(heel.x, heel.y, 2.8 * k, tip.x, tip.y, 2.1 * k, shoe);
  part.onlyFilled = true;
  part.ell(top.x, top.y, 2.6 * k, 1.5 * k, accent[1]);
  const s0 = at(0.5 * k, 0.4 * k);
  const s1 = at(L * 0.55, -0.6 * k);
  part.line(s0.x, s0.y, s1.x, s1.y, accent[1]);
  part.line(s0.x, s0.y + 1, s1.x, s1.y + 1, accent[2]);
  for (const a of [0.42, 0.68]) {
    const q = at(L * a, -1.3 * k + a * 1.2 * k);
    part.put(Math.round(q.x), Math.round(q.y), shoe[3]);
  }
  part.onlyFilled = false;
  const a0 = at(-2.6 * k, 3.4 * k);
  const a1 = at(L + 1 * k, 3.4 * k);
  part.cap(a0.x, a0.y, 1.25 * k, a1.x, a1.y, 1.25 * k, [shoe[0], shoe[0], shoe[1], shoe[2]]);
}

function leg(part: Grid, hip: Pt, kn: Pt, an: Pt, toe: Pt, d: Dims, pal: Palette, far: boolean): Pt {
  const k = d.k;
  const sp = d.sp;
  const plum = far ? pal.plumFar : pal.plum;
  const bare = far ? pal.legFar : pal.leg;
  const shorts = far ? pal.shortsFar : pal.shorts;
  const u = unitv(an, toe);
  if (sp.feet === 'bare') {
    for (const a of [-BODY.toeSplay, BODY.toeSplay, 0]) {
      const v = rotv(u, a);
      const len = d.toeLen * (a === 0 ? 1 : 0.82);
      part.cap(an.x, an.y, BODY.toeR * k, an.x + v.x * len, an.y + v.y * len, BODY.toeR * k * 0.8, bare);
    }
    part.cap(an.x, an.y, BODY.toeR * k, an.x - u.x * 2.2 * k, an.y - u.y * 2.2 * k, 0.7 * k, bare);
  }
  if (sp.human) {
    const sock = far ? pal.sockFar : pal.sock;
    part.cap(kn.x, kn.y, d.shankR + 0.5 * k, an.x, an.y, d.shankR, plum, sock, BODY.sockSplit);
    part.onlyFilled = true;
    for (const [t, c] of [[BODY.sockSplit + 0.08, pal.jersey[1]], [BODY.sockSplit + 0.2, pal.trim[1]]] as const) {
      const q0 = lerpPt(kn, an, t);
      const q1 = lerpPt(kn, an, t + 0.05);
      part.cap(q0.x, q0.y, d.shankR + 0.6 * k, q1.x, q1.y, d.shankR + 0.6 * k, c);
    }
    part.onlyFilled = false;
    part.cap(hip.x, hip.y, d.thighR, kn.x, kn.y, d.shankR + 0.7 * k, plum);
  } else {
    part.cap(kn.x, kn.y, d.shankR, an.x, an.y, d.shankR, bare);
    part.ell(kn.x, kn.y, d.shankR + 0.9 * k, d.shankR + 0.9 * k, bare);
    const drum = lerpPt(hip, kn, 0.92);
    part.cap(hip.x, hip.y, d.thighR, drum.x, drum.y, d.shankR + 1.1 * k, plum);
  }
  if (sp.feet === 'sneaker') sneaker(part, kn, an, toe, d, far ? pal.shoeFar : pal.shoe, far ? pal.shortsFar : pal.jersey);
  const hem = lerpPt(hip, kn, sp.human ? BODY.shortShorts : BODY.shortsCover);
  part.cap(hip.x, hip.y, d.thighR + 1.1 * k, hem.x, hem.y, d.thighR + BODY.shortsFlare * k, shorts);
  return hem;
}

function tail(part: Grid, sk: Skel, d: Dims, pal: Palette): void {
  const sp = d.sp;
  if (sp.tail === 'none') return;
  const k = d.k;
  const sd = (a: number, len: number): Pt => ({ x: Math.sin((a - sk.tilt) * RAD) * len, y: Math.cos((a - sk.tilt) * RAD) * len });
  const T = add(sk.pelvis, sd(-100, d.waistR * 0.7));
  const c = pal.tail;
  const size = sp.tailSize * k;
  const feather = (a: number, len: number, w: number, color: number) => {
    const tip = add(T, sd(a, len));
    const s = sd(a + 90, w);
    part.tri(T.x - s.x, T.y - s.y, T.x + s.x, T.y + s.y, tip.x, tip.y, color);
  };
  if (sp.tail === 'stub') {
    feather(-118, d.waistR + 4 * size, 2.2 * k, c[1]);
  } else if (sp.tail === 'tuft') {
    const L = d.waistR + BODY.tailLen * size;
    feather(-100, L * 0.85, 2.4 * k, c[2]);
    feather(-122, L, 2.4 * k, c[1]);
    feather(-146, L * 0.9, 2.2 * k, c[0]);
  } else if (sp.tail === 'long') {
    const L = d.waistR + 15 * size;
    feather(-58, L, 2.6 * k, c[2]);
    feather(-72, L * 0.86, 2.4 * k, c[1]);
    feather(-90, L * 0.6, 2.2 * k, pal.wing[1]);
  } else if (sp.tail === 'flame') {
    const L = d.waistR + 13 * size;
    const fl = [col('#ff5a1a'), col('#ffb02a'), col('#fff2a0')];
    feather(-70, L, 3 * k, fl[0]);
    feather(-104, L * 1.1, 3 * k, fl[0]);
    feather(-138, L * 0.9, 3 * k, fl[0]);
    feather(-86, L * 0.8, 2 * k, fl[1]);
    feather(-122, L * 0.8, 2 * k, fl[1]);
    feather(-104, L * 0.5, 1.4 * k, fl[2]);
  } else if (sp.tail === 'sickle') {
    const L = 9 * size;
    for (const [a0, a1, m, color] of [[-150, -80, 1, c[1]], [-165, -100, 0.8, c[0]], [-130, -60, 0.9, c[2]]] as const) {
      const p1 = add(T, sd(a0, (d.waistR + L) * m));
      const p2 = add(p1, sd(a1, L * 1.1 * m));
      const p3 = add(p2, sd(a1 + 50, L * 0.6 * m));
      part.cap(T.x, T.y, 1.8 * k, p1.x, p1.y, 1.6 * k, color);
      part.cap(p1.x, p1.y, 1.6 * k, p2.x, p2.y, 1.3 * k, color);
      part.cap(p2.x, p2.y, 1.3 * k, p3.x, p3.y, 0.8 * k, color);
    }
  } else if (sp.tail === 'fan') {
    const L = d.waistR + BODY.fanLen * size;
    const n = 9;
    const a0 = -62;
    const a1 = -208;
    const tips: Pt[] = [];
    for (let i = 0; i < n; i++) tips.push(add(T, sd(a0 + ((a1 - a0) * i) / (n - 1), L * (i % 2 ? 0.94 : 1))));
    for (let i = 0; i < n - 1; i++) part.tri(T.x, T.y, tips[i].x, tips[i].y, tips[i + 1].x, tips[i + 1].y, i % 2 ? c[1] : c[2]);
    const spot = [col('#f2c230'), col('#2456c8')];
    for (let i = 0; i < n; i++) {
      const q = lerpPt(T, tips[i], 0.84);
      part.line(lerpPt(T, tips[i], 0.3).x, lerpPt(T, tips[i], 0.3).y, q.x, q.y, c[0]);
      part.ell(q.x, q.y, 2.3 * size, 2.3 * size, spot[0]);
      part.ell(q.x, q.y, 1.2 * size, 1.2 * size, spot[1]);
    }
  }
}

export interface DrawOpts {
  showNumber: boolean;
  /** The frame is mirrored afterwards: draw the digits mirrored so they read correctly. */
  mirrorNumber: boolean;
  /** Back view: the number sits between the shoulders. */
  backNumber: boolean;
  jerseyNumber: number;
  /** The portrait leaves the legs and the tail out. */
  legs: boolean;
}

/** Draw the athlete into main. Returns the top of the head relative to the anchor. */
export function drawBody(main: Grid, part: Grid, sk: Skel, d: Dims, pal: Palette, head: Grid, o: DrawOpts): number {
  const k = d.k;
  if (o.legs) {
    tail(part, sk, d, pal);
    part.stamp(main, OUTLINE);
  }

  wing(part, sk.shF, sk.elF, sk.haF, d, pal.plumFar, pal.wingFar, sk.raiseF);
  part.stamp(main, OUTLINE);

  if (o.legs) {
    leg(part, sk.hipF, sk.knF, sk.anF, sk.toeF, d, pal, true);
    part.stamp(main, OUTLINE);

    const hem = leg(part, sk.hipN, sk.knN, sk.anN, sk.toeN, d, pal, false);
    part.ell(sk.pelvis.x, sk.pelvis.y, d.waistR + 0.6 * k, d.waistR * 0.85, pal.shorts);
    const s0 = lerpPt(sk.hipN, hem, 0.1);
    part.onlyFilled = true;
    part.line(s0.x, s0.y, hem.x, hem.y, pal.trim[1]);
    if (d.thighR > 3.6) part.line(s0.x + 1, s0.y, hem.x + 1, hem.y, pal.trim[1]);
    part.onlyFilled = false;
    part.stamp(main, OUTLINE);
  }

  const up = unitv(sk.waist, sk.chestC);
  part.ell(sk.waist.x - up.x * 1.3 * k, sk.waist.y - up.y * 1.3 * k, d.waistR, d.waistR, pal.trim[1]);
  part.cap(sk.waist.x, sk.waist.y, d.waistR, sk.chestC.x, sk.chestC.y, d.chestR, pal.jersey);
  const breast = lerpPt(sk.waist, sk.chestC, 0.72);
  part.ell(breast.x - up.y * 1.8 * k, breast.y + up.x * 1.8 * k, d.chestR * 0.92, d.chestR * 0.92, pal.jersey);
  const tilt = ((sk.tilt % 360) + 540) % 360 - 180;
  if (o.showNumber && Math.abs(tilt) <= BODY.numberMaxTilt) {
    const c = lerpPt(sk.waist, sk.chestC, 0.6);
    drawNumber(part, c.x + d.chestR * (o.backNumber ? -0.1 : 0.4), c.y, o.jerseyNumber, pal.number, Math.max(1, Math.round(k * 0.6)), o.mirrorNumber);
  }
  part.onlyFilled = true;
  part.ell(sk.collar.x + 0.5 * k, sk.collar.y, d.neckR + 2.4 * k, d.neckR + 1.6 * k, pal.trim[1]);
  part.ell(sk.shN.x, sk.shN.y, d.armR + 1.5 * k, d.armR + 1.5 * k, pal.trim[1]);
  part.onlyFilled = false;
  const nd = unitv(sk.collar, sk.neck);
  const len = Math.hypot(sk.neck.x - sk.collar.x, sk.neck.y - sk.collar.y);
  const bow = d.neckCurve * len;
  const back = { x: nd.y, y: -nd.x };
  const ctrl = { x: (sk.collar.x + sk.neck.x) / 2 + back.x * bow * 2, y: (sk.collar.y + sk.neck.y) / 2 + back.y * bow * 2 };
  const base = { x: sk.collar.x - nd.x * 2 * k, y: sk.collar.y - nd.y * 2 * k };
  const steps = bow > 0.5 ? 6 : 1;
  let prev = base;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const q = {
      x: (1 - t) * (1 - t) * base.x + 2 * t * (1 - t) * ctrl.x + t * t * sk.neck.x,
      y: (1 - t) * (1 - t) * base.y + 2 * t * (1 - t) * ctrl.y + t * t * sk.neck.y,
    };
    part.cap(prev.x, prev.y, d.neckR + (i === 1 ? 0.6 * k : 0), q.x, q.y, d.neckR, pal.neck);
    prev = q;
  }
  part.stamp(main, OUTLINE);

  part.blitRot(head, Math.round(sk.neck.x), Math.round(sk.neck.y), sk.headRot);
  const headTop = part.minY - 1 - part.oy;
  part.stamp(main, OUTLINE);
  wing(part, sk.shN, sk.elN, sk.haN, d, pal.plum, pal.wing, sk.raiseN);
  part.stamp(main, OUTLINE);
  return headTop;
}
