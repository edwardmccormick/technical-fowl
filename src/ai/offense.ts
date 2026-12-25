import { COURT, isThreePoint } from '../shared/court';
import { dunkRangeOf, isCallingForBall, makeProbability, SIM, ticksToBestRelease } from '../sim/index';
import { hasTrait } from '../sim/state';
import type { PlayerState, ShotKind } from '../sim/types';
import { AI_CONFIG } from './config';
import {
  canGuard,
  clamp,
  dist,
  gauss,
  inCourt,
  lane,
  moveTo,
  perSecond,
  press,
  secondsLeft,
  steer,
  useTurbo,
  type Ctx,
  type Plan,
  type Point,
} from './context';

const O = AI_CONFIG.offense;
const B = AI_CONFIG.offBall;

interface ShotOption {
  value: number;
  mx: number;
  my: number;
}

function passRisk(c: Ctx, from: Point, to: Point): number {
  if (hasTrait(c.p, 'surePass')) return 0;
  let risk = 0;
  for (const o of c.opps) {
    if (!canGuard(o)) continue;
    const l = lane(from, to, o);
    if (l.at < 0.05) continue;
    const reach = l.at > 0.9 ? 2.5 : 4.5;
    risk += clamp(1 - l.off / reach, 0, 1) * (0.08 + 0.035 * o.attrs.stealing);
  }
  return Math.min(1, risk);
}

function driveValue(c: Ctx, who: PlayerState, d: number): number {
  const a = who.slot.athlete.attrs;
  let v = O.driveBase + O.drivePerDunking * (a.dunking - 5) + O.drivePerSpeed * (a.speed - 5) - O.drivePerFoot * d;
  for (const o of c.opps) {
    if (!canGuard(o)) continue;
    const l = lane(who.pos, c.hoop, o);
    if (l.at < 0.02 || l.at > 1.05) continue;
    v -= O.lanePenalty * clamp(1.2 - l.off / O.laneWidth, 0, 1) * (0.75 + 0.05 * o.attrs.blocking);
  }
  return v;
}

function blockRisk(c: Ctx, who: Point, styled: boolean): number {
  let risk = 0;
  for (const o of c.opps) {
    if (!canGuard(o)) continue;
    const near = clamp(1 - dist(o, who) / 6.5, 0, 1);
    risk += near * (0.12 + 0.03 * o.attrs.blocking) * (styled ? SIM.block.styleMult : 1);
  }
  return Math.min(0.8, risk);
}

function shotValue(c: Ctx, who: PlayerState, kind: ShotKind, style: number): number {
  const d = dist(who.pos, c.hoop);
  if (d > O.maxShotDist && secondsLeft(c.state) > O.panicSeconds + 0.5) return 0;
  const pts = isThreePoint(who.pos.x, who.pos.y, c.side) ? 3 : 2;
  const moving = Math.hypot(who.vel.x, who.vel.y) > SIM.shot.movingSpeed;
  const prob = makeProbability(c.state, who, { kind, style, dist: d, timing: 0.97, moving });
  let closeout = 1;
  for (const o of c.opps) {
    if (canGuard(o)) closeout -= O.closeoutCost * clamp(1 - dist(o, who.pos) / O.closeoutRadius, 0, 1);
  }
  return O.jumperRealism * pts * prob * Math.max(0.3, closeout) * (1 - blockRisk(c, who.pos, kind === 'hook' || style === 1));
}

function bestJumper(c: Ctx): ShotOption {
  const d = dist(c.p.pos, c.hoop) || 1;
  const ux = (c.hoop.x - c.p.pos.x) / d;
  const uy = (c.hoop.y - c.p.pos.y) / d;
  const options: ShotOption[] = [
    { value: shotValue(c, c.p, 'jumpShot', 0), mx: 0, my: 0 },
    { value: shotValue(c, c.p, 'jumpShot', 1), mx: -ux, my: -uy },
  ];
  if (d > SIM.shot.layupRange + 1) options.push({ value: shotValue(c, c.p, 'jumpShot', 2) - 0.02, mx: ux, my: uy });
  if (d <= SIM.shot.hookRange - 0.5) {
    const s = c.p.pos.y > c.hoop.y ? -1 : 1;
    options.push({ value: shotValue(c, c.p, 'hook', 0), mx: -uy * s * c.side, my: ux * s * c.side });
  }
  return options.reduce((a, b) => (b.value > a.value ? b : a));
}

