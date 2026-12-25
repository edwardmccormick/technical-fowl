import { COURT, hoopPos } from '../shared/court';
import { startPutbackDunk, toAirFall } from './actions';
import { SIM } from './config';
import { awardScore, giveBall, makeLoose, resetShotClock } from './rules';
import { launchShotLeg, releaseShot, rimTarget } from './shooting';
import {
  attackSide,
  attrs,
  ballGravity,
  callout,
  chance,
  clamp,
  emit,
  ext,
  handZ,
  hasPerk,
  hasTrait,
  hoopIndex,
  isDown,
  isScripted,
  lerp,
  px,
  rand,
  randRange,
  setAction,
  standReach,
} from './state';
import type { GameState, PlayerState } from './types';

function heldBallPoint(state: GameState, h: PlayerState): { x: number; y: number; z: number } {
  const me = px(state, h);
  const reach = standReach(h);
  const side = attackSide(state, h.team);
  switch (h.action) {
    case 'jumpShot':
    case 'hook':
    case 'layup':
      if (h.actionTick <= me.gather) return { x: h.pos.x + h.facing * 0.5, y: h.pos.y, z: h.pos.z + 5 };
      return { x: h.pos.x + h.facing * 0.3, y: h.pos.y, z: h.pos.z + reach - 0.2 };
    case 'dunk':
      return { x: h.pos.x + side * 0.9, y: h.pos.y, z: h.pos.z + reach };
    case 'pumpFake':
      return { x: h.pos.x + h.facing * 0.5, y: h.pos.y, z: h.pos.z + 6.3 };
    case 'inbounder':
      return { x: h.pos.x, y: h.pos.y, z: h.pos.z + reach - 0.3 };
    case 'blockJump':
    case 'land':
      if (me.airborne) return { x: h.pos.x, y: h.pos.y, z: h.pos.z + reach - 1 };
      break;
    default:
      break;
  }
  return { x: h.pos.x + h.dirX * 0.9, y: h.pos.y + h.dirY * 0.9, z: h.pos.z + SIM.pass.chestHeight };
}

function updateHeld(state: GameState): void {
  const b = state.ball;
  const h = state.players[b.holder];
  const me = px(state, h);
  const C = SIM.ball;
  const dribbling =
    !me.airborne && (h.action === 'free' || h.action === 'catch' || h.action === 'spin') && state.phase === 'live';
  if (dribbling) {
    const period = h.turboOn ? C.dribbleTurboPeriod : C.dribblePeriod;
    const before = me.dribbleT;
    me.dribbleT += SIM.dt;
    if (before < period / 2 && me.dribbleT >= period / 2) emit(state, { type: 'dribble', player: h.idx });
    if (me.dribbleT >= period) me.dribbleT -= period;
    const phase = me.dribbleT / period;
    b.pos.x = h.pos.x + h.dirX * 1.2 - h.dirY * 0.5;
    b.pos.y = h.pos.y + h.dirY * 1.2 + h.dirX * 0.5;
    b.pos.z = C.radius + (C.dribbleHigh - C.radius) * Math.abs(Math.cos(Math.PI * phase));
  } else {
    me.dribbleT = 0;
    const pt = heldBallPoint(state, h);
    b.pos.x = pt.x;
    b.pos.y = pt.y;
    b.pos.z = pt.z;
  }
  b.vel.x = h.vel.x;
  b.vel.y = h.vel.y;
  b.vel.z = h.vel.z;
  b.flaming = h.onFire && h.action !== 'inbounder';
  if (state.phase === 'live') checkHeldBlocks(state, h);
}

function swat(state: GameState, blocker: PlayerState, shooter: PlayerState): void {
  const C = SIM.block;
  const side = attackSide(state, shooter.team);
  const ang = randRange(state, -1.1, 1.1);
  const speed = randRange(state, C.swatSpeedMin, C.swatSpeedMax);
  blocker.stats.blocks++;
  emit(state, { type: 'block', player: blocker.idx, shooter: shooter.idx });
  callout(state, SIM.callouts.block, blocker.team, SIM.callouts.blockChance);
  makeLoose(state, -side * Math.cos(ang) * speed, Math.sin(ang) * speed, randRange(state, C.swatUpMin, C.swatUpMax), -1);
  shooter.noBallTicks = Math.max(shooter.noBallTicks, C.lockTicks);
  blocker.noBallTicks = Math.max(blocker.noBallTicks, C.lockTicks);
  state.ball.lastTouch = blocker.idx;
  ext(state).reboundLive = false;
}

