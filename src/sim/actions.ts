import { COURT, hoopPos } from '../shared/court';
import type { PadInput } from '../shared/types';
import { NEUTRAL_PAD } from '../shared/types';
import { rimReject, throwPass } from './ball';
import { SIM } from './config';
import { awardScore, makeLoose } from './rules';
import { releaseShot, timingFactor } from './shooting';
import {
  attackSide,
  attrs,
  callout,
  chance,
  clamp,
  dunkRange,
  emit,
  ext,
  hoopIndex,
  isDown,
  isScripted,
  lerp,
  mate,
  playerGravity,
  px,
  rand,
  randRange,
  setAction,
  standReach,
  topSpeed,
} from './state';
import type { AnimId, GameState, PlayerState, ShotKind } from './types';

interface Stick {
  x: number;
  y: number;
  mag: number;
}

function readStick(pad: PadInput): Stick {
  let x = pad.mx;
  let y = pad.my;
  let mag = Math.hypot(x, y);
  if (mag < SIM.move.deadzone) return { x: 0, y: 0, mag: 0 };
  if (mag > 1) {
    x /= mag;
    y /= mag;
    mag = 1;
  }
  return { x, y, mag };
}

function accelTime(p: PlayerState): number {
  const a = attrs(p);
  return SIM.move.accelTime + SIM.move.accelTimePerSpeed * a.speed + SIM.move.accelTimePerWeight * a.weight;
}

export function currentTopSpeed(p: PlayerState): number {
  return topSpeed(p) * (p.turboOn ? SIM.move.turboMult : 1) * (p.hasBall ? SIM.move.carrierMult : 1);
}

function steer(p: PlayerState, stick: Stick, mult: number): void {
  const top = currentTopSpeed(p) * mult;
  const tvx = stick.x * top;
  const tvy = stick.y * top;
  const braking = stick.mag === 0 || tvx * p.vel.x + tvy * p.vel.y < 0;
  const rate = (top / (braking ? SIM.move.stopTime : accelTime(p))) * SIM.dt;
  const dvx = tvx - p.vel.x;
  const dvy = tvy - p.vel.y;
  const d = Math.hypot(dvx, dvy);
  if (d <= rate) {
    p.vel.x = tvx;
    p.vel.y = tvy;
  } else {
    p.vel.x += (dvx / d) * rate;
    p.vel.y += (dvy / d) * rate;
  }
  if (stick.mag > 0) {
    p.dirX = stick.x / stick.mag;
    p.dirY = stick.y / stick.mag;
  }
}

function damp(p: PlayerState, k: number): void {
  p.vel.x *= k;
  p.vel.y *= k;
}

function takeoff(state: GameState, p: PlayerState, apex: number): number {
  const me = px(state, p);
  p.vel.z = Math.sqrt(2 * SIM.jump.gravity * apex);
  me.airborne = true;
  emit(state, { type: 'jump', player: p.idx });
  return Math.ceil((p.vel.z / playerGravity(state)) * SIM.tickRate);
}

function updateTurbo(state: GameState, p: PlayerState, pad: PadInput): void {
  const me = px(state, p);
  const C = SIM.turbo;
  if (me.turboLock > 0) me.turboLock--;
  const free = !!state.setup.modifiers.unlimitedTurbo || p.onFire;
  p.turboOn = pad.turbo && me.turboLock === 0 && p.turbo > 0;
  if (p.turboOn) {
    me.turboIdle = 0;
    if (!free && state.phase === 'live') {
      const eff = C.efficiencyBase + C.efficiencyPerSpeed * attrs(p).speed;
      p.turbo -= SIM.dt / (C.drainSeconds * eff);
      if (p.turbo <= 0) {
        p.turbo = 0;
        p.turboOn = false;
        me.turboLock = C.emptyLockTicks;
        emit(state, { type: 'turboEmpty', player: p.idx });
      }
    }
  } else {
    me.turboIdle++;
    if (me.turboIdle >= C.refillDelayTicks && !pad.turbo) p.turbo = Math.min(1, p.turbo + SIM.dt / C.refillSeconds);
  }
  if (free) p.turbo = Math.max(p.turbo, 0.05);
}

function spendTurbo(state: GameState, p: PlayerState, cost: number): void {
  if (state.setup.modifiers.unlimitedTurbo || p.onFire) return;
  p.turbo = Math.max(0, p.turbo - cost);
}

function setupArc(state: GameState, p: PlayerState, seconds: number): number {
  const me = px(state, p);
  const side = attackSide(state, p.team);
  const hoop = hoopPos(side);
  const d = Math.hypot(hoop.x - p.pos.x, hoop.y - p.pos.y);
  me.sx = p.pos.x;
  me.sy = p.pos.y;
  me.sz = p.pos.z;
  me.ex = hoop.x - side * SIM.dunk.hangBack;
  me.ey = hoop.y + clamp((p.pos.y - hoop.y) * 0.1, -0.6, 0.6);
  me.ez = COURT.rimHeight + SIM.dunk.handAboveRim - standReach(p);
  me.arcH = SIM.dunk.arcBase + SIM.dunk.arcPerFoot * d;
  me.dunkDist = d;
  me.airborne = true;
  me.blockRolled = 0;
  p.facing = side;
  const moon = state.setup.modifiers.moonGravity ? 1.25 : 1;
  return Math.round(seconds * moon * SIM.tickRate);
}