function dunkOption(c: Ctx, d: number): number {
  const range = dunkRangeOf(c.state, c.p.idx, c.p.turbo > O.turboStop);
  if (range <= 0 || d > range || (c.hoop.x - c.p.pos.x) * c.side < -0.5) return 0;
  const comfort = Math.max(SIM.dunk.closeDist, range * SIM.dunk.comfortFraction);
  let v = O.dunkValue - 2 * Math.max(0, d - comfort) * SIM.dunk.failPerFoot;
  for (const o of c.opps) {
    if (!canGuard(o)) continue;
    const l = lane(c.p.pos, c.hoop, o);
    if (l.at > 0.15 && l.off < 4) v -= O.dunkBlockRisk * (0.4 + 0.08 * (o.attrs.blocking - c.attrs.dunking + 5));
  }
  return v;
}

/** A slight sideways stick keeps the sim from reading a dunk, and stays too small for a hook. */
const LAYUP_STICK = 0.3;

function layupOption(c: Ctx, d: number): number {
  const { p, hoop, side } = c;
  const away = (p.vel.x * (hoop.x - p.pos.x) + p.vel.y * (hoop.y - p.pos.y)) / (d || 1);
  const range = dunkRangeOf(c.state, p.idx, false);
  const forced = range > 0 && d <= SIM.dunk.closeDist;
  if (forced || d > SIM.shot.layupRange || (hoop.x - p.pos.x) * side < 0.5 || away < -6) return 0;
  const prob = makeProbability(c.state, p, { kind: 'layup', style: 0, dist: d, timing: 1, moving: true });
  return 2 * prob * (1 - 0.5 * blockRisk(c, p.pos, true));
}

function layupStick(c: Ctx): { mx: number; my: number } {
  const dx = c.hoop.x - c.p.pos.x;
  const dy = c.hoop.y - c.p.pos.y;
  const n = Math.hypot(dx, dy) || 1;
  return { mx: (-dy / n) * LAYUP_STICK, my: (dx / n) * LAYUP_STICK };
}

function finish(c: Ctx, d: number): void {
  if (layupOption(c, d) > (c.mind.softFinish ? 0 : dunkOption(c, d))) {
    startRelease(c, { mx: 0, my: 0 });
    Object.assign(c.out, layupStick(c));
    return;
  }
  startRelease(c, { mx: c.hoop.x - c.p.pos.x, my: c.hoop.y - c.p.pos.y });
}

function preferredSpot(c: Ctx): Point {
  const a = c.attrs;
  const want = a.shooting >= 6 ? 25 : a.shooting >= 4 ? 21 : 17;
  const away = c.m.pos.y > COURT.midY ? -1 : 1;
  const ang = away * c.rng.range(0.15, 0.8);
  return inCourt({ x: c.hoop.x - c.side * Math.cos(ang) * want, y: c.hoop.y + Math.sin(ang) * want }, 4);
}

function isClutch(c: Ctx): boolean {
  const s = c.state;
  return s.period >= s.setup.rules.periods && s.clock < O.clutchSeconds && Math.abs(s.score[0] - s.score[1]) <= O.clutchMargin;
}

