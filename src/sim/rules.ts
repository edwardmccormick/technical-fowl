import { COURT } from '../shared/court';
import { throwPass } from './ball';
import { SIM } from './config';
import {
  attrs,
  ballGravity,
  callout,
  chance,
  clamp,
  emit,
  ext,
  handZ,
  hoopIndex,
  mate,
  newPlayerX,
  otherTeam,
  px,
  rand,
  setAction,
} from './state';
import type { GameState, PlayerState, ShotKind, TeamId } from './types';

export function resetShotClock(state: GameState): void {
  state.shotClock = state.setup.rules.shotClockSeconds;
}

export function setPossession(state: GameState, team: TeamId): void {
  const x = ext(state);
  state.possession = team;
  if (x.clockTeam !== team) {
    x.clockTeam = team;
    resetShotClock(state);
  }
}

export type GrabKind = 'catch' | 'pickup' | 'rebound' | 'silent';

export function giveBall(state: GameState, p: PlayerState, how: GrabKind): void {
  const x = ext(state);
  const b = state.ball;
  for (const q of state.players) q.hasBall = false;
  b.mode = 'held';
  b.holder = p.idx;
  b.from = -1;
  b.to = -1;
  b.lastTouch = p.idx;
  b.lastTeam = p.team;
  b.flaming = false;
  b.vel.x = b.vel.y = b.vel.z = 0;
  p.hasBall = true;
  x.clockHold = false;
  x.ballInCourt = true;
  setPossession(state, p.team);
  if (how === 'rebound') {
    p.stats.rebounds++;
    emit(state, { type: 'rebound', player: p.idx, offensive: x.reboundTeam === p.team });
  } else if (how !== 'silent') {
    emit(state, { type: 'catch', player: p.idx });
  }
  x.reboundLive = false;
}

export function makeLoose(state: GameState, vx: number, vy: number, vz: number, lockIdx: number): void {
  const b = state.ball;
  for (const q of state.players) q.hasBall = false;
  b.mode = 'loose';
  b.holder = -1;
  b.to = -1;
  b.vel.x = vx;
  b.vel.y = vy;
  b.vel.z = vz;
  b.flaming = false;
  state.possession = -1;
  if (lockIdx >= 0) {
    const q = state.players[lockIdx];
    q.noBallTicks = Math.max(q.noBallTicks, SIM.steal.victimLockTicks);
  }
}

function refreshFire(state: GameState): void {
  const always = !!state.setup.modifiers.alwaysOnFire;
  for (const p of state.players) {
    p.onFire = always || px(state, p).indFire || state.teamFire[p.team].active;
  }
}

function endTeamFire(state: GameState, team: TeamId): void {
  const tf = state.teamFire[team];
  if (!tf.active) return;
  tf.active = false;
  tf.secondsLeft = 0;
  emit(state, { type: 'teamFireOut', team });
  refreshFire(state);
}

function applyStreaks(state: GameState, scorer: PlayerState, kind: ShotKind): void {
  const R = SIM.rules;
  const other = otherTeam(scorer.team);
  for (const q of state.players) {
    if (q.team !== other) continue;
    q.streak = 0;
    const qx = px(state, q);
    if (qx.indFire) {
      qx.indFire = false;
      emit(state, { type: 'fireOut', player: q.idx });
    }
  }
  scorer.streak++;
  const sx = px(state, scorer);
  if (scorer.streak === R.streakForHeatingUp && !sx.indFire) {
    emit(state, { type: 'heatingUp', player: scorer.idx });
    callout(state, SIM.callouts.heatingUp, scorer.team);
  } else if (scorer.streak >= R.streakForFire && !sx.indFire) {
    sx.indFire = true;
    emit(state, { type: 'onFire', player: scorer.idx });
    callout(state, SIM.callouts.onFire, scorer.team);
  }

  if (kind === 'alleyOop' || kind === 'doubleDunk') {
    const mine = state.teamFire[scorer.team];
    const theirs = state.teamFire[other];
    theirs.coopStreak = 0;
    endTeamFire(state, other);
    mine.coopStreak++;
    if (mine.coopStreak >= R.coopStreakForTeamFire) {
      mine.coopStreak = 0;
      mine.secondsLeft = R.teamFireSeconds;
      if (!mine.active) {
        mine.active = true;
        emit(state, { type: 'teamFire', team: scorer.team });
        callout(state, SIM.callouts.teamFire, scorer.team);
      }
    }
  }
  refreshFire(state);
}