function recentAssist(state: GameState, p: PlayerState): number {
  const x = ext(state);
  return x.lastPassTo === p.idx && state.tick - x.lastPassTick <= SIM.shot.assistWindowTicks ? x.lastPassFrom : -1;
}

function startDunk(state: GameState, p: PlayerState): void {
  const C = SIM.dunk;
  const me = px(state, p);
  const side = attackSide(state, p.team);
  const hoop = hoopPos(side);
  const d = Math.hypot(hoop.x - p.pos.x, hoop.y - p.pos.y);
  const T = setupArc(state, p, clamp(C.timeBase + C.timePerFoot * d, C.timeMin, C.timeMax));
  setAction(state, p, 'dunk', T);
  me.shotKind = 'dunk';
  me.dunkTurbo = p.turboOn;
  me.assistFrom = recentAssist(state, p);
  const style = attrs(p).dunking + (p.turboOn ? C.variantTurboBonus : 0) + d * C.variantPerFoot + rand(state) * C.variantRandom;
  let v = 0;
  while (v < C.variantThresholds.length && style >= C.variantThresholds[v]) v++;
  p.animVariant = v;
  emit(state, { type: 'jump', player: p.idx });
  emit(state, { type: 'shotReleased', player: p.idx, kind: 'dunk', value: 2 });
}

export function startPutbackDunk(state: GameState, p: PlayerState): void {
  const me = px(state, p);
  setupArc(state, p, 0);
  setAction(state, p, 'dunk', SIM.dunk.putbackTicks);
  me.arcH = 0.4;
  me.shotKind = 'putback';
  me.dunkTurbo = false;
  me.assistFrom = -1;
  p.animVariant = 1;
  emit(state, { type: 'shotReleased', player: p.idx, kind: 'putback', value: 2 });
}

function canOop(state: GameState, p: PlayerState): boolean {
  if (state.phase !== 'live' || !p.turboOn) return false;
  const m = mate(state, p);
  if (!m.hasBall || m.action === 'inbounder') return false;
  if (m.action === 'dunk' && px(state, m).shotKind !== 'dunk') return false;
  const side = attackSide(state, p.team);
  const hoop = hoopPos(side);
  if ((p.pos.x - COURT.midX) * side < 0) return false;
  return Math.hypot(hoop.x - p.pos.x, hoop.y - p.pos.y) <= SIM.oop.maxDist;
}

function startOop(state: GameState, p: PlayerState): void {
  const C = SIM.oop;
  const side = attackSide(state, p.team);
  const hoop = hoopPos(side);
  const d = Math.hypot(hoop.x - p.pos.x, hoop.y - p.pos.y);
  const T = setupArc(state, p, clamp(C.timeBase + C.timePerFoot * d, C.timeMin, C.timeMax));
  setAction(state, p, 'oopJump', T);
  const me = px(state, p);
  me.dunkTurbo = true;
  const style = attrs(p).dunking + SIM.dunk.variantTurboBonus + d * SIM.dunk.variantPerFoot + rand(state) * SIM.dunk.variantRandom;
  let v = 0;
  while (v < SIM.dunk.variantThresholds.length && style >= SIM.dunk.variantThresholds[v]) v++;
  p.animVariant = v;
  spendTurbo(state, p, SIM.turbo.jumpCost);
  emit(state, { type: 'jump', player: p.idx });
}

export function toAirFall(state: GameState, p: PlayerState): void {
  const me = px(state, p);
  setAction(state, p, 'land', SIM.jump.dunkLandTicks);
  me.airborne = true;
  p.vel.z = Math.min(p.vel.z, 2);
  p.vel.x *= 0.5;
  p.vel.y *= 0.5;
}

function startBlockJump(state: GameState, p: PlayerState): void {
  const J = SIM.jump;
  const a = attrs(p);
  let apex = J.blockApexBase + J.blockApexPerBlocking * a.blocking + J.blockApexPerHeight * a.height;
  if (p.turboOn) {
    apex *= J.turboApexMult;
    spendTurbo(state, p, SIM.turbo.jumpCost);
  }
  damp(p, J.jumpCarry);
  setAction(state, p, 'blockJump');
  p.actionDur = 2 * takeoff(state, p, apex);
}

