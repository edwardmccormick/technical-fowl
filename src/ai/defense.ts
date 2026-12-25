import { COURT } from '../shared/court';
import { dunkRangeOf, SIM } from '../sim/index';
import { ballGravity, playerGravity, standReach } from '../sim/state';
import { AI_CONFIG } from './config';
import {
  clamp,
  dist,
  gauss,
  inCourt,
  isOut,
  lane,
  moveTo,
  perSecond,
  press,
  rimOf,
  steer,
  toward,
  useTurbo,
  type Ctx,
  type Point,
  type Seen,
} from './context';

const D = AI_CONFIG.defense;
const R = AI_CONFIG.rebound;

function aggressionMult(c: Ctx): number {
  return D.aggressionBase + D.aggressionScale * c.style.aggression;
}

/** Both teammates call this in the same tick and must get the same answer, so it reads true positions. */
function assign(c: Ctx): number {
  const { state, team, p } = c;
  const first = p.team * 2;
  if (team.tick !== state.tick) {
    team.tick = state.tick;
    const oppFirst = (1 - p.team) * 2;
    const cost = (own: number, opp: number) => {
      const a = state.players[own];
      const o = state.players[opp];
      const spot = toward(o.pos, c.ownHoop, 4);
      const down = a.action === 'fall' || a.action === 'getUp' || a.action === 'hang' ? 14 : 0;
      return (dist(a.pos, spot) + down) * (o.hasBall ? 1.3 : 1);
    };
    const straight = cost(first, oppFirst) + cost(first + 1, oppFirst + 1);
    const crossed = cost(first, oppFirst + 1) + cost(first + 1, oppFirst);
    const isStraight = team.guard[0] === oppFirst;
    const swap = isStraight ? crossed < straight - D.switchMargin : straight < crossed - D.switchMargin;
    const useStraight = swap ? !isStraight : isStraight;
    team.guard = useStraight ? [oppFirst, oppFirst + 1] : [oppFirst + 1, oppFirst];
  }
  return team.guard[p.idx & 1];
}

function guardNoise(c: Ctx): Point {
  const { mind, state, rng, skill } = c;
  if (state.tick >= mind.guardOffsetUntil) {
    mind.guardOffset = { x: gauss(rng) * skill.guardError, y: gauss(rng) * skill.guardError };
    mind.guardOffsetUntil = state.tick + rng.int(40, 90);
  }
  return mind.guardOffset;
}

function jump(c: Ctx, key: number): void {
  c.out.turbo = c.p.turbo > 0.08;
  c.out.pass = false;
  press(c, 'shoot');
  if (c.out.shoot) c.mind.jumped = key;
}

function rollFor(c: Ctx, key: number): number {
  if (Math.abs(c.mind.rollKey - key) > 2) {
    c.mind.rollKey = key;
    c.mind.roll = c.rng.next();
  }
  return c.mind.roll;
}

function contestShot(c: Ctx, man: Seen): boolean {
  const { state, p, mind, skill, attrs } = c;
  if (p.action !== 'free') return false;
  const jumper = man.action === 'jumpShot' || man.action === 'hook' || man.action === 'layup';
  const dunk = man.action === 'dunk' || man.action === 'oopJump';
  if (!jumper && !dunk && man.action !== 'pumpFake') return false;
  const key = state.tick - Math.round(skill.reactTicks) - man.actionTick;
  if (Math.abs(mind.jumped - key) <= 2) return false;
  const will = rollFor(c, key) < skill.blockTry * (0.6 + 0.07 * attrs.blocking);

  if (dunk) {
    const live = state.players[man.idx];
    const remaining = Math.max(0, live.actionDur - live.actionTick);
    const share = remaining > 0 ? clamp(D.dunkLeadTicks / remaining, 0, 1) : 1;
    const meet = { x: man.x + (c.ownHoop.x - man.x) * share, y: man.y + (c.ownHoop.y - man.y) * share };
    if (will && dist(p.pos, meet) < D.dunkContestDist && remaining < 30 && remaining > 4) {
      steer(c, meet.x - p.pos.x, meet.y - p.pos.y);
      jump(c, key);
      return true;
    }
    const rim = { x: c.ownHoop.x + c.side * 1.8, y: c.ownHoop.y };
    moveTo(c, toward(rim, man, 1), 0.5);
    useTurbo(c, true, 0.1, 0.05);
    return true;
  }

  const d = dist(p.pos, man);
  if (d > D.contestDist) return false;
  const sure = man.z > 0.4;
  if (will && man.action !== 'pumpFake' && (sure || mind.roll > skill.fakeDiscipline * skill.blockTry)) {
    steer(c, man.x - p.pos.x, man.y - p.pos.y);
    jump(c, key);
    return true;
  }
  moveTo(c, toward(man, c.ownHoop, 2), 0.5);
  return true;
}