function choosePlan(c: Ctx, d: number): Plan {
  const { mind, rng, skill, style, state, p, m } = c;
  const left = secondsLeft(state);
  const noise = () => gauss(rng) * skill.readNoise;
  const hero = style.heroBall * O.heroValue * (left < O.heroClockSeconds || isClutch(c) ? 1 : 0.15);

  const jumper = bestJumper(c);
  const shootV = jumper.value + hero + noise() * 0.6;
  const dunkV = dunkOption(c, d);
  let driveV = driveValue(c, p, d) + noise() * 0.6;
  if (mind.plan.kind === 'drive') {
    driveV += state.tick - mind.driveStart > O.driveMaxTicks ? -0.5 : O.driveCommit;
  }
  driveV -= skill.driveDoubt;
  if (left < 1 + d / 20) driveV -= 0.8;

  const nearest = Math.min(...c.opps.filter(canGuard).map((o) => dist(o, p.pos)), 99);
  let passV = -9;
  const held = state.tick - mind.gotBallTick;
  if (held > O.minHoldBeforePass && m.action === 'free' && left > 0.9) {
    const md = dist(m.pos, c.hoop);
    const mateV = Math.max(shotValue(c, m, 'jumpShot', 0), driveValue(c, m, md));
    passV =
      mateV -
      O.passFriction -
      O.passRiskCost * passRisk(c, p.pos, m.pos) +
      style.passBias * O.passBiasValue -
      hero +
      (nearest < O.troubleRadius ? O.troublePassBonus : 0) +
      noise();
  }

  const patience = clamp((left - O.panicSeconds) / O.patienceSeconds, 0, 1);
  const holdV = O.holdFloor + (O.holdValue - O.holdFloor) * patience;
  const best = Math.max(shootV, dunkV, driveV, passV, holdV);
  if (left < O.panicSeconds) {
    return dunkV > 0 ? { kind: 'shoot', mx: c.hoop.x - p.pos.x, my: c.hoop.y - p.pos.y } : { kind: 'shoot', mx: jumper.mx, my: jumper.my };
  }
  if (best === dunkV) return { kind: 'shoot', mx: c.hoop.x - p.pos.x, my: c.hoop.y - p.pos.y };
  if (best === passV) return { kind: 'pass' };
  if (best === shootV) {
    const still = Math.hypot(p.vel.x, p.vel.y) < 3;
    if (still && nearest < 5 && rng.chance(skill.fakeTry * 2)) return { kind: 'fake' };
    return { kind: 'shoot', mx: jumper.mx, my: jumper.my };
  }
  if (best === driveV) return { kind: 'drive' };
  if (nearest < 4.5 && d < 26 && rng.chance(skill.fakeTry)) return { kind: 'fake' };
  if (mind.plan.kind === 'hold' && dist(p.pos, mind.plan) > 2) return mind.plan;
  return { kind: 'hold', ...preferredSpot(c) };
}

function advance(c: Ctx, target: Point, d: number, driving: boolean): void {
  const { p, mind, state, rng, skill } = c;
  const dx = target.x - p.pos.x;
  const dy = target.y - p.pos.y;
  const n = Math.hypot(dx, dy) || 1;
  let ux = dx / n;
  let uy = dy / n;
  let blocker = 0;
  let blockerDist = 99;
  for (const o of c.opps) {
    if (!canGuard(o)) continue;
    const ox = o.x - p.pos.x;
    const oy = o.y - p.pos.y;
    const od = Math.hypot(ox, oy);
    const ahead = (ox * ux + oy * uy) / (od || 1);
    if (od > O.avoidRadius || ahead < 0.25 || od > n + 2) continue;
    const w = 1 - od / O.avoidRadius;
    if (w <= blocker) continue;
    blocker = w;
    blockerDist = od;
    if (state.tick - mind.sideTick > 35) {
      mind.sideTick = state.tick;
      const cross = ux * oy - uy * ox;
      const nearLine = p.pos.y < 8 ? 1 : p.pos.y > COURT.width - 8 ? -1 : 0;
      mind.driveSide = nearLine !== 0 ? ((nearLine * Math.sign(ux || 1)) as 1 | -1) : cross > 0 ? -1 : 1;
    }
  }
  if (blocker > 0) {
    const w = O.avoidWeight * Math.min(1, blocker * 1.6);
    const px = -uy * mind.driveSide;
    const py = ux * mind.driveSide;
    ux += px * w;
    uy += py * w;
  }
  if (p.pos.y < 3 && uy < 0) uy = 0.4;
  if (p.pos.y > COURT.width - 3 && uy > 0) uy = -0.4;
  if ((p.pos.x < 3 && ux < 0) || (p.pos.x > COURT.length - 3 && ux > 0)) ux = -ux * 0.4;
  steer(c, ux, uy);

  if (!driving) {
    useTurbo(c, d > 45 && blocker === 0 && p.turbo > 0.6, 0.6, 0.4);
    return;
  }
  useTurbo(c, d < 36 || blocker > 0 || d > 50, O.turboStart, O.turboStop);
  if (blockerDist < 4.6 && p.turbo > 0.2 && mind.turboScript.length === 0) {
    const swiping = c.opps.some((o) => (o.action === 'steal' || o.action === 'shove') && dist(o, p.pos) < 5);
    if (perSecond(rng, skill.spinRate * (swiping ? 8 : 1))) mind.turboScript = [false, true, false, true];
    else if (blockerDist < 3.2 && perSecond(rng, O.elbowRate * (0.4 + c.style.aggression * 1.6))) {
      c.out.turbo = true;
      press(c, 'pass');
    }
  }
}