function startShot(state: GameState, p: PlayerState, stick: Stick): void {
  const S = SIM.shot;
  const D = SIM.dunk;
  const me = px(state, p);
  const side = attackSide(state, p.team);
  const hoop = hoopPos(side);
  const hx = hoop.x - p.pos.x;
  const hy = hoop.y - p.pos.y;
  const d = Math.hypot(hx, hy);
  const ux = d > 0.01 ? hx / d : side;
  const uy = d > 0.01 ? hy / d : 0;
  const speed = Math.hypot(p.vel.x, p.vel.y);
  const toward = stick.mag > 0 ? (stick.x * ux + stick.y * uy) / stick.mag : 0;
  const movingToward = stick.mag > 0 ? toward > 0.35 : p.vel.x * ux + p.vel.y * uy > 3;
  const across = stick.mag > 0.5 && Math.abs(toward) < 0.45;
  const behindRim = hx * side < -0.5;
  const range = dunkRange(p, p.turboOn);

  me.released = false;
  me.takeX = p.pos.x;
  me.takeY = p.pos.y;
  me.blockRolled = 0;
  me.movingShot = speed > S.movingSpeed;
  p.facing = Math.abs(hx) > 0.5 ? (hx > 0 ? 1 : -1) : side;

  if (range > 0 && d <= range && !behindRim && (movingToward || d <= D.closeDist) && !(across && d > D.closeDist)) {
    startDunk(state, p);
    return;
  }
  if (d <= S.layupRange && !across) {
    setAction(state, p, 'layup');
    me.shotKind = 'layup';
    me.shotStyle = 0;
    me.gather = 0;
    const tA = takeoff(state, p, SIM.jump.layupApex);
    const v = clamp((d - 1.8) / (tA * SIM.dt), 0, 20);
    p.vel.x = ux * v;
    p.vel.y = uy * v;
    me.bestTick = Math.max(4, tA - 2);
    me.firstTick = 6;
    me.lastTick = me.bestTick;
    p.actionDur = 2 * tA;
    return;
  }
  const hook = across && d <= S.hookRange;
  const standing = !hook && speed < 3;
  setAction(state, p, hook ? 'hook' : 'jumpShot');
  me.shotKind = hook ? 'hook' : 'jumpShot';
  me.shotStyle = hook ? 0 : toward > 0.5 ? 2 : toward < -0.5 ? 1 : 0;
  me.gather = standing ? S.gatherTicks : 0;
  const tA = Math.ceil((Math.sqrt(2 * SIM.jump.gravity * SIM.jump.shotApex) / playerGravity(state)) * SIM.tickRate);
  me.bestTick = me.gather + tA;
  me.firstTick = me.gather + S.firstReleaseTicks;
  me.lastTick = me.gather + Math.round(tA * (1 + S.lateReleaseFraction));
  p.actionDur = me.gather + 2 * tA;
}

function doPass(state: GameState, p: PlayerState): void {
  const me = px(state, p);
  const m = mate(state, p);
  const lob = m.oopReady && m.action === 'oopJump';
  const wasDunk = p.action === 'dunk';
  throwPass(state, p, m, lob, lob ? (wasDunk ? 'doubleDunk' : 'alleyOop') : '');
  if (wasDunk) {
    toAirFall(state, p);
    return;
  }
  if (me.airborne) {
    me.released = true;
    return;
  }
  setAction(state, p, 'pass', SIM.pass.actionTicks);
  const dx = m.pos.x - p.pos.x;
  if (Math.abs(dx) > 1) p.facing = dx > 0 ? 1 : -1;
}

function startSteal(state: GameState, p: PlayerState): void {
  setAction(state, p, 'steal', SIM.steal.actionTicks);
  px(state, p).stealCd = SIM.steal.cooldownTicks;
  emit(state, { type: 'swipe', player: p.idx });
}

function startShove(state: GameState, p: PlayerState, stick: Stick, elbow: boolean): void {
  const C = SIM.shove;
  const me = px(state, p);
  setAction(state, p, 'shove', elbow ? C.elbowTicks : C.actionTicks);
  me.shoveCd = C.cooldownTicks;
  me.elbow = elbow;
  spendTurbo(state, p, elbow ? SIM.turbo.elbowCost : SIM.turbo.shoveCost);
  if (elbow) {
    damp(p, 0.3);
    return;
  }
  if (stick.mag === 0) {
    let best: PlayerState | null = null;
    let bestD = 7;
    for (const q of state.players) {
      if (q.team === p.team) continue;
      const d = Math.hypot(q.pos.x - p.pos.x, q.pos.y - p.pos.y);
      if (d < bestD) {
        bestD = d;
        best = q;
      }
    }
    if (best && bestD > 0.01) {
      p.dirX = (best.pos.x - p.pos.x) / bestD;
      p.dirY = (best.pos.y - p.pos.y) / bestD;
    }
  } else {
    p.dirX = stick.x / stick.mag;
    p.dirY = stick.y / stick.mag;
  }
}

