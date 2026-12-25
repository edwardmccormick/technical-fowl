import { COURT, hoopPos } from '../shared/court';
import { VIEW, clampCameraX, project, type Camera } from '../shared/projection';
import type { Uniform } from '../shared/types';
import type { GameEvent, GameState, PlayerState, Vec3 } from '../sim/types';
import { HOOP, getArena, type Arena } from './arena';
import { drawFallbackBall, type BallPainter } from './ballFallback';
import { asImage, type Ctx2D } from './canvas';
import { BALL_OWNER, createFx } from './fx';
import { SHADOW, drawFloorRing, drawShadow } from './fx/shadows';
import { HUD, createHud, type Callout, type PlayerAnchor } from './hud';
import { colorDistance, silhouette } from './pixels';
import type { AthleteLook, SpriteFrame, SpriteSystem } from './sprites/api';

export const RENDER = {
  camera: { lookAhead: 7, smoothing: 0.085, maxSpeed: 1.1, carrierMargin: 17, rimPull: 0.35, rimPullRange: 34 },
  /** Interpolation gives up when an object moves farther than this in one tick (feet). */
  teleportFeet: 4,
  ballRadius: 5.6,
  ballHalo: '#fff6e2',
  similarPrimaries: 0.24,
  crowd: { decay: 0.985, base: 0.1 },
  turboGhosts: [
    { back: 0.055, alpha: 0.42 },
    { back: 0.11, alpha: 0.2 },
  ],
  fireAura: ['#ffe860', '#ff8a1c', '#e8400f'],
  /** Above this height near a rim, the ball draws over the near half of the rim. */
  ballOverRimZ: COURT.rimHeight + 0.35,
} as const;

const EXCITEMENT: Partial<Record<GameEvent['type'], number>> = {
  block: 0.7,
  steal: 0.5,
  onFire: 1,
  teamFire: 1,
  shotReleased: 0.25,
  oopCall: 0.4,
  tipoff: 0.6,
  clockWarn: 0.6,
  final: 1,
};

export interface MatchRenderer {
  /** Call once per sim tick, after stepMatch. */
  onTick(state: GameState): void;
  /** Draw a full 480x270 frame. alpha (0..1) blends the previous tick into the current one. */
  render(ctx: Ctx2D, state: GameState, alpha: number): void;
  getCamera(): Camera;
  reset(): void;
}

export interface MatchRendererOptions {
  /** Pass drawBall from ./sprites/ball. The default is a small built-in painter. */
  drawBall?: BallPainter;
}

/** Team 1 swaps primary and secondary when both teams would look alike. */
export function matchUniforms(state: GameState): [Uniform, Uniform] {
  const [a, b] = state.setup.teams.map((t) => t.uniform);
  if (colorDistance(a.primary, b.primary) >= RENDER.similarPrimaries) return [a, b];
  const swapped = { primary: b.secondary, secondary: b.primary, trim: b.trim };
  if (colorDistance(a.primary, swapped.primary) >= RENDER.similarPrimaries) return [a, swapped];
  return [a, { primary: b.trim, secondary: b.primary, trim: b.secondary }];
}