function harass(c: Ctx, man: Seen, manToRim: number): boolean {
  const { state, p, mind, rng, skill } = c;
  if (p.action !== 'free' || man.z > 1.5) return false;
  const d = dist(p.pos, man);
  const rage = aggressionMult(c);
  if (d < D.shoveReach && p.turbo > D.shoveTurboMin && state.tick >= mind.nextShove) {
    const threat = manToRim < dunkRangeOf(state, man.idx, true) + D.rimThreatMargin;
    const closing = man.vx * (c.ownHoop.x - man.x) + man.vy * (c.ownHoop.y - man.y) > 0;
    const rate = skill.shoveRate * rage * (threat && closing ? 1 : D.openFloorShoveMult);
    if (perSecond(rng, rate)) {
      steer(c, man.x - p.pos.x, man.y - p.pos.y);
      c.out.turbo = true;
      press(c, 'pass');
      mind.nextShove = state.tick + SIM.shove.cooldownTicks + 12;
      return true;
    }
  }
  if (d < D.swipeReach && state.tick >= mind.nextSwipe) {
    const slow = Math.hypot(man.vx, man.vy) < 6 ? 1.3 : 0.8;
    if (perSecond(rng, skill.swipeRate * rage * slow * (0.5 + 0.1 * c.attrs.stealing))) {
      steer(c, man.x - p.pos.x, man.y - p.pos.y);
      c.out.turbo = false;
      press(c, 'pass');
      mind.nextSwipe = state.tick + SIM.steal.cooldownTicks + 14;
      return true;
    }
  }
  return false;
}

function guardBall(c: Ctx, man: Seen): void {
  if (contestShot(c, man)) return;
  const { p, skill } = c;
  const manToRim = dist(man, c.ownHoop);
  if (harass(c, man, manToRim)) return;
  const off = guardNoise(c);
  const shy = (5 - man.attrs.shooting) * D.shooterGapPerPoint;
  const gap = clamp(skill.guardGap + shy + Math.max(0, manToRim - 25) * D.farGapPerFoot, 2.4, manToRim * 0.7);
  const me = dist(p.pos, c.ownHoop);
  const beaten = me > manToRim - D.beatenMargin;
  const lead = D.leadSeconds * (0.3 + 0.7 * skill.anticipation);
  const next = { x: man.x + man.vx * lead, y: man.y + man.vy * lead };
  const nextToRim = dist(next, c.ownHoop);
  const spot = toward(next, c.ownHoop, Math.min(nextToRim * 0.7, beaten ? gap + 4 : gap));
  const left = moveTo(c, inCourt({ x: spot.x + off.x, y: spot.y + off.y }, 1), 0.5);
  const chase = beaten || left > 5 || manToRim < 20;
  useTurbo(c, chase && left > 1.5 && c.rng.chance(0.4 + 0.6 * skill.turboDefense), 0.45 - 0.2 * skill.turboDefense, 0.12);
}

function guardOffBall(c: Ctx, man: Seen, ball: Seen | null): void {
  const { p, skill, state, mind, rng } = c;
  if (man.action === 'oopJump' && contestShot(c, man)) return;
  const manToRim = dist(man, c.ownHoop);
  let spot = toward(man, c.ownHoop, Math.min(D.offBallGap, manToRim * 0.5));
  let urgent = false;
  if (ball) {
    const ballToRim = dist(ball, c.ownHoop);
    const mateBeaten = dist(c.m.pos, c.ownHoop) > ballToRim - 0.5 || isOut(c.opps[0]) || c.m.action === 'fall';
    const shooting = ball.action === 'dunk';
    if (rollFor(c, Math.floor(state.tick / 90) * 90) < skill.help && ballToRim < 24 && (mateBeaten || shooting)) {
      if (dist(p.pos, ball) < 9 && contestShot(c, ball)) return;
      if (harass(c, ball, ballToRim)) return;
      spot = toward(c.ownHoop, ball, Math.min(5, ballToRim * 0.5));
      urgent = true;
    } else {
      const sag = D.sagShare * skill.help * clamp(1.4 - man.attrs.shooting * 0.08, 0.5, 1.2);
      const help = toward(c.ownHoop, ball, Math.min(8, ballToRim * 0.4));
      spot = { x: spot.x + (help.x - spot.x) * sag, y: spot.y + (help.y - spot.y) * sag };
    }
  }
  const rage = c.style.aggression;
  if (p.action === 'free' && dist(p.pos, man) < 3.6 && man.z < 1 && p.turbo > 0.4 && state.tick >= mind.nextShove && perSecond(rng, D.offBallShoveRate * rage * rage)) {
    steer(c, man.x - p.pos.x, man.y - p.pos.y);
    c.out.turbo = true;
    press(c, 'pass');
    mind.nextShove = state.tick + 90;
    return;
  }
  const off = guardNoise(c);
  const left = moveTo(c, inCourt({ x: spot.x + off.x, y: spot.y + off.y }, 1), 0.8);
  useTurbo(c, (urgent && left > 2) || left > 9, 0.4, 0.2);
}