function applyShove(state: GameState, shover: PlayerState, target: PlayerState, elbow: boolean): void {
  const C = SIM.shove;
  const a = attrs(shover);
  const t = attrs(target);
  const force =
    C.forceBase + C.forcePerPower * a.power + C.forcePerWeight * a.weight + (shover.turboOn ? C.turboForce : 0) + randRange(state, -C.forceRandom, C.forceRandom);
  const resist = C.resistBase + C.resistPerWeight * t.weight + C.resistPerPower * t.power;
  const diff = force - resist;
  const knock = chance(state, clamp(C.knockBase + C.knockPerDiff * diff, C.knockMin, C.knockMax) * (elbow ? C.elbowKnockMult : 1));
  let dx = target.pos.x - shover.pos.x;
  let dy = target.pos.y - shover.pos.y;
  const n = Math.hypot(dx, dy) || 1;
  dx /= n;
  dy /= n;
  const hadBall = target.hasBall;
  const tx = px(state, target);
  const wasScripted = isScripted(target);
  const push = knock ? C.pushSpeed : C.staggerPushSpeed;
  target.vel.x = dx * push;
  target.vel.y = dy * push;
  if (wasScripted) target.vel.z = 0;
  setAction(state, target, knock ? 'fall' : 'stagger', knock ? C.fallTicks : C.staggerTicks);
  if (wasScripted) tx.airborne = true;
  shover.stats.shoves++;
  emit(state, { type: 'shove', player: shover.idx, target: target.idx, knockdown: knock });
  if (knock) callout(state, SIM.callouts.knockdown, shover.team, SIM.callouts.knockdownChance);
  if (!hadBall || state.phase !== 'live') return;
  const strip = knock
    ? C.stripOnFall - C.stripOnFallPerPower * t.power
    : C.stripOnStagger - C.stripOnStaggerPerPower * t.power + C.stripPerShoverPower * a.power;
  if (!chance(state, clamp(strip, 0.02, 0.98))) return;
  target.stats.turnovers++;
  makeLoose(state, dx * 6 + randRange(state, -3, 3), dy * 6 + randRange(state, -3, 3), randRange(state, 3, 7), target.idx);
  state.ball.lastTouch = target.idx;
}

function shoveTargets(state: GameState, p: PlayerState): void {
  const C = SIM.shove;
  const me = px(state, p);
  if (me.hitDone) return;
  const cx = p.pos.x + (me.elbow ? 0 : p.dirX * C.frontOffset);
  const cy = p.pos.y + (me.elbow ? 0 : p.dirY * C.frontOffset);
  const radius = me.elbow ? C.elbowRadius : C.radius;
  for (const q of state.players) {
    if (q.team === p.team || isDown(q) || q.action === 'inbounder' || q.action === 'hang') continue;
    if (q.pos.z > C.maxTargetZ) continue;
    if (Math.hypot(q.pos.x - cx, q.pos.y - cy) > radius) continue;
    me.hitDone = true;
    applyShove(state, p, q, me.elbow);
    if (!me.elbow) return;
  }
}

function stealAttempt(state: GameState, p: PlayerState): void {
  const C = SIM.steal;
  const me = px(state, p);
  const b = state.ball;
  if (me.hitDone || state.phase !== 'live' || b.mode !== 'held') return;
  const h = state.players[b.holder];
  if (h.team === p.team || h.action === 'inbounder' || h.action === 'hang') return;
  if (h.pos.z > C.maxCarrierZ || Math.abs(h.pos.z - p.pos.z) > C.maxCarrierZ) return;
  const a = attrs(p);
  const dx = p.pos.x - h.pos.x;
  const dy = p.pos.y - h.pos.y;
  const d = Math.hypot(dx, dy);
  if (d > C.reach + C.reachPerStealing * a.stealing) return;
  me.hitDone = true;
  if (h.action === 'spin' || h.action === 'shove' || h.action === 'dunk') return;
  let prob = C.base + C.perStealing * a.stealing - C.perCarrierPower * attrs(h).power;
  const front = d > 0.01 ? (dx * h.dirX + dy * h.dirY) / d : 1;
  if (front < -0.3) prob *= C.behindMult;
  else if (front < 0.3) prob *= C.sideMult;
  if (h.turboOn) prob *= C.turboProtectMult;
  if (px(state, h).airborne) prob *= C.airborneMult;
  else if (Math.hypot(h.vel.x, h.vel.y) < 2) prob *= C.standingMult;
  if (!chance(state, clamp(prob, C.min, C.max))) return;
  p.stats.steals++;
  h.stats.turnovers++;
  emit(state, { type: 'steal', player: p.idx, from: h.idx });
  callout(state, SIM.callouts.steal, p.team, SIM.callouts.stealChance);
  const nx = d > 0.01 ? dx / d : p.dirX;
  const ny = d > 0.01 ? dy / d : p.dirY;
  const hx = px(state, h);
  if (hx.airborne && !hx.released) hx.released = true;
  makeLoose(state, nx * C.pokeSpeed * 0.3 + p.vel.x * 0.5, ny * C.pokeSpeed * 0.3 + p.vel.y * 0.5, 4, h.idx);
  state.ball.lastTouch = p.idx;
  if (chance(state, C.cleanChance)) {
    state.ball.pos.x = p.pos.x;
    state.ball.pos.y = p.pos.y;
    state.ball.pos.z = p.pos.z + 3;
    state.ball.vel.x = state.ball.vel.y = state.ball.vel.z = 0;
  } else {
    state.ball.vel.x = -ny * C.pokeSpeed * (chance(state, 0.5) ? 1 : -1) + nx * 3;
    state.ball.vel.y = nx * C.pokeSpeed * (chance(state, 0.5) ? 1 : -1) + ny * 3;
    p.noBallTicks = Math.max(p.noBallTicks, 6);
  }
}