export function awardScore(
  state: GameState,
  scorer: PlayerState,
  points: number,
  kind: ShotKind,
  swish: boolean,
  assist: number,
  isDunk: boolean,
  flashy = false,
  poster = false,
): void {
  const x = ext(state);
  const team = scorer.team;
  const side = state.attackDir[team];
  state.score[team] += points;
  state.periodScores[team][state.period - 1] += points;
  scorer.stats.points += points;
  scorer.stats.fgm++;
  if (points === 3) scorer.stats.tpm++;
  if (isDunk) scorer.stats.dunks++;
  if (assist >= 0 && assist !== scorer.idx && state.players[assist].team === team) state.players[assist].stats.assists++;
  else assist = -1;
  state.hoops[hoopIndex(side)].net = 0.5;
  emit(state, { type: 'score', player: scorer.idx, team, points, kind, assist, swish });

  const CO = SIM.callouts;
  if (kind === 'alleyOop') callout(state, CO.alleyOop, team, CO.coopChance);
  else if (kind === 'doubleDunk') callout(state, CO.doubleDunk, team, CO.coopChance);
  else if (x.buzzer) callout(state, CO.buzzer, team);
  else if (isDunk && poster) callout(state, CO.poster, team, CO.posterChance);
  else if (isDunk) callout(state, flashy ? CO.flashyDunk : CO.dunk, team, CO.dunkChance);
  else if (points === 3) callout(state, CO.three, team, CO.threeChance);

  applyStreaks(state, scorer, kind);

  const b = state.ball;
  for (const q of state.players) q.hasBall = false;
  b.mode = 'dead';
  b.holder = -1;
  b.to = -1;
  b.flaming = false;
  x.reboundLive = false;
  const spotX = side === 1 ? COURT.length + SIM.rules.inboundOutDistance : -SIM.rules.inboundOutDistance;
  const spotY = COURT.midY + SIM.rules.inboundBaselineOffsetY;
  beginDeadball(state, SIM.rules.deadballScoreTicks, otherTeam(team), spotX, spotY);
}

export function beginDeadball(state: GameState, ticks: number, team: TeamId, spotX: number, spotY: number): void {
  const x = ext(state);
  const b = state.ball;
  for (const q of state.players) q.hasBall = false;
  if (b.mode !== 'dead') {
    b.mode = 'dead';
    b.holder = -1;
    b.to = -1;
  }
  state.possession = -1;
  x.clockTeam = -1;
  state.phase = 'deadball';
  state.phaseTick = 0;
  x.deadTicks = ticks;
  x.nextInbound = { team, x: spotX, y: spotY };
  let best = -1;
  let bestD = Infinity;
  for (const q of state.players) {
    px(state, q).autoRun = false;
    if (q.team !== team) continue;
    let d = Math.hypot(q.pos.x - spotX, q.pos.y - spotY);
    if (q.action === 'hang' || q.action === 'fall' || q.action === 'getUp') d += 30;
    if (d < bestD) {
      bestD = d;
      best = q.idx;
    }
  }
  x.inbounder = best;
  px(state, state.players[best]).autoRun = true;
}

export function inboundSpot(bx: number, by: number): { x: number; y: number } {
  const out = SIM.rules.inboundOutDistance;
  let x = clamp(bx, 2, COURT.length - 2);
  let y = clamp(by, 2, COURT.width - 2);
  if (bx < 0 || bx > COURT.length) {
    x = bx < 0 ? -out : COURT.length + out;
    if (Math.abs(y - COURT.midY) < 5) y = COURT.midY + (y >= COURT.midY ? 1 : -1) * SIM.rules.inboundBaselineOffsetY;
  } else {
    y = by < COURT.midY ? -out : COURT.width + out;
  }
  return { x, y };
}

export function violation(state: GameState, toTeam: TeamId, bx: number, by: number): void {
  const spot = inboundSpot(bx, by);
  beginDeadball(state, SIM.rules.deadballViolationTicks, toTeam, spot.x, spot.y);
}

export function resetPlayer(state: GameState, p: PlayerState, x: number, y: number): void {
  const old = px(state, p);
  const fresh = newPlayerX();
  fresh.prevTurbo = old.prevTurbo;
  fresh.prevShoot = old.prevShoot;
  fresh.prevPass = old.prevPass;
  fresh.indFire = old.indFire;
  ext(state).p[p.idx] = fresh;
  p.pos.x = x;
  p.pos.y = y;
  p.pos.z = 0;
  p.vel.x = p.vel.y = p.vel.z = 0;
  p.hasBall = false;
  p.oopReady = false;
  p.noBallTicks = 0;
  p.turboOn = false;
  setAction(state, p, 'free');
  const dir = state.attackDir[p.team];
  p.dirX = dir;
  p.dirY = 0;
  p.facing = dir;
}