function handNear(state: GameState, d: PlayerState, radius: number): boolean {
  const b = state.ball;
  const C = SIM.block;
  if (Math.hypot(b.pos.x - d.pos.x, b.pos.y - d.pos.y) > radius) return false;
  const hz = handZ(d);
  return b.pos.z <= hz + C.handMargin + C.handMarginPerBlocking * attrs(d).blocking && b.pos.z >= hz - C.lowBand;
}

function checkHeldBlocks(state: GameState, h: PlayerState): void {
  const me = px(state, h);
  const shooting = (h.action === 'jumpShot' || h.action === 'hook' || h.action === 'layup') && me.airborne;
  const dunking = h.action === 'dunk' && h.actionTick >= h.actionDur * SIM.dunk.blockStartFraction;
  if (!shooting && !dunking) return;
  for (const d of state.players) {
    if (d.team === h.team || d.action !== 'blockJump' || !px(state, d).airborne) continue;
    const bit = 1 << d.idx;
    if (me.blockRolled & bit) continue;
    const a = attrs(d);
    if (dunking) {
      const D = SIM.dunk;
      if (!handNear(state, d, D.blockReach + D.blockReachPerBlocking * a.blocking)) continue;
      me.blockRolled |= bit;
      let prob = D.blockBase + D.blockPerRatingDiff * (a.blocking - attrs(h).dunking);
      if (d.actionTick <= D.blockTimingTicks) prob += D.blockTimingBonus;
      if (h.onFire) prob *= 0.6;
      if (!chance(state, clamp(prob, D.blockMin, D.blockMax))) continue;
      h.stats.fga++;
      swat(state, d, h);
      toAirFall(state, h);
      return;
    }
    const C = SIM.block;
    if (!handNear(state, d, (C.radius + C.radiusPerBlocking * a.blocking) * 0.9)) continue;
    me.blockRolled |= bit;
    let prob = (C.base + C.perBlocking * a.blocking + C.perBlockerHeight * a.height - C.perShooterHeight * attrs(h).height) * C.heldMult;
    if (h.action === 'hook' || me.shotStyle === 1) prob *= C.styleMult;
    if (!chance(state, clamp(prob, C.min, C.max))) continue;
    h.stats.fga++;
    me.released = true;
    swat(state, d, h);
    return;
  }
}

function checkShotBlocks(state: GameState): boolean {
  const x = ext(state);
  const b = state.ball;
  const s = x.shot;
  const C = SIM.block;
  const shooter = state.players[b.from];
  for (const d of state.players) {
    if (d.team === shooter.team || d.action !== 'blockJump' || !px(state, d).airborne) continue;
    const bit = 1 << d.idx;
    if (s.rolled & bit) continue;
    const a = attrs(d);
    if (!handNear(state, d, C.radius + C.radiusPerBlocking * a.blocking)) continue;
    s.rolled |= bit;
    const hoop = hoopPos(b.shotSide);
    const nearRim = Math.hypot(b.pos.x - hoop.x, b.pos.y - hoop.y) < C.goaltendRadius;
    if (b.vel.z < 0 && b.pos.z > COURT.rimHeight && nearRim && s.kind !== 'putback') {
      emit(state, { type: 'goaltend', player: d.idx });
      callout(state, SIM.callouts.goaltend, shooter.team);
      b.vel.x = b.vel.y = 0;
      awardScore(state, shooter, b.shotValue, s.kind, false, s.assist, false);
      return true;
    }
    let prob = C.base + C.perBlocking * a.blocking + C.perBlockerHeight * a.height - C.perShooterHeight * attrs(shooter).height;
    if (s.style === 1) prob *= C.styleMult;
    if (!chance(state, clamp(prob, C.min, C.max))) continue;
    swat(state, d, shooter);
    return true;
  }
  return false;
}

function reboundBounce(state: GameState, side: 1 | -1): void {
  const C = SIM.shot;
  const x = ext(state);
  const shooter = state.ball.from;
  const ang = randRange(state, -1.9, 1.9);
  const speed = randRange(state, C.reboundSpeedMin, C.reboundSpeedMax);
  makeLoose(
    state,
    -side * Math.cos(ang) * speed,
    Math.sin(ang) * speed,
    randRange(state, C.reboundUpMin, C.reboundUpMax),
    -1,
  );
  x.reboundLive = true;
  x.reboundTeam = shooter >= 0 ? state.players[shooter].team : -1;
}