function slam(state: GameState, p: PlayerState): void {
  const D = SIM.dunk;
  const me = px(state, p);
  const side = attackSide(state, p.team);
  const hoop = hoopPos(side);
  const fx = state.hoops[hoopIndex(side)];
  const a = attrs(p);
  p.stats.fga++;
  const coop = me.shotKind !== 'dunk';
  let prob = 1;
  let poster = false;
  if (!coop) {
    const comfort = Math.max(D.closeDist, dunkRange(p, me.dunkTurbo) * D.comfortFraction);
    prob -= Math.max(0, me.dunkDist - comfort) * D.failPerFoot;
  }
  for (const q of state.players) {
    if (q.team === p.team || q.action !== 'blockJump' || !px(state, q).airborne) continue;
    if (Math.hypot(q.pos.x - hoop.x, q.pos.y - hoop.y) > D.contestRadius) continue;
    poster = true;
    prob -= Math.max(0, D.contestBase + D.contestPerBlocking * attrs(q).blocking - D.contestPerDunking * a.dunking);
  }
  if (p.onFire) prob = 1;
  p.pos.x = me.ex;
  p.pos.y = me.ey;
  p.pos.z = me.ez;
  p.vel.x = p.vel.y = p.vel.z = 0;
  if (!chance(state, Math.max(D.minSuccess, prob))) {
    rimReject(state, p);
    toAirFall(state, p);
    return;
  }
  const b = state.ball;
  b.pos.x = hoop.x;
  b.pos.y = hoop.y;
  b.pos.z = hoop.z - 0.4;
  b.vel.x = b.vel.y = 0;
  b.vel.z = -14;
  b.from = p.idx;
  const flashy = p.animVariant >= 3;
  emit(state, { type: 'rim' });
  fx.shake = 0.5;
  setAction(state, p, 'hang', flashy ? D.flashyHangTicks : D.hangTicks);
  awardScore(state, p, 2, me.shotKind, false, me.assistFrom, true, flashy, poster);
}

function runScripted(state: GameState, p: PlayerState): void {
  const me = px(state, p);
  const t = p.actionTick + 1;
  const T = Math.max(1, p.actionDur);
  const u = Math.min(1, t / T);
  const nx = lerp(me.sx, me.ex, u);
  const ny = lerp(me.sy, me.ey, u);
  const nz = Math.max(0, lerp(me.sz, me.ez, u) + me.arcH * 4 * u * (1 - u));
  p.vel.x = (nx - p.pos.x) / SIM.dt;
  p.vel.y = (ny - p.pos.y) / SIM.dt;
  p.vel.z = (nz - p.pos.z) / SIM.dt;
  p.pos.x = nx;
  p.pos.y = ny;
  p.pos.z = nz;
  if (p.action === 'oopJump') {
    const m = mate(state, p);
    const ready = t >= SIM.oop.readyFromTick && T - t >= SIM.oop.readyCloseTicks && m.hasBall && state.phase === 'live';
    if (ready && !p.oopReady) emit(state, { type: 'oopCall', player: p.idx });
    p.oopReady = ready;
    const lobComing = state.ball.mode === 'pass' && state.ball.to === p.idx;
    if (t >= T && !lobComing) toAirFall(state, p);
    else if (t >= T + 3) toAirFall(state, p);
    return;
  }
  if (!p.hasBall) {
    toAirFall(state, p);
    return;
  }
  if (t >= T) slam(state, p);
}

function defenderAdjacent(state: GameState, p: PlayerState): boolean {
  for (const q of state.players) {
    if (q.team === p.team || isDown(q)) continue;
    if (Math.hypot(q.pos.x - p.pos.x, q.pos.y - p.pos.y) <= SIM.shove.elbowRadius + 1) return true;
  }
  return false;
}