export function setupInbound(state: GameState): void {
  const x = ext(state);
  const spot = x.nextInbound;
  if (!spot) return;
  const p = state.players[x.inbounder];
  for (const q of state.players) px(state, q).autoRun = false;
  const turbo = p.turbo;
  resetPlayer(state, p, spot.x, spot.y);
  p.turbo = turbo;
  setAction(state, p, 'inbounder');
  p.anim = 'holdBall';
  p.animT = 0;
  p.animDur = 0;
  const cx = clamp(spot.x, 0, COURT.length) - spot.x;
  const cy = clamp(spot.y, 0, COURT.width) - spot.y;
  const n = Math.hypot(cx, cy) || 1;
  p.dirX = cx / n;
  p.dirY = cy / n;
  if (Math.abs(p.dirX) > 0.3) p.facing = p.dirX > 0 ? 1 : -1;
  else p.facing = state.attackDir[p.team];
  giveBall(state, p, 'silent');
  resetShotClock(state);
  x.clockHold = true;
  x.ballInCourt = false;
  x.nextInbound = null;
  state.phase = 'inbound';
  state.phaseTick = 0;
}

export function setupTipoff(state: GameState): void {
  const x = ext(state);
  for (const p of state.players) {
    const dir = state.attackDir[p.team];
    const tipper = (p.idx & 1) === 0;
    const px0 = tipper ? COURT.midX - dir * 1.4 : COURT.midX - dir * 11;
    const py0 = tipper ? COURT.midY : COURT.midY + (p.team === 0 ? -7 : 7);
    resetPlayer(state, p, px0, py0);
  }
  const b = state.ball;
  b.mode = 'dead';
  b.holder = -1;
  b.from = -1;
  b.to = -1;
  b.pos.x = COURT.midX;
  b.pos.y = COURT.midY;
  b.pos.z = SIM.rules.tipBallStartZ;
  b.vel.x = b.vel.y = b.vel.z = 0;
  b.lastTouch = -1;
  b.lastTeam = -1;
  state.possession = -1;
  x.clockTeam = -1;
  x.tipTossed = false;
  x.clockHold = true;
  x.ballInCourt = true;
  x.nextInbound = null;
  resetShotClock(state);
  state.phase = 'tipoff';
  state.phaseTick = 0;
}

export function setupPeriodInbound(state: GameState, team: TeamId): void {
  const x = ext(state);
  const dir = state.attackDir[team];
  for (const p of state.players) {
    const second = (p.idx & 1) === 1;
    if (p.team === team) resetPlayer(state, p, COURT.midX - dir * (second ? 8 : 0), second ? 36 : 44);
    else resetPlayer(state, p, COURT.midX + dir * 14, second ? 31 : 19);
  }
  state.ball.mode = 'dead';
  state.ball.holder = -1;
  x.inbounder = team * 2;
  x.nextInbound = { team, x: COURT.midX, y: COURT.width + SIM.rules.inboundOutDistance };
  setupInbound(state);
}

export function updateTipoff(state: GameState): void {
  const x = ext(state);
  const R = SIM.rules;
  const b = state.ball;
  if (!x.tipTossed) {
    if (state.phaseTick >= R.tipTossTick) {
      x.tipTossed = true;
      b.vel.z = Math.sqrt(2 * ballGravity(state) * (R.tipBallApex - R.tipBallStartZ));
      emit(state, { type: 'tipoff' });
    }
    return;
  }
  b.vel.z -= ballGravity(state) * SIM.dt;
  b.pos.z += b.vel.z * SIM.dt;
  if (b.vel.z > 0) return;
  const a = state.players[0];
  const c = state.players[2];
  const reachA = a.action === 'tipJump' && a.pos.z > 0.3 && handZ(a) >= b.pos.z;
  const reachC = c.action === 'tipJump' && c.pos.z > 0.3 && handZ(c) >= b.pos.z;
  let winner: PlayerState | null = null;
  if (reachA && reachC) {
    const diff = handZ(a) - handZ(c);
    winner = Math.abs(diff) < 0.05 ? (chance(state, 0.5) ? a : c) : diff > 0 ? a : c;
  } else if (reachA) winner = a;
  else if (reachC) winner = c;
  else if (b.pos.z <= R.tipAutoZ) {
    const wa = 1 + attrs(a).height * 0.15;
    const wc = 1 + attrs(c).height * 0.15;
    winner = rand(state) * (wa + wc) < wa ? a : c;
  }
  if (!winner) return;
  x.arrow = otherTeam(winner.team);
  state.phase = 'live';
  state.phaseTick = 0;
  x.clockHold = false;
  state.possession = winner.team;
  x.clockTeam = winner.team;
  throwPass(state, winner, mate(state, winner), false, '');
}