export function defend(c: Ctx): void {
  const man = c.opps.find((o) => o.idx === assign(c)) ?? c.opps[0];
  const ball = c.opps.find((o) => c.state.players[o.idx].hasBall) ?? null;
  if (ball && man.idx === ball.idx) guardBall(c, man);
  else guardOffBall(c, man, ball);
}

export function defendInbound(c: Ctx, inbounder: number): void {
  const receiver = c.opps.find((o) => o.idx !== inbounder) ?? c.opps[0];
  const deep = (c.p.idx & 1) === 1;
  const press = c.style.aggression > 0.75 && !deep;
  const spot = press
    ? toward(receiver, c.ownHoop, 4)
    : { x: c.ownHoop.x + c.side * (deep ? 14 : D.pressDist), y: COURT.midY + (receiver.y > COURT.midY ? 1 : -1) * (deep ? -3 : 4) };
  const fromBaseline = Math.abs(receiver.x - c.ownHoop.x) < 45;
  const left = moveTo(c, fromBaseline && !press ? toward(deep ? c.opps[0] : receiver, c.ownHoop, 7) : spot, 1.2);
  useTurbo(c, left > 25, 0.7, 0.5);
}

export function defendPass(c: Ctx): void {
  const { state, p, mind, skill } = c;
  const b = state.ball;
  const to = state.players[b.to];
  const key = state.tick - 1000000 - b.from * 64;
  const l = to ? lane(b.pos, to.pos, p.pos) : { off: 99, at: 0 };
  const thrown = -(b.from + 1) * 1e6 - Math.floor(state.tick / 45);
  if (mind.rollKey !== thrown) {
    mind.rollKey = thrown;
    mind.roll = c.rng.next();
  }
  if (to && l.off < D.passLaneReach && l.at > 0.1 && mind.roll < skill.interceptTry * (0.5 + 0.1 * c.attrs.stealing)) {
    const u = clamp(l.at, 0, 1);
    moveTo(c, { x: b.pos.x + (to.pos.x - b.pos.x) * u, y: b.pos.y + (to.pos.y - b.pos.y) * u }, 0.4);
    if (dist(p.pos, b.pos) < D.passSwipeDist + 2.5 && b.pos.z < 8 && p.action === 'free' && key !== mind.jumped) {
      c.out.turbo = false;
      press(c, 'pass');
      if (c.out.pass) mind.jumped = key;
    }
    return;
  }
  defend(c);
}

interface Meeting extends Point {
  ticks: number;
}

/** First point where the player can take a free ball without a jump. */
function meetBall(c: Ctx, who: Point, speed: number, reach: number): Meeting {
  const b = c.state.ball;
  const g = ballGravity(c.state);
  let { x, y, z } = b.pos;
  let { x: vx, y: vy, z: vz } = b.vel;
  const step = 3;
  const dt = step / 60;
  for (let t = step; t <= 150; t += step) {
    vz -= g * dt;
    x += vx * dt;
    y += vy * dt;
    z += vz * dt;
    if (z < SIM.ball.radius) {
      z = SIM.ball.radius;
      vz = Math.abs(vz) * SIM.ball.restitution;
      vx *= SIM.ball.floorFriction;
      vy *= SIM.ball.floorFriction;
    }
    if (z < reach && Math.hypot(x - who.x, y - who.y) <= (speed * t) / 60 + 1.6) return { x, y, ticks: t };
  }
  return { x, y, ticks: 150 };
}