function handleCommands(state: GameState, p: PlayerState, pad: PadInput, stick: Stick, pressPass: boolean, doubleTap: boolean): void {
  const me = px(state, p);
  const act = p.action;
  if (state.phase === 'periodEnd' || state.phase === 'final') return;
  if (state.phase === 'tipoff' && (p.idx & 1) === 0) {
    if (me.bufShoot > 0 && act === 'free') {
      me.bufShoot = 0;
      setAction(state, p, 'tipJump');
      p.actionDur = 2 * takeoff(state, p, SIM.jump.tipApex);
    }
    return;
  }
  if (act === 'inbounder') {
    const R = SIM.rules;
    if (state.phase === 'inbound' && ((pressPass && state.phaseTick >= R.inboundMinTicks) || state.phaseTick >= R.inboundAutoTicks)) {
      me.bufPass = 0;
      state.phase = 'live';
      state.phaseTick = 0;
      throwPass(state, p, mate(state, p), false, '');
      ext(state).clockHold = true;
      ext(state).ballInCourt = false;
      setAction(state, p, 'pass', SIM.pass.actionTicks);
    }
    return;
  }
  if (p.hasBall && pressPass && state.phase === 'live') {
    const airShot = (act === 'jumpShot' || act === 'hook' || act === 'layup') && !me.released;
    if (act === 'dunk' || airShot || (act === 'blockJump' && me.airborne) || (act === 'land' && me.airborne)) {
      me.bufPass = 0;
      doPass(state, p);
      return;
    }
  }
  const canAct =
    act === 'free' || act === 'catch' || (act === 'pass' && p.actionTick >= SIM.pass.interruptTicks) || (act === 'pumpFake' && p.actionTick >= 6);
  if (!canAct || me.airborne) return;

  if (p.hasBall) {
    if (state.phase !== 'live') return;
    if (me.bufPass > 0) {
      me.bufPass = 0;
      if (p.turboOn && me.shoveCd === 0 && !mate(state, p).oopReady && defenderAdjacent(state, p)) startShove(state, p, stick, true);
      else doPass(state, p);
    } else if (me.bufShoot > 0) {
      me.bufShoot = 0;
      startShot(state, p, stick);
    } else if (doubleTap && me.spinCd === 0 && Math.hypot(p.vel.x, p.vel.y) >= SIM.spin.minSpeed) {
      const sp = currentTopSpeed(p) * SIM.spin.speedMult;
      const dx = stick.mag > 0 ? stick.x / stick.mag : p.dirX;
      const dy = stick.mag > 0 ? stick.y / stick.mag : p.dirY;
      p.vel.x = dx * sp;
      p.vel.y = dy * sp;
      p.dirX = dx;
      p.dirY = dy;
      me.spinCd = SIM.spin.cooldownTicks;
      spendTurbo(state, p, SIM.turbo.spinCost);
      setAction(state, p, 'spin', SIM.spin.actionTicks);
    }
    return;
  }
  if (me.bufShoot > 0) {
    me.bufShoot = 0;
    if (canOop(state, p)) startOop(state, p);
    else startBlockJump(state, p);
    return;
  }
  if (me.bufPass > 0) {
    const offense = state.possession === p.team && state.phase !== 'deadball';
    if (offense) {
      me.bufPass = 0;
      me.callForBall = SIM.pass.callTicks;
    } else if (p.turboOn && me.shoveCd === 0) {
      me.bufPass = 0;
      startShove(state, p, stick, false);
    } else if (!p.turboOn && me.stealCd === 0) {
      me.bufPass = 0;
      startSteal(state, p);
    }
  }
}

function runAction(state: GameState, p: PlayerState, pad: PadInput, stick: Stick): void {
  const me = px(state, p);
  const t = p.actionTick;
  switch (p.action) {
    case 'free':
      steer(p, stick, 1);
      break;
    case 'catch':
      steer(p, stick, 1);
      if (t >= p.actionDur) setAction(state, p, 'free');
      break;
    case 'celebrate':
      damp(p, 0.8);
      break;
    case 'land':
      if (me.airborne) break;
      steer(p, stick, 0.6);
      if (t >= p.actionDur) setAction(state, p, 'free');
      break;
    case 'jumpShot':
    case 'hook': {
      if (t < me.gather) {
        damp(p, 0.7);
        if (!pad.shoot) setAction(state, p, 'pumpFake', SIM.shot.pumpFakeTicks);
        break;
      }
      if (t === me.gather) {
        const S = SIM.shot;
        const side = attackSide(state, p.team);
        const hoop = hoopPos(side);
        const d = Math.hypot(hoop.x - p.pos.x, hoop.y - p.pos.y) || 1;
        const ux = (hoop.x - p.pos.x) / d;
        const uy = (hoop.y - p.pos.y) / d;
        if (p.action === 'hook') damp(p, 0.6);
        else if (me.shotStyle === 1) {
          p.vel.x = -ux * S.fadeSpeed;
          p.vel.y = -uy * S.fadeSpeed;
        } else if (me.shotStyle === 2) {
          damp(p, S.leanCarry);
          const along = p.vel.x * ux + p.vel.y * uy;
          if (along < 4) {
            p.vel.x += ux * (4 - along);
            p.vel.y += uy * (4 - along);
          }
        } else damp(p, S.setCarry);
        me.takeX = p.pos.x;
        me.takeY = p.pos.y;
        takeoff(state, p, SIM.jump.shotApex);
      }
      if (!me.released && p.hasBall && t >= me.firstTick && (!pad.shoot || t >= me.lastTick)) {
        releaseShot(state, p, me.shotKind, me.shotStyle, timingFactor(attrs(p).shooting, t, me.bestTick));
      }
      break;
    }
    case 'layup':
      if (!me.released && p.hasBall && (t >= me.bestTick || (!pad.shoot && t >= me.firstTick))) {
        releaseShot(state, p, 'layup', 0, 1);
      }
      break;
    case 'dunk':
    case 'oopJump':
      runScripted(state, p);
      break;
    case 'hang':
      p.vel.x = p.vel.y = p.vel.z = 0;
      if (t >= p.actionDur) {
        toAirFall(state, p);
        p.vel.z = 0;
      }
      break;
    case 'pass':
      steer(p, stick, SIM.pass.moveMult);
      if (t >= p.actionDur) setAction(state, p, 'free');
      break;
    case 'pumpFake':
      damp(p, 0.6);
      if (t >= p.actionDur) setAction(state, p, 'free');
      break;
    case 'spin':
      if (t >= p.actionDur) setAction(state, p, 'free');
      break;
    case 'steal':
      steer(p, stick, SIM.steal.moveMult);
      if (t >= SIM.steal.activeFrom && t <= SIM.steal.activeTo) stealAttempt(state, p);
      if (t >= p.actionDur) setAction(state, p, 'free');
      break;
    case 'shove': {
      const C = SIM.shove;
      if (me.elbow) damp(p, 0.8);
      else if (t <= C.activeTo) {
        p.vel.x = p.dirX * C.lungeSpeed;
        p.vel.y = p.dirY * C.lungeSpeed;
      } else damp(p, 0.75);
      if (t >= C.activeFrom && t <= C.activeTo) shoveTargets(state, p);
      if (t >= p.actionDur) setAction(state, p, 'free');
      break;
    }
    case 'blockJump':
    case 'tipJump':
      if (state.phase === 'tipoff' && p.action === 'tipJump') {
        p.vel.x = p.vel.y = 0;
      } else {
        p.vel.x += stick.x * SIM.move.airControl * SIM.dt;
        p.vel.y += stick.y * SIM.move.airControl * SIM.dt;
      }
      break;
    case 'stagger':
      if (!me.airborne) damp(p, 0.88);
      if (t >= p.actionDur) setAction(state, p, 'free');
      break;
    case 'fall':
      if (!me.airborne) damp(p, 0.9);
      if (t >= p.actionDur && !me.airborne) setAction(state, p, 'getUp', SIM.shove.getUpTicks);
      break;
    case 'getUp':
      p.vel.x = p.vel.y = 0;
      if (t >= p.actionDur) setAction(state, p, 'free');
      break;
    case 'inbounder':
      p.vel.x = p.vel.y = p.vel.z = 0;
      break;
  }
}