export function endPeriod(state: GameState): void {
  const x = ext(state);
  x.buzzer = false;
  state.clock = 0;
  const b = state.ball;
  for (const p of state.players) {
    p.hasBall = false;
    p.oopReady = false;
    px(state, p).autoRun = false;
  }
  if (b.mode !== 'dead') {
    b.mode = 'dead';
    b.holder = -1;
    b.to = -1;
  }
  state.possession = -1;
  x.clockTeam = -1;
  x.nextInbound = null;
  emit(state, { type: 'periodEnd', period: state.period });
  state.phaseTick = 0;
  if (state.period >= state.setup.rules.periods && state.score[0] !== state.score[1]) {
    state.phase = 'final';
    emit(state, { type: 'final', winner: state.score[0] > state.score[1] ? 0 : 1 });
  } else {
    state.phase = 'periodEnd';
  }
}

function ballOut(x: number, y: number, margin: number): boolean {
  return x < -margin || x > COURT.length + margin || y < -margin || y > COURT.width + margin;
}

function checkOutOfBounds(state: GameState): boolean {
  const x = ext(state);
  const b = state.ball;
  if (b.mode === 'held') {
    const h = state.players[b.holder];
    if (h.action === 'inbounder' || px(state, h).airborne) return false;
    if (!ballOut(h.pos.x, h.pos.y, COURT.outMargin)) return false;
    h.stats.turnovers++;
    emit(state, { type: 'outOfBounds', team: h.team });
    violation(state, otherTeam(h.team), h.pos.x, h.pos.y);
    return true;
  }
  if (b.mode !== 'loose' && b.mode !== 'pass') return false;
  const out = ballOut(b.pos.x, b.pos.y, 0);
  if (!x.ballInCourt) {
    if (!out) x.ballInCourt = true;
    return false;
  }
  if (!out) return false;
  if (b.pos.z > 1 && !ballOut(b.pos.x, b.pos.y, SIM.rules.oobFarDistance)) return false;
  const offender: TeamId =
    b.lastTouch >= 0 ? state.players[b.lastTouch].team : b.lastTeam >= 0 ? (b.lastTeam as TeamId) : 0;
  if (b.mode === 'pass' && b.from >= 0) state.players[b.from].stats.turnovers++;
  emit(state, { type: 'outOfBounds', team: offender });
  violation(state, otherTeam(offender), b.pos.x, b.pos.y);
  return true;
}

function tickTeamFire(state: GameState): void {
  if (state.possession < 0) return;
  const team = state.possession as TeamId;
  const tf = state.teamFire[team];
  if (!tf.active) return;
  tf.secondsLeft -= SIM.dt;
  if (tf.secondsLeft <= 0) endTeamFire(state, team);
}

function tickClocks(state: GameState): void {
  const x = ext(state);
  const R = SIM.rules;
  if (x.clockHold || x.buzzer) return;
  const step = SIM.dt * state.setup.rules.clockRate;
  const before = state.clock;
  state.clock = Math.max(0, state.clock - step);
  if (before > R.clockWarnSeconds && state.clock <= R.clockWarnSeconds) emit(state, { type: 'clockWarn' });
  else if (state.clock <= 5 && state.clock > 0 && Math.ceil(before) !== Math.ceil(state.clock)) emit(state, { type: 'clockWarn' });

  if (x.clockTeam >= 0 && state.ball.mode !== 'shot') {
    const sb = state.shotClock;
    state.shotClock = Math.max(0, sb - step);
    if (sb > R.shotClockWarnSeconds && state.shotClock <= R.shotClockWarnSeconds) emit(state, { type: 'shotClockWarn' });
  }
}

export function updateLiveRules(state: GameState): void {
  const x = ext(state);
  const b = state.ball;
  tickClocks(state);
  tickTeamFire(state);

  if (state.clock <= 0) {
    x.buzzer = true;
    if (b.mode !== 'shot') {
      endPeriod(state);
      return;
    }
  }
  if (checkOutOfBounds(state)) return;

  if (state.shotClock <= 0 && x.clockTeam >= 0 && b.mode !== 'shot') {
    const holder = b.mode === 'held' ? state.players[b.holder] : null;
    if (holder && holder.action === 'dunk') return;
    const team = x.clockTeam as TeamId;
    emit(state, { type: 'shotClockViolation', team });
    violation(state, otherTeam(team), b.pos.x, b.pos.y);
  }
}

export function updateDeadball(state: GameState): void {
  const x = ext(state);
  if (x.buzzer || state.clock <= 0) {
    endPeriod(state);
    return;
  }
  if (state.phaseTick >= x.deadTicks) setupInbound(state);
}