function throwIt(c: Ctx): void {
  c.out.turbo = false;
  c.out.shoot = false;
  press(c, 'pass');
}

function startRelease(c: Ctx, plan: { mx: number; my: number }): void {
  c.mind.releaseError = Math.round(gauss(c.rng) * c.skill.timingError);
  steer(c, plan.mx, plan.my);
  press(c, 'shoot');
}

function startHook(c: Ctx, d: number): void {
  if (shotValue(c, c.p, 'hook', 0) < O.hookMinValue) return;
  const s = c.p.pos.y > c.hoop.y ? -1 : 1;
  startRelease(c, { mx: (-(c.hoop.y - c.p.pos.y) / (d || 1)) * s * c.side, my: ((c.hoop.x - c.p.pos.x) / (d || 1)) * s * c.side });
}

function trackMate(c: Ctx): void {
  const { mind, m, state } = c;
  if (!m.oopReady) {
    mind.mateReadyTicks = 0;
    mind.dish = c.rng.chance(c.skill.oopRead * (c.style.passBias < 0 ? 1 + c.style.passBias * 0.5 : 1));
  } else mind.mateReadyTicks++;
  mind.mateCallTicks = c.mateHuman && isCallingForBall(state, m.idx) ? mind.mateCallTicks + 1 : 0;
}

export function withBall(c: Ctx): void {
  const { state, p, m, mind, out, skill } = c;
  if (!mind.hadBall) {
    mind.gotBallTick = state.tick;
    mind.nextThink = state.tick + Math.round(skill.thinkTicks * 0.4);
    mind.plan = { kind: 'hold', ...preferredSpot(c) };
  }
  trackMate(c);
  const seesOop = mind.mateReadyTicks > Math.min(24, skill.reactTicks + 3) && (mind.dish || c.mateHuman);

  if (p.action === 'jumpShot' || p.action === 'hook') {
    if (seesOop) return throwIt(c);
    const t = ticksToBestRelease(state, p.idx);
    out.shoot = mind.plan.kind === 'fake' ? p.actionTick < 2 : t !== null && (t > 16 || t > 1 + mind.releaseError);
    return;
  }
  if (p.action === 'layup') {
    out.shoot = true;
    return;
  }
  if (p.action === 'dunk') {
    if (seesOop) throwIt(c);
    return;
  }
  const d = dist(p.pos, c.hoop);
  if (p.action !== 'free' && p.action !== 'catch') {
    if (p.action === 'spin' || p.action === 'pass') advance(c, c.hoop, d, false);
    return;
  }
  if (seesOop) return throwIt(c);
  if (mind.mateCallTicks > O.callDelayTicks * (c.style.passBias < -0.5 ? 2 : 1)) {
    const safe = passRisk(c, p.pos, m.pos) < O.callMaxRisk;
    if (safe || mind.mateCallTicks > O.callForceTicks) return throwIt(c);
  }

  const left = secondsLeft(state);
  if (state.tick >= mind.nextThink || left < O.panicSeconds) {
    const before = mind.plan.kind;
    mind.plan = choosePlan(c, d);
    if (mind.plan.kind === 'drive' && before !== 'drive') {
      mind.driveStart = state.tick;
      const a = c.attrs;
      const soft = O.softBase + O.softPerDunking * (5 - a.dunking) + O.softPerShooting * (a.shooting - 5);
      mind.softFinish = c.rng.chance(clamp(soft, O.softMin, 0.85));
    }
    mind.nextThink = state.tick + Math.round(skill.thinkTicks * c.rng.range(0.7, 1.3));
  }

  const plan = mind.plan;
  switch (plan.kind) {
    case 'pass':
      throwIt(c);
      mind.nextThink = Math.min(mind.nextThink, state.tick + 4);
      return;
    case 'shoot':
      out.turbo = d < 18 && p.turbo > O.turboStop;
      startRelease(c, plan);
      return;
    case 'fake':
      press(c, 'shoot');
      mind.nextThink = state.tick + 16;
      return;
    case 'hold':
      advance(c, plan, d, false);
      if (dist(p.pos, plan) < 1.5) {
        out.mx = 0;
        out.my = 0;
      }
      return;
    case 'drive': {
      advance(c, c.hoop, d, true);
      const range = dunkRangeOf(state, p.idx, p.turboOn);
      const comfort = range * SIM.dunk.comfortFraction;
      const crowded = c.opps.some((o) => canGuard(o) && dist(o, p.pos) < 4.5 && lane(p.pos, c.hoop, o).at > 0.05);
      const inFront = (c.hoop.x - p.pos.x) * c.side > -0.4;
      if (range <= 0 || mind.softFinish) {
        if (inFront && d < SIM.shot.layupRange - 0.3) finish(c, d);
        else if (d < SIM.shot.hookRange - 1 && c.opps.some((o) => canGuard(o) && dist(o, p.pos) < O.hookDefenderDist && lane(p.pos, c.hoop, o).at > 0.05)) startHook(c, d);
      } else if (inFront && (d < comfort || (crowded && d < range - 0.5) || d < SIM.dunk.closeDist)) finish(c, d);
    }
  }
}