function integrate(state: GameState, p: PlayerState): void {
  const me = px(state, p);
  const M = SIM.move;
  if (isScripted(p) || p.action === 'inbounder') return;
  p.pos.x += p.vel.x * SIM.dt;
  p.pos.y += p.vel.y * SIM.dt;
  if (me.airborne) {
    const before = p.vel.z;
    p.vel.z -= playerGravity(state) * SIM.dt;
    p.pos.z += p.vel.z * SIM.dt;
    if (p.pos.z <= 0 && p.vel.z <= 0) {
      p.pos.z = 0;
      p.vel.z = 0;
      me.airborne = false;
      emit(state, { type: 'land', player: p.idx });
      if (p.action !== 'fall' && p.action !== 'stagger') {
        setAction(state, p, 'land', before < -14 ? SIM.jump.dunkLandTicks : SIM.jump.landTicks);
      }
    }
  } else {
    p.pos.z = 0;
    p.vel.z = 0;
  }
  p.pos.x = clamp(p.pos.x, M.minX, M.maxX);
  p.pos.y = clamp(p.pos.y, M.minY, M.maxY);
}

function collide(state: GameState): void {
  const M = SIM.move;
  const ps = state.players;
  for (let i = 0; i < ps.length; i++) {
    for (let j = i + 1; j < ps.length; j++) {
      const a = ps[i];
      const b = ps[j];
      if (isScripted(a) || isScripted(b) || isDown(a) || isDown(b)) continue;
      if (Math.abs(a.pos.z - b.pos.z) > 2.5) continue;
      const aa = attrs(a);
      const ab = attrs(b);
      const min = 2 * M.bodyRadius + M.radiusPerWeight * (aa.weight + ab.weight);
      let dx = b.pos.x - a.pos.x;
      let dy = b.pos.y - a.pos.y;
      let d = Math.hypot(dx, dy);
      if (d >= min) continue;
      if (d < 0.001) {
        dx = i < j ? 1 : -1;
        dy = 0;
        d = 1;
      }
      const ma = a.action === 'inbounder' ? 1e6 : 1 + M.massPerWeight * aa.weight + M.massPerPower * aa.power;
      const mb = b.action === 'inbounder' ? 1e6 : 1 + M.massPerWeight * ab.weight + M.massPerPower * ab.power;
      const overlap = (min - d) * 0.6;
      const sa = mb / (ma + mb);
      const sb = ma / (ma + mb);
      a.pos.x -= (dx / d) * overlap * sa;
      a.pos.y -= (dy / d) * overlap * sa;
      b.pos.x += (dx / d) * overlap * sb;
      b.pos.y += (dy / d) * overlap * sb;
    }
  }
}