/** A dunk that clanks: the ball pops off the rim as a live rebound. */
export function rimReject(state: GameState, shooter: PlayerState): void {
  const side = attackSide(state, shooter.team);
  const hoop = hoopPos(side);
  const b = state.ball;
  b.pos.x = hoop.x;
  b.pos.y = hoop.y;
  b.pos.z = hoop.z + 0.5;
  b.from = shooter.idx;
  b.lastTouch = shooter.idx;
  emit(state, { type: 'rim' });
  emit(state, { type: 'miss', player: shooter.idx, kind: px(state, shooter).shotKind });
  state.hoops[hoopIndex(side)].shake = 0.3;
  resetShotClock(state);
  reboundBounce(state, side);
}

function updateShot(state: GameState): void {
  const x = ext(state);
  const b = state.ball;
  const s = x.shot;
  const g = ballGravity(state);
  s.t++;
  const sec = s.t * SIM.dt;
  b.pos.x = s.sx + s.vx * sec;
  b.pos.y = s.sy + s.vy * sec;
  b.pos.z = s.sz + s.vz * sec - 0.5 * g * sec * sec;
  b.vel.x = s.vx;
  b.vel.y = s.vy;
  b.vel.z = s.vz - g * sec;
  if (s.stage === 0 && checkShotBlocks(state)) return;
  if (s.t < s.T) return;

  const side = b.shotSide;
  const hoop = hoopPos(side);
  const fx = state.hoops[hoopIndex(side)];
  const shooter = state.players[b.from];
  if (s.stage === 0 && s.bank) {
    emit(state, { type: 'backboard' });
    fx.shake = Math.max(fx.shake, 0.15);
    s.stage = 1;
    s.bank = false;
    const t = rimTarget(state, side, s.result, b.pos.x - side * 6, b.pos.y);
    launchShotLeg(state, t.x, t.y, t.z, SIM.shot.bankTicks);
    return;
  }
  if (s.result === 'swish' || (s.result === 'rimIn' && s.stage === 2)) {
    b.pos.x = hoop.x;
    b.pos.y = hoop.y;
    b.pos.z = hoop.z - 0.3;
    b.vel.x *= 0.1;
    b.vel.y *= 0.1;
    b.vel.z = Math.min(b.vel.z, -6);
    awardScore(state, shooter, b.shotValue, s.kind, s.result === 'swish' && s.stage === 0, s.assist, false);
    return;
  }
  if (s.result === 'rimIn') {
    emit(state, { type: 'rim' });
    fx.shake = Math.max(fx.shake, 0.2);
    resetShotClock(state);
    s.stage = 2;
    launchShotLeg(state, hoop.x, hoop.y, hoop.z, SIM.shot.rattleTicks);
    return;
  }
  emit(state, { type: 'miss', player: shooter.idx, kind: s.kind });
  if (s.result === 'rimOut') {
    emit(state, { type: 'rim' });
    fx.shake = Math.max(fx.shake, 0.25);
    resetShotClock(state);
    reboundBounce(state, side);
    return;
  }
  makeLoose(state, b.vel.x * 0.8, b.vel.y * 0.8, b.vel.z, -1);
  x.reboundLive = true;
  x.reboundTeam = shooter.team;
}

function catchPoint(state: GameState, r: PlayerState): { x: number; y: number; z: number } {
  if (r.action === 'oopJump') {
    const side = attackSide(state, r.team);
    return { x: r.pos.x + side * 0.9, y: r.pos.y, z: handZ(r) };
  }
  if (px(state, r).airborne) return { x: r.pos.x, y: r.pos.y, z: handZ(r) - 1 };
  return { x: r.pos.x, y: r.pos.y, z: r.pos.z + SIM.pass.chestHeight };
}

function canReceive(r: PlayerState, lob: boolean): boolean {
  if (lob) return r.action === 'oopJump';
  switch (r.action) {
    case 'free':
    case 'catch':
    case 'land':
    case 'pass':
    case 'steal':
    case 'blockJump':
    case 'spin':
    case 'pumpFake':
    case 'oopJump':
      return true;
    default:
      return false;
  }
}