function pickSpot(c: Ctx): Point {
  const { m, attrs, hoop, side, rng } = c;
  let best: Point = { x: hoop.x - side * 15, y: 12 };
  let bestScore = -Infinity;
  for (const ang of [-1.45, -0.95, -0.4, 0.4, 0.95, 1.45]) {
    for (const r of [9, 17, 24.6]) {
      const pt = inCourt({ x: hoop.x - side * Math.cos(ang) * r, y: hoop.y + Math.sin(ang) * r }, 3);
      const mateD = dist(pt, m.pos);
      const driveLane = lane(m.pos, hoop, pt);
      let s = -Math.max(0, B.minMateDist - mateD) * 0.5;
      s -= clamp(5 - driveLane.off, 0, 5) * 0.4;
      s += Math.min(...c.opps.map((o) => dist(o, pt)), 12) * 0.12;
      s += r > 20 ? (attrs.shooting - 5) * 0.2 : r < 12 ? (attrs.dunking - 5) * 0.25 : 0.3;
      s -= dist(pt, c.p.pos) * 0.04;
      s += rng.next() * 1.8;
      if (s > bestScore) {
        bestScore = s;
        best = pt;
      }
    }
  }
  return best;
}

function wantsOop(c: Ctx, d: number): boolean {
  const { state, p, m, mind, rng, skill } = c;
  if (state.tick < mind.nextOop || p.action !== 'free' || p.turbo < B.oopMinTurbo) return false;
  if (d < B.oopMinDist || d > B.oopMaxDist || (c.hoop.x - p.pos.x) * c.side < 1) return false;
  if (m.action !== 'free' && m.action !== 'catch') return false;
  const md = dist(m.pos, c.hoop);
  if (md > B.oopMateMaxDist || (!c.mateHuman && md < dunkRangeOf(state, m.idx, true))) return false;
  if (secondsLeft(state) < 1.6) return false;
  if (c.opps.some((o) => canGuard(o) && dist(o, p.pos) < B.oopClearRadius)) return false;
  const eager = 0.5 + 0.09 * c.attrs.dunking;
  return perSecond(rng, skill.oopRate * eager * (c.mateHuman ? B.oopHumanRateMult : 1));
}

function jumpForLob(c: Ctx): void {
  c.out.turbo = true;
  press(c, 'shoot');
  if (c.out.shoot) c.mind.nextOop = c.state.tick + (c.mateHuman ? B.oopHumanCooldownTicks : B.oopCooldownTicks);
}