function pickAnim(state: GameState, p: PlayerState): AnimId {
  const me = px(state, p);
  if (state.phase === 'final') {
    const lead = state.score[0] > state.score[1] ? 0 : 1;
    if (!me.airborne && p.action === 'free') return p.team === lead ? 'celebrate' : 'dejected';
  }
  const speed = Math.hypot(p.vel.x, p.vel.y);
  switch (p.action) {
    case 'free':
      if (p.hasBall) return speed > 1.5 ? (p.turboOn ? 'dribbleTurbo' : 'dribbleRun') : 'dribbleStand';
      if (speed > 1.5) return p.turboOn ? 'runTurbo' : 'run';
      return state.phase === 'live' && state.possession >= 0 && state.possession !== p.team ? 'defend' : 'stand';
    case 'jumpShot':
      return me.shotStyle === 1 ? 'fadeaway' : me.shotStyle === 2 ? 'leaner' : 'jumpShot';
    case 'oopJump':
      return 'oopReach';
    case 'pass':
      return me.airborne ? 'passOverhead' : 'pass';
    case 'tipJump':
      return 'blockJump';
    case 'inbounder':
      return 'holdBall';
    case 'land':
      return me.airborne && p.hasBall ? 'holdBall' : 'land';
    default:
      return p.action as AnimId;
  }
}

function updateAnim(state: GameState, p: PlayerState): void {
  const anim = pickAnim(state, p);
  if (anim !== p.anim) {
    p.anim = anim;
    p.animT = 0;
  } else p.animT += SIM.dt;
  const looping = p.action === 'free' || p.action === 'inbounder' || p.action === 'celebrate';
  p.animDur = looping ? 0 : p.actionDur * SIM.dt;
  if (p.action !== 'dunk' && p.action !== 'oopJump' && p.action !== 'hang') p.animVariant = 0;
}

function updateFacing(state: GameState, p: PlayerState): void {
  if (isScripted(p) || p.action === 'jumpShot' || p.action === 'hook' || p.action === 'layup') return;
  const moving = Math.hypot(p.vel.x, p.vel.y) > 2;
  if (p.action === 'free' && !moving && !p.hasBall) {
    const dx = state.ball.pos.x - p.pos.x;
    if (Math.abs(dx) > 1.5) p.facing = dx > 0 ? 1 : -1;
    return;
  }
  if (p.action === 'free' && !moving && p.hasBall) {
    p.facing = attackSide(state, p.team);
    return;
  }
  if (Math.abs(p.dirX) > 0.25 && (p.action === 'free' || p.action === 'catch' || p.action === 'spin' || p.action === 'shove' || p.action === 'steal')) {
    p.facing = p.dirX > 0 ? 1 : -1;
  }
}

function autoRunPad(state: GameState, p: PlayerState): PadInput | null {
  const x = ext(state);
  if (!px(state, p).autoRun || state.phase !== 'deadball' || !x.nextInbound) return null;
  const dx = x.nextInbound.x - p.pos.x;
  const dy = x.nextInbound.y - p.pos.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return { ...NEUTRAL_PAD };
  return { mx: dx / d, my: dy / d, turbo: false, shoot: false, pass: false };
}

export function updatePlayers(state: GameState, inputs: readonly PadInput[]): void {
  const frozen = state.phase === 'periodEnd' || state.phase === 'final';
  for (const p of state.players) {
    const me = px(state, p);
    const raw = inputs[p.idx] ?? NEUTRAL_PAD;
    const pad = frozen ? NEUTRAL_PAD : (autoRunPad(state, p) ?? raw);
    const tipLocked = state.phase === 'tipoff' && (p.idx & 1) === 0;
    const stick = tipLocked ? { x: 0, y: 0, mag: 0 } : readStick(pad);
    if (me.stealCd > 0) me.stealCd--;
    if (me.shoveCd > 0) me.shoveCd--;
    if (me.spinCd > 0) me.spinCd--;
    if (me.callForBall > 0) me.callForBall--;
    if (me.bufShoot > 0) me.bufShoot--;
    if (me.bufPass > 0) me.bufPass--;
    if (p.noBallTicks > 0) p.noBallTicks--;

    const pressShoot = pad.shoot && !me.prevShoot;
    const pressPass = pad.pass && !me.prevPass;
    const pressTurbo = pad.turbo && !me.prevTurbo;
    updateTurbo(state, p, pad);
    let doubleTap = false;
    if (pressTurbo) {
      doubleTap = state.tick - me.lastTurboPress <= SIM.spin.tapWindowTicks;
      me.lastTurboPress = doubleTap ? -999 : state.tick;
    }
    if (pressShoot) me.bufShoot = SIM.move.inputBufferTicks;
    if (pressPass) me.bufPass = SIM.move.inputBufferTicks;

    handleCommands(state, p, pad, stick, pressPass, doubleTap);
    runAction(state, p, pad, stick);
    p.actionTick++;
    me.prevShoot = raw.shoot && !frozen;
    me.prevPass = raw.pass && !frozen;
    me.prevTurbo = raw.turbo && !frozen;
  }
  for (const p of state.players) integrate(state, p);
  collide(state);
  for (const p of state.players) {
    updateFacing(state, p);
    updateAnim(state, p);
  }
  for (let i = 0; i < 2; i++) {
    const hoop = hoopPos(i === 1 ? 1 : -1);
    state.hoops[i].hung = state.players.some((p) => p.action === 'hang' && Math.abs(p.pos.x - hoop.x) < 3);
  }
}