export function throwPass(
  state: GameState,
  from: PlayerState,
  to: PlayerState,
  lob: boolean,
  kind: '' | 'alleyOop' | 'doubleDunk',
): void {
  const x = ext(state);
  const C = SIM.pass;
  const b = state.ball;
  for (const q of state.players) q.hasBall = false;
  b.mode = 'pass';
  b.holder = -1;
  b.from = from.idx;
  b.to = to.idx;
  b.lastTouch = from.idx;
  b.lastTeam = from.team;
  b.flaming = from.onFire;
  state.possession = from.team;
  const ps = x.pass;
  const tgt = catchPoint(state, to);
  const dist = Math.hypot(tgt.x - b.pos.x, tgt.y - b.pos.y);
  ps.t = 0;
  ps.sx = b.pos.x;
  ps.sy = b.pos.y;
  ps.sz = b.pos.z;
  ps.tx = tgt.x;
  ps.ty = tgt.y;
  ps.tz = tgt.z;
  ps.lob = lob;
  ps.kind = kind;
  ps.rolled = 0;
  if (lob) {
    const remaining = to.actionDur - to.actionTick;
    let n = clamp(Math.round((dist / SIM.oop.lobSpeed) * SIM.tickRate), SIM.oop.lobMinTicks, remaining - SIM.oop.lobCatchMargin);
    if (n < 4) n = Math.max(2, remaining - 1);
    ps.T = n;
    ps.arc = SIM.oop.lobArc;
  } else {
    ps.T = clamp(Math.round((dist / C.speed) * SIM.tickRate), C.minTicks, C.maxTicks);
    ps.arc = dist * C.arcPerFoot;
  }
  emit(state, { type: 'passThrown', player: from.idx, to: to.idx, lob });
}

function tryIntercept(state: GameState): boolean {
  const x = ext(state);
  const b = state.ball;
  const ps = x.pass;
  const C = SIM.pass;
  if (ps.t < 3) return false;
  const passer = state.players[b.from];
  if (hasTrait(passer, 'surePass')) return false;
  for (const d of state.players) {
    if (d.team === passer.team || isDown(d) || isScripted(d)) continue;
    if (d.action === 'stagger' || d.action === 'inbounder' || d.noBallTicks > 0) continue;
    const bit = 1 << d.idx;
    if (ps.rolled & bit) continue;
    const a = attrs(d);
    const dx = px(state, d);
    const swiping = d.action === 'steal' && d.actionTick >= SIM.steal.activeFrom && d.actionTick <= SIM.steal.activeTo + 3;
    const jumping = d.action === 'blockJump' && dx.airborne;
    const active = swiping || jumping;
    const radius = active
      ? C.activeRadius + C.activeRadiusPerStealing * a.stealing
      : C.interceptRadius + C.interceptRadiusPerStealing * a.stealing;
    if (Math.hypot(b.pos.x - d.pos.x, b.pos.y - d.pos.y) > radius) continue;
    const top = jumping ? handZ(d) + 0.3 : d.pos.z + 6.5;
    if (b.pos.z > top || b.pos.z < d.pos.z + 0.5) continue;
    ps.rolled |= bit;
    const prob = active ? C.activeBase + C.activePerStealing * a.stealing : C.interceptBase + C.interceptPerStealing * a.stealing;
    if (!chance(state, prob)) continue;
    giveBall(state, d, 'catch');
    d.stats.steals++;
    passer.stats.turnovers++;
    emit(state, { type: 'steal', player: d.idx, from: passer.idx });
    callout(state, SIM.callouts.steal, d.team, SIM.callouts.stealChance);
    return true;
  }
  return false;
}

function updatePass(state: GameState): void {
  const x = ext(state);
  const b = state.ball;
  const ps = x.pass;
  const r = b.to >= 0 ? state.players[b.to] : null;
  const open = !!r && canReceive(r, ps.lob);
  if (r && open) {
    const tgt = catchPoint(state, r);
    ps.tx = tgt.x;
    ps.ty = tgt.y;
    ps.tz = tgt.z;
  }
  ps.t++;
  const u = Math.min(1, ps.t / ps.T);
  const nx = lerp(ps.sx, ps.tx, u);
  const ny = lerp(ps.sy, ps.ty, u);
  const nz = lerp(ps.sz, ps.tz, u) + ps.arc * 4 * u * (1 - u);
  b.vel.x = (nx - b.pos.x) / SIM.dt;
  b.vel.y = (ny - b.pos.y) / SIM.dt;
  b.vel.z = (nz - b.pos.z) / SIM.dt;
  b.pos.x = nx;
  b.pos.y = ny;
  b.pos.z = nz;
  if (tryIntercept(state)) return;
  if (ps.t < ps.T) return;
  if (r && open) {
    const from = b.from;
    giveBall(state, r, 'catch');
    x.lastPassFrom = from;
    x.lastPassTo = r.idx;
    x.lastPassTick = state.tick;
    const rx = px(state, r);
    if (r.action === 'oopJump') {
      r.action = 'dunk';
      r.oopReady = false;
      rx.shotKind = ps.kind === '' ? 'alleyOop' : ps.kind;
      rx.assistFrom = from;
      rx.blockRolled = 0;
      emit(state, { type: 'shotReleased', player: r.idx, kind: rx.shotKind, value: 2 });
    } else if (r.action === 'free' && !rx.airborne) {
      setAction(state, r, 'catch', SIM.pass.catchTicks);
    }
    return;
  }
  const sp = Math.hypot(b.vel.x, b.vel.y);
  const k = sp > 45 ? 45 / sp : 1;
  makeLoose(state, b.vel.x * k, b.vel.y * k, clamp(b.vel.z, -20, 10), -1);
}