function jumpWouldCatch(c: Ctx): boolean {
  const { state, p, attrs } = c;
  const b = state.ball;
  const g = ballGravity(state);
  const pg = playerGravity(state);
  const apex = SIM.jump.blockApexBase + SIM.jump.blockApexPerBlocking * attrs.blocking + SIM.jump.blockApexPerHeight * attrs.height;
  const v = Math.sqrt(2 * SIM.jump.gravity * apex);
  const reach = standReach(p);
  const radius = SIM.rebound.radius + SIM.rebound.radiusPerPower * attrs.power - 0.2;
  for (let t = R.minCatchTicks; t <= R.lookaheadTicks; t++) {
    const s = t / 60;
    const hand = reach + v * s - 0.5 * pg * s * s - R.jumpSlack;
    const bz = b.pos.z + b.vel.z * s - 0.5 * g * s * s;
    if (bz > hand || bz < hand - 4) continue;
    const dx = b.pos.x + b.vel.x * s - (p.pos.x + p.vel.x * SIM.jump.jumpCarry * s);
    const dy = b.pos.y + b.vel.y * s - (p.pos.y + p.vel.y * SIM.jump.jumpCarry * s);
    if (Math.hypot(dx, dy) < radius) return bz > SIM.rebound.groundReachBase + 0.8;
  }
  return false;
}

export function chaseLoose(c: Ctx): void {
  const { state, p, m, skill, mind, attrs } = c;
  const b = state.ball;
  if (p.action === 'blockJump') {
    c.out.shoot = mind.last.shoot;
    steer(c, b.pos.x - p.pos.x, b.pos.y - p.pos.y);
    return;
  }
  const speed = (s: number) => SIM.move.baseSpeed + SIM.move.speedPerPoint * s;
  const mine = meetBall(c, p.pos, speed(attrs.speed), SIM.rebound.groundReachBase + 0.1 * attrs.height);
  const his = meetBall(c, m.pos, speed(m.slot.athlete.attrs.speed), SIM.rebound.groundReachBase);
  const mateDown = m.action === 'fall' || m.action === 'getUp' || m.action === 'hang' || m.noBallTicks > 8;
  const nearRim = Math.min(dist(b.pos, c.hoop), dist(b.pos, c.ownHoop)) < 11;
  const goes = mateDown || mine.ticks < his.ticks || (mine.ticks === his.ticks && dist(p.pos, b.pos) <= dist(m.pos, b.pos)) || (nearRim && b.pos.z > 7 && mind.crash);
  if (goes) {
    const left = moveTo(c, mine, 0.4);
    useTurbo(c, left > 4 && skill.reboundRead > 0.5, 0.25, 0.1);
    if (p.action === 'free' && b.pos.z > 7 && mind.roll < skill.reboundRead + 0.25 && jumpWouldCatch(c)) press(c, 'shoot');
    return;
  }
  const back = { x: c.ownHoop.x + c.side * 22, y: COURT.midY };
  const ahead = { x: c.hoop.x - c.side * 20, y: p.pos.y > COURT.midY ? 38 : 12 };
  moveTo(c, his.ticks < 25 && b.lastTeam === p.team ? ahead : back, 2);
}

export function followShot(c: Ctx): void {
  const { state, p, m, mind, rng, attrs, skill } = c;
  const b = state.ball;
  const own = b.from >= 0 && state.players[b.from].team === p.team;
  const key = 5e6 + b.from + 4 * Math.floor(state.tick / 110);
  if (mind.rollKey !== key) {
    mind.rollKey = key;
    mind.roll = rng.next();
    const O = AI_CONFIG.offBall;
    mind.crash = !own || rng.chance(O.crashBase + O.crashPerRebounding * (attrs.height + attrs.power - 5));
  }
  const rim = rimOf(b.shotSide);
  if (own && !mind.crash) {
    moveTo(c, { x: rim.x - b.shotSide * AI_CONFIG.offBall.retreatDist, y: COURT.midY }, 2);
    return;
  }
  const lateral = p.pos.y >= m.pos.y ? 3 : -3;
  const spot = { x: rim.x - b.shotSide * R.positionDist, y: rim.y + lateral };
  if (!own) {
    const man = c.opps.reduce((a, o) => (dist(a, p.pos) < dist(o, p.pos) ? a : o));
    if (dist(man, rim) < 14 && skill.reboundRead > 0.5) {
      const seal = toward(rim, man, Math.max(3, Math.min(6, dist(man, rim) - 2)));
      moveTo(c, { x: (seal.x + spot.x) / 2, y: (seal.y + spot.y) / 2 }, 0.6);
      return;
    }
  }
  const left = moveTo(c, spot, 0.8);
  useTurbo(c, left > 12, 0.5, 0.3);
}