export function supportBall(c: Ctx): void {
  const { state, p, m, mind, rng, skill } = c;
  if (p.action === 'oopJump') return;
  const d = dist(p.pos, c.hoop);

  if (m.action === 'dunk') {
    const key = state.tick - m.actionTick;
    if (Math.abs(mind.rollKey - key) > 2) {
      mind.rollKey = key;
      mind.roll = rng.next();
    }
    const time = m.actionDur - m.actionTick;
    if (mind.roll < skill.trailTry && m.actionTick >= skill.reactTicks * 0.6 && time > 16 && d < B.oopMaxDist && p.action === 'free' && p.turbo > 0.1) {
      jumpForLob(c);
      return;
    }
    moveTo(c, { x: c.hoop.x - c.side * 9, y: c.hoop.y + (p.pos.y > c.hoop.y ? 4 : -4) });
    return;
  }

  if (wantsOop(c, d)) {
    jumpForLob(c);
    return;
  }

  const frontCourt = (p.pos.x - COURT.midX) * c.side > 0;
  const guard = c.opps.reduce((a, b) => (dist(a, p.pos) < dist(b, p.pos) ? a : b));
  if (state.tick < mind.cutUntil) {
    const left = moveTo(c, { x: c.hoop.x - c.side * 4, y: c.hoop.y + (p.pos.y > c.hoop.y ? 2.5 : -2.5) });
    useTurbo(c, left > 4, 0.4, 0.2);
    if (left < 3) mind.cutUntil = 0;
    return;
  }
  if (frontCourt && d > 11 && dist(m.pos, c.hoop) > 13) {
    const beaten = !canGuard(guard) || dist(guard, c.hoop) > d + 0.5 || dist(guard, p.pos) > 8;
    if (beaten && perSecond(rng, B.cutRate * (0.4 + c.strength))) {
      mind.cutUntil = state.tick + B.cutTicks;
      mind.spotUntil = 0;
    }
  }
  const crowding = dist(m.pos, p.pos) < 8 || (mind.plan.kind === 'hold' && lane(m.pos, c.hoop, mind.spot).off < 3);
  if (state.tick >= mind.spotUntil || (crowding && mind.spotUntil - state.tick > 70)) {
    mind.spot = pickSpot(c);
    mind.spotUntil = state.tick + rng.int(...B.spotTicks) * (crowding ? 0.5 : 1);
  }
  const transition = !frontCourt || dist(m.pos, c.hoop) > B.transitionDist;
  const lead = (p.pos.x - m.pos.x) * c.side;
  const target =
    transition && lead < B.transitionLead + 6
      ? { x: m.pos.x + c.side * B.transitionLead, y: m.pos.y > COURT.midY ? B.transitionLaneY : COURT.width - B.transitionLaneY }
      : mind.spot;
  const left = moveTo(c, inCourt(target, 4), 1.2);
  useTurbo(c, left > (transition ? 9 : 22), 0.5, 0.3);
}

export function inbound(c: Ctx): void {
  const { state, p, m, mind, rng } = c;
  if (state.phaseTick <= 1) mind.inboundWait = rng.int(O.inboundTicks[0], O.inboundTicks[0] + 14);
  if (state.phaseTick < mind.inboundWait) return;
  const open = !c.opps.some((o) => canGuard(o) && dist(o, m.pos) < O.inboundOpenRadius);
  if ((open && passRisk(c, p.pos, m.pos) < 0.12) || state.phaseTick > O.inboundTicks[1]) throwIt(c);
}

export function receiveInbound(c: Ctx, from: Point): void {
  const infield = { x: clamp(from.x, 6, COURT.length - 6), y: clamp(from.y, 8, COURT.width - 8) };
  const upCourt = { x: infield.x + c.side * 9, y: infield.y + (infield.y > COURT.midY ? -7 : 7) };
  const options = [infield, upCourt, { x: infield.x + c.side * 4, y: COURT.width - infield.y }].map((pt) => inCourt(pt, 5));
  const score = (pt: Point) => Math.min(...c.opps.map((o) => dist(o, pt)), 10) - dist(pt, from) * 0.25 - dist(pt, c.p.pos) * 0.1;
  moveTo(c, options.reduce((a, b) => (score(b) > score(a) + 1 ? b : a)), 1.5);
}