/** Light rim behind a ball in flight, so that it stands out from the crowd. */
function drawHalo(ctx: Ctx2D, x: number, y: number, r: number): void {
  ctx.fillStyle = RENDER.ballHalo;
  for (let dy = -r; dy <= r; dy++) {
    const half = Math.floor(Math.sqrt(r * r - dy * dy + r));
    ctx.fillRect(x - half, y + dy, half * 2 + 1, 1);
  }
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function blend(prev: Vec3 | undefined, cur: Vec3, alpha: number): Vec3 {
  if (!prev || Math.abs(cur.x - prev.x) + Math.abs(cur.y - prev.y) > RENDER.teleportFeet) return cur;
  return { x: lerp(prev.x, cur.x, alpha), y: lerp(prev.y, cur.y, alpha), z: lerp(prev.z, cur.z, alpha) };
}

export function createMatchRenderer(sprites: SpriteSystem, options: MatchRendererOptions = {}): MatchRenderer {
  const paintBall = options.drawBall ?? drawFallbackBall;
  const fx = createFx();
  const hud = createHud();
  let camX: number = COURT.midX;
  let prevCamX: number = COURT.midX;
  let placed = false;
  let excitement = 0;
  let callout: Callout | null = null;
  let prevPos: Vec3[] = [];
  let curPos: Vec3[] = [];
  let lastCam: Camera = { x: COURT.midX, shakeX: 0, shakeY: 0 };
  let uniformsFor: GameState['setup'] | null = null;
  let uniforms: [Uniform, Uniform] | null = null;
  const looks = new Map<number, { slot: PlayerState['slot']; mate: PlayerState['slot']; look: AthleteLook }>();

  const getUniforms = (state: GameState): [Uniform, Uniform] => {
    if (!uniforms || uniformsFor !== state.setup) {
      uniforms = matchUniforms(state);
      uniformsFor = state.setup;
      looks.clear();
    }
    return uniforms;
  };

  const lookOf = (state: GameState, p: PlayerState): AthleteLook => {
    const mate = state.players[p.idx ^ 1].slot;
    const hit = looks.get(p.idx);
    if (hit && hit.slot === p.slot && hit.mate === mate) return hit.look;
    const { modifiers } = state.setup;
    const look: AthleteLook = {
      appearance: p.slot.athlete.appearance,
      uniform: getUniforms(state)[p.team],
      height: p.slot.athlete.attrs.height,
      weight: p.slot.athlete.attrs.weight,
      bigHead: Boolean(modifiers.bigHeads) || p.slot.perks.includes('bigHead') || mate.perks.includes('bigTeammateHead'),
      bodyScale: modifiers.tinyPlayers ? 0.6 : 1,
    };
    looks.set(p.idx, { slot: p.slot, mate, look });
    return look;
  };

  const cameraTarget = (state: GameState): number => {
    const c = RENDER.camera;
    const { ball } = state;
    let side: 1 | -1 | 0 = 0;
    if (ball.mode === 'shot') side = ball.shotSide;
    else if (state.possession !== -1) side = state.attackDir[state.possession];
    let x = ball.pos.x + side * c.lookAhead;
    if (side !== 0) {
      const rim = hoopPos(side).x;
      const near = 1 - Math.min(1, Math.abs(rim - ball.pos.x) / c.rimPullRange);
      x = lerp(x, rim, near * c.rimPull);
    }
    return clampCameraX(Math.max(ball.pos.x - c.carrierMargin, Math.min(ball.pos.x + c.carrierMargin, x)));
  };

  const snapshot = (state: GameState): Vec3[] => [...state.players.map((p) => ({ ...p.pos })), { ...state.ball.pos }];

  const hype = (level: number) => {
    excitement = Math.max(excitement, level);
  };

  const onEvent = (e: GameEvent) => {
    if (e.type === 'callout') callout = { text: e.text, team: e.team, age: 0 };
    else if (e.type === 'score') {
      const slam = e.kind === 'dunk' || e.kind === 'putback';
      hype(e.kind === 'alleyOop' || e.kind === 'doubleDunk' ? 1 : slam ? 0.9 : e.points === 3 ? 0.85 : 0.65);
    } else hype(EXCITEMENT[e.type] ?? 0);
  };

  interface Drawable {
    depth: number;
    draw(): void;
  }

  return {
    onTick(state) {
      prevPos = curPos.length ? curPos : snapshot(state);
      curPos = snapshot(state);
      excitement = Math.max(RENDER.crowd.base, excitement * RENDER.crowd.decay);
      if (state.phase === 'final') hype(0.95);
      if (callout && (callout.age += 1 / 60) > HUD.callout.seconds) callout = null;
      state.events.forEach(onEvent);
      fx.tick(state, getUniforms(state));
      const target = cameraTarget(state);
      prevCamX = camX;
      if (!placed) {
        camX = prevCamX = target;
        placed = true;
      } else {
        const step = (target - camX) * RENDER.camera.smoothing;
        camX += Math.max(-RENDER.camera.maxSpeed, Math.min(RENDER.camera.maxSpeed, step));
      }
    },

    render(ctx, state, alpha) {
      if (!placed) {
        camX = prevCamX = cameraTarget(state);
        placed = true;
      }
      ctx.imageSmoothingEnabled = false;
      const t = (state.tick + alpha) / 60;
      const shake = fx.shakeOffset();
      const cam: Camera = { x: lerp(prevCamX, camX, alpha), shakeX: shake.x, shakeY: shake.y };
      lastCam = cam;
      const colors = getUniforms(state);
      const arena: Arena = getArena(state.setup.arenaId);
      const spots = state.players.map((p, i) => blend(prevPos[i], p.pos, alpha));
      const ballSpot = blend(prevPos[4], state.ball.pos, alpha);

      arena.drawBackdrop(ctx, cam, t, excitement);
      arena.drawFloor(ctx, cam);

      state.players.forEach((p, i) => {
        const at = spots[i];
        if (p.oopReady) drawFloorRing(ctx, cam, at.x, at.y, 20 + (Math.floor(t * 12) % 3) * 3, Math.floor(t * 10) % 2 ? '#ff3a6a' : '#ffe83a');
        else if (p.hasBall) drawFloorRing(ctx, cam, at.x, at.y, 19, Math.floor(t * 4) % 2 ? '#ffffff' : '#ffc83a');
        drawShadow(ctx, cam, at.x, at.y, at.z, SHADOW.playerRx * (state.setup.modifiers.tinyPlayers ? 0.6 : 1));
      });
      const held = state.ball.mode === 'held' ? state.players[state.ball.holder] : undefined;
      if (!held) drawShadow(ctx, cam, ballSpot.x, ballSpot.y, ballSpot.z, SHADOW.ballRx);

      const items: Drawable[] = [];
      const anchors: PlayerAnchor[] = [];
      state.players.forEach((p, i) => {
        const at = spots[i];
        const frame = sprites.getFrame(lookOf(state, p), {
          anim: p.anim,
          t: p.animT,
          dur: p.animDur,
          variant: p.animVariant,
          facing: p.facing,
          hasBall: p.hasBall,
        });
        const s = project(at.x, at.y, at.z, cam);
        const x = Math.round(s.sx);
        const y = Math.round(s.sy);
        anchors[i] = { x, y, headY: y + frame.headTopDy };
        const holds = held === p;
        items.push({ depth: at.y, draw: () => drawPlayer(ctx, cam, state, p, frame, x, y, holds, t) });
      });

      if (!held) {
        const s = project(ballSpot.x, ballSpot.y, ballSpot.z, cam);
        const overRim = ballSpot.z > RENDER.ballOverRimZ && Math.abs(ballSpot.y - COURT.midY) < 4;
        items.push({
          depth: overRim ? Math.max(ballSpot.y, HOOP.frontDepth + 0.01) : ballSpot.y + 0.05,
          draw: () => {
            fx.drawOwned(ctx, cam, BALL_OWNER, false);
            if (!state.ball.flaming && (state.ball.mode === 'shot' || state.ball.mode === 'pass')) drawHalo(ctx, Math.round(s.sx), Math.round(s.sy), Math.round(RENDER.ballRadius * s.scale) + 2);
            paintBall(ctx, Math.round(s.sx), Math.round(s.sy), RENDER.ballRadius * s.scale, state.ball.spin, state.ball.flaming);
          },
        });
      }
      for (const side of [0, 1] as const) {
        items.push({ depth: HOOP.backDepth, draw: () => arena.drawBack(ctx, cam, side, state.hoops[side], fx.boardFlash[side]) });
        items.push({ depth: HOOP.frontDepth, draw: () => arena.drawFront(ctx, cam, side, state.hoops[side]) });
      }
      items.sort((a, b) => a.depth - b.depth);
      for (const item of items) item.draw();

      fx.drawFree(ctx, cam);
      hud.drawIndicators(ctx, state, anchors, t);
      hud.drawBoard(ctx, state, colors, t);
      hud.drawPeriodBanner(ctx, state, colors);
      hud.drawCallout(ctx, callout, colors);
    },

    getCamera: () => lastCam,

    reset() {
      fx.reset();
      placed = false;
      excitement = 0;
      callout = null;
      prevPos = [];
      curPos = [];
      uniforms = null;
      uniformsFor = null;
      looks.clear();
    },
  };

  function drawPlayer(
    ctx: Ctx2D,
    cam: Camera,
    state: GameState,
    p: PlayerState,
    frame: SpriteFrame,
    x: number,
    y: number,
    holds: boolean,
    t: number,
  ): void {
    const left = x - frame.ax;
    const top = y - frame.ay;
    fx.drawOwned(ctx, cam, p.idx, false);
    const speed = Math.hypot(p.vel.x, p.vel.y);
    if (p.turboOn && speed > 8) {
      const ghost = asImage(silhouette(frame.canvas, p.onFire ? RENDER.fireAura[1] : colorOf(state, p)));
      for (const g of RENDER.turboGhosts) {
        ctx.globalAlpha = g.alpha;
        ctx.drawImage(ghost, Math.round(left - p.vel.x * g.back * VIEW.pxPerFtX), Math.round(top - p.vel.y * g.back * 2.2));
      }
      ctx.globalAlpha = 1;
    }
    if (p.onFire) {
      const beat = Math.floor(t * 12);
      const [hot, mid, deep] = RENDER.fireAura.map((c) => asImage(silhouette(frame.canvas, c)));
      ctx.drawImage(deep, left - 2, top - 1 - (beat % 2));
      ctx.drawImage(deep, left + 2, top - 2 + (beat % 2));
      ctx.drawImage(mid, left, top - 3 - (beat % 3));
      ctx.drawImage(hot, left - 1, top);
      ctx.drawImage(hot, left + 1, top);
      ctx.drawImage(hot, left, top - 1);
    }
    const spot = holds ? (frame.ball ?? { dx: p.facing * 10, dy: -30, behind: false }) : null;
    const ball = () => {
      if (spot) paintBall(ctx, x + spot.dx, y + spot.dy, RENDER.ballRadius, state.ball.spin, p.onFire || state.ball.flaming);
    };
    if (spot?.behind) ball();
    ctx.drawImage(asImage(frame.canvas), left, top);
    if (spot && !spot.behind) ball();
    fx.drawOwned(ctx, cam, p.idx, true);
  }

  function colorOf(state: GameState, p: PlayerState): string {
    return getUniforms(state)[p.team].primary;
  }
}