function integrateFree(state: GameState): void {
  const b = state.ball;
  const C = SIM.ball;
  b.vel.z -= ballGravity(state) * SIM.dt;
  b.pos.x += b.vel.x * SIM.dt;
  b.pos.y += b.vel.y * SIM.dt;
  b.pos.z += b.vel.z * SIM.dt;
  if (b.pos.z <= C.radius) {
    b.pos.z = C.radius;
    if (b.vel.z < -C.bounceEventSpeed) {
      emit(state, { type: 'bounce', speed: -b.vel.z });
      b.vel.z = -b.vel.z * C.restitution;
      b.vel.x *= C.floorFriction;
      b.vel.y *= C.floorFriction;
    } else {
      b.vel.z = 0;
      b.vel.x *= C.rollFriction;
      b.vel.y *= C.rollFriction;
    }
  }
}

function canGrab(state: GameState, p: PlayerState): boolean {
  if (p.noBallTicks > 0 || isDown(p) || isScripted(p)) return false;
  return p.action !== 'stagger' && p.action !== 'inbounder' && p.action !== 'shove';
}

function tryPickup(state: GameState): void {
  const x = ext(state);
  const b = state.ball;
  const C = SIM.rebound;
  let best: PlayerState | null = null;
  let bestScore = -Infinity;
  for (const p of state.players) {
    if (!canGrab(state, p)) continue;
    const a = attrs(p);
    const perk = hasPerk(p, 'superRebounder');
    const air = px(state, p).airborne;
    const radius = C.radius + C.radiusPerPower * a.power + (perk ? C.perkRadius : 0);
    const dist = Math.hypot(b.pos.x - p.pos.x, b.pos.y - p.pos.y);
    if (dist > radius) continue;
    const top = air
      ? handZ(p) + (perk ? C.perkReach : 0)
      : p.pos.z + C.groundReachBase + C.groundReachPerHeight * a.height + (perk ? C.perkReach : 0);
    if (b.pos.z > top || b.pos.z < p.pos.z - 0.5) continue;
    const score =
      -dist + C.priorityPerPower * a.power + C.priorityPerWeight * a.weight + C.priorityPerHeight * a.height + (perk ? C.perkPriority : 0) + rand(state) * 0.3;
    if (score > bestScore) {
      bestScore = score;
      best = p;
    }
  }
  if (!best) return;
  const wasRebound = x.reboundLive;
  const offensive = wasRebound && x.reboundTeam === best.team;
  giveBall(state, best, wasRebound ? 'rebound' : 'pickup');
  if (!offensive || state.phase !== 'live') return;
  const me = px(state, best);
  if (!me.airborne || best.action !== 'blockJump' || !me.prevShoot) return;
  const side = attackSide(state, best.team);
  const hoop = hoopPos(side);
  const d = Math.hypot(hoop.x - best.pos.x, hoop.y - best.pos.y);
  const D = SIM.dunk;
  if (d > D.putbackRange) return;
  if (attrs(best).dunking >= D.putbackDunkRating && d <= D.putbackDunkDist) {
    startPutbackDunk(state, best);
    return;
  }
  me.takeX = best.pos.x;
  me.takeY = best.pos.y;
  me.movingShot = false;
  const pt = heldBallPoint(state, best);
  b.pos.x = pt.x;
  b.pos.y = pt.y;
  b.pos.z = pt.z;
  releaseShot(state, best, 'putback', 0, 1);
}

export function updateBall(state: GameState): void {
  const x = ext(state);
  const b = state.ball;
  if (b.mode !== x.lastMode) {
    x.lastMode = b.mode;
    x.modeTicks = 0;
  } else x.modeTicks++;
  switch (b.mode) {
    case 'held':
      updateHeld(state);
      break;
    case 'shot':
      updateShot(state);
      break;
    case 'pass':
      updatePass(state);
      break;
    case 'loose':
      integrateFree(state);
      if (state.phase === 'live') tryPickup(state);
      break;
    case 'dead':
      if (state.phase !== 'tipoff') integrateFree(state);
      break;
  }
  b.spin += Math.hypot(b.vel.x, b.vel.y, b.vel.z) * SIM.dt * 0.8;
  if (b.spin > Math.PI * 2) b.spin -= Math.PI * 2;
}
