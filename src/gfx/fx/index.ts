import { COURT, hoopPos } from '../../shared/court';
import { VIEW, project, type Camera } from '../../shared/projection';
import type { Uniform } from '../../shared/types';
import type { GameEvent, GameState, PlayerState, TeamId } from '../../sim/types';
import type { Ctx2D, Surface } from '../canvas';
import { drawText } from '../font';
import { PixelBuffer, blit, darken, rgb } from '../pixels';

export const FX = {
  maxParticles: 520,
  tickSeconds: 1 / 60,
  flame: { perTick: 4, ballPerTick: 3, life: 0.6, rise: 13 },
  smokeEveryTicks: 6,
  streakEveryTicks: 3,
  dustSpeed: 5,
  shake: { dunk: 5, bigDunk: 8, block: 3, knockdown: 3, decay: 0.86 },
  boardFlash: 0.35,
  confettiPerTick: 3,
  scoreTextSeconds: 1.1,
  feathers: { knockdown: 22, block: 14, dunk: 16, bigDunk: 28, speed: 22, lift: 18, drag: 0.94, fall: -3.4, sway: 2.2, life: [1.5, 2.9] },
} as const;

/** Owner key for particles that sort with the ball. Player particles use the player index. */
export const BALL_OWNER = 4;
const NO_OWNER = -1;

type Kind = 'feather' | 'flame' | 'smoke' | 'dust' | 'spark' | 'star' | 'streak' | 'confetti' | 'text';

interface Particle {
  kind: Kind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  age: number;
  life: number;
  size: number;
  owner: number;
  front: boolean;
  color: string;
  text: string;
}

const RAMPS: Partial<Record<Kind, string[]>> = {
  flame: ['#fff0a0', '#ffe04a', '#ffb52e', '#ff7a1c', '#e03c12', '#7a1a14'],
  smoke: ['#d8d4e4', '#b0aac4', '#8a84a4', '#645e80'],
  dust: ['#fff2d8', '#e8d4b0', '#c0a888'],
  spark: ['#ffffff', '#fff0a0', '#ffc83a', '#ff8a1c'],
};
const CONFETTI = ['#ff4f6a', '#ffc83a', '#46d7ff', '#6ff05a', '#c86aff', '#ffffff'];

function buildStar(r: number, colors: [string, string]): Surface {
  const b = new PixelBuffer(r * 2 + 3, r * 2 + 3);
  const c = r + 1;
  const star = (outer: number, inner: number, color: number) => {
    const pts = Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2 + 0.2;
      const d = i % 2 === 0 ? outer * (i % 4 === 0 ? 1 : 0.72) : inner;
      return [c + 0.5 + Math.cos(a) * d, c + 0.5 + Math.sin(a) * d] as const;
    });
    b.poly(pts, color);
  };
  star(r, r * 0.45, rgb(colors[0]));
  star(r * 0.62, r * 0.32, rgb(colors[1]));
  b.outline(rgb('#0b0814'));
  return b.toSurface();
}

const FEATHER_FRAMES = [
  ['......#', '....##o', '..###o#', '.###o##', '.##o##.', '.oo##..', 'o......'],
  ['.......', '..####.', '.######', 'ooooooo', '.#####.', '..##...', '.......'],
  ['#......', 'o##....', '#o###..', '##o###.', '.##o##.', '..##oo.', '......o'],
  ['...#...', '..###..', '..#o##.', '.##o##.', '.##o#..', '..#o#..', '...o...'],
];
const featherArt = new Map<string, Surface>();

function featherSprite(color: string, frame: number): Surface {
  const key = `${color}|${frame}`;
  let s = featherArt.get(key);
  if (!s) {
    const b = new PixelBuffer(9, 9);
    const shade = rgb(darken(color, 0.35));
    FEATHER_FRAMES[frame].forEach((row, y) => [...row].forEach((c, x) => c !== '.' && b.set(x + 1, y + 1, c === 'o' ? shade : rgb(color))));
    b.outline(rgb('#1a1226'));
    s = b.toSurface();
    featherArt.set(key, s);
  }
  return s;
}

export interface Fx {
  /** Spawn from state and events, then advance by one tick. */
  tick(state: GameState, uniforms: [Uniform, Uniform]): void;
  /** Particles that belong to a player or the ball. Call before and after the owner is drawn. */
  drawOwned(ctx: Ctx2D, cam: Camera, owner: number, front: boolean): void;
  drawFree(ctx: Ctx2D, cam: Camera): void;
  shakeOffset(): { x: number; y: number };
  /** Seconds of backboard flash left per hoop. */
  boardFlash: [number, number];
  reset(): void;
}

export function createFx(): Fx {
  let particles: Particle[] = [];
  let shake = 0;
  let tickCount = 0;
  const boardFlash: [number, number] = [0, 0];
  let stars: Surface[] | null = null;
  let colors: [Uniform, Uniform] | null = null;
  const rnd = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

  const add = (p: Partial<Particle> & { kind: Kind; x: number; y: number; z: number; life: number }) => {
    if (particles.length >= FX.maxParticles) particles.shift();
    particles.push({ vx: 0, vy: 0, vz: 0, gravity: 0, age: 0, size: 2, owner: NO_OWNER, front: false, color: '#ffffff', text: '', ...p });
  };

  const flameAt = (x: number, y: number, z: number, owner: number, size: number, front: boolean) =>
    add({ kind: 'flame', x, y, z, vx: rnd(-1, 1), vz: rnd(0.6, 1) * FX.flame.rise, life: rnd(0.6, 1) * FX.flame.life, size, owner, front });

  const dust = (p: PlayerState, count: number) => {
    for (let i = 0; i < count; i++) {
      const side = i % 2 ? 1 : -1;
      add({
        kind: 'dust', x: p.pos.x + side * rnd(0.3, 1), y: p.pos.y + 0.3, z: rnd(0, 0.3),
        vx: side * rnd(0.4, 1) * FX.dustSpeed, vz: rnd(1, 3), gravity: -5, life: rnd(0.25, 0.45), size: 3,
      });
    }
  };

  const burst = (x: number, y: number, z: number, count: number, speed: number) => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rnd(0, 0.5);
      add({
        kind: 'spark', x, y, z, vx: Math.cos(a) * speed * rnd(0.6, 1.2), vz: Math.sin(a) * speed * rnd(0.6, 1.2) + 4,
        gravity: -26, life: rnd(0.3, 0.6), size: 2,
      });
    }
  };

  /** The signature effect: the victim loses plumage in team colors and white. */
  const feathers = (x: number, y: number, z: number, team: TeamId, count: number) => {
    const { speed, lift, life } = FX.feathers;
    const palette = [colors?.[team].primary ?? '#ffffff', '#ffffff', colors?.[team].primary ?? '#ffffff', colors?.[team].secondary ?? '#ffffff'];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rnd(0, 0.6);
      const push = rnd(0.35, 1) * speed;
      add({
        kind: 'feather', x: x + rnd(-0.5, 0.5), y: y + 0.4, z: z + rnd(-1, 1), vx: Math.cos(a) * push, vy: rnd(-3, 3), vz: (Math.sin(a) * 0.6 + 0.5) * lift,
        life: rnd(life[0], life[1]), size: i, color: palette[i % palette.length],
      });
    }
  };

  const impact = (p: PlayerState, z: number, dx = 0) => {
    add({ kind: 'star', x: p.pos.x + dx, y: p.pos.y + 0.5, z: p.pos.z + z, life: 0.22 });
    burst(p.pos.x + dx, p.pos.y + 0.5, p.pos.z + z, 7, 11);
  };

  const plume = (p: PlayerState, count: number) => feathers(p.pos.x, p.pos.y, p.pos.z + 4.5, p.team, count);

  const onEvent = (state: GameState, e: GameEvent) => {
    switch (e.type) {
      case 'score': {
        const side = state.attackDir[e.team];
        const hoop = hoopPos(side);
        const slam = e.kind === 'dunk' || e.kind === 'alleyOop' || e.kind === 'doubleDunk' || e.kind === 'putback';
        const big = e.kind === 'alleyOop' || e.kind === 'doubleDunk';
        add({
          kind: 'text', text: `+${e.points}`, color: e.points === 3 ? '#46d7ff' : '#ffc83a', x: hoop.x + side * 1.4, y: hoop.y, z: hoop.z + 5.2,
          vz: 3.4, life: FX.scoreTextSeconds, size: 2,
        });
        if (slam) {
          shake = Math.max(shake, big ? FX.shake.bigDunk : FX.shake.dunk);
          boardFlash[side === 1 ? 1 : 0] = FX.boardFlash;
          burst(hoop.x, hoop.y + 1, hoop.z, big ? 26 : 16, big ? 20 : 15);
          add({ kind: 'star', x: hoop.x, y: hoop.y, z: hoop.z, life: 0.25 });
          feathers(hoop.x - side, hoop.y, hoop.z - 1, (e.team ^ 1) as TeamId, big ? FX.feathers.bigDunk : FX.feathers.dunk);
        } else burst(hoop.x, hoop.y + 1, hoop.z - 1, e.swish ? 8 : 4, 8);
        break;
      }
      case 'rim': {
        const hoop = hoopPos(state.ball.pos.x > COURT.midX ? 1 : -1);
        burst(hoop.x, hoop.y + 1, hoop.z, 4, 7);
        break;
      }
      case 'block':
        impact(state.players[e.player], 8);
        plume(state.players[e.shooter] ?? state.players[e.player], FX.feathers.block);
        shake = Math.max(shake, FX.shake.block);
        break;
      case 'steal':
        impact(state.players[e.player], 3.4, state.players[e.player].facing);
        break;
      case 'shove':
        impact(state.players[e.target], 4, -state.players[e.target].facing * 0.4);
        if (e.knockdown) {
          shake = Math.max(shake, FX.shake.knockdown);
          dust(state.players[e.target], 8);
          plume(state.players[e.target], FX.feathers.knockdown);
        }
        break;
      case 'land':
        dust(state.players[e.player], 6);
        break;
      case 'jump':
        dust(state.players[e.player], 4);
        break;
      case 'onFire': {
        const p = state.players[e.player];
        for (let i = 0; i < 26; i++) flameAt(p.pos.x + rnd(-1.6, 1.6), p.pos.y, p.pos.z + rnd(0, 6), e.player, 5, i % 3 === 0);
        break;
      }
      case 'fireOut':
      case 'heatingUp': {
        const p = state.players[e.player];
        for (let i = 0; i < 8; i++) add({ kind: 'smoke', x: p.pos.x + rnd(-1, 1), y: p.pos.y, z: p.pos.z + rnd(4, 7), vz: rnd(3, 6), life: rnd(0.5, 0.9), size: 4, owner: e.player });
        break;
      }
    }
  };

  const emit = (state: GameState) => {
    for (const p of state.players) {
      if (p.onFire) {
        for (let n = FX.flame.perTick; n > 0; n--) {
          if (n < 1 && Math.random() > n) break;
          flameAt(p.pos.x + rnd(-1.7, 1.7), p.pos.y, p.pos.z + rnd(0.2, 8), p.idx, rnd(5, 9), Math.random() < 0.08);
        }
      } else if (p.streak === 2 && tickCount % FX.smokeEveryTicks === 0) {
        add({ kind: 'smoke', x: p.pos.x + rnd(-0.7, 0.7), y: p.pos.y, z: p.pos.z + rnd(5.5, 7), vx: rnd(-0.6, 0.6), vz: rnd(3, 5), life: 0.7, size: 3, owner: p.idx });
      }
      const speed = Math.hypot(p.vel.x, p.vel.y);
      if (p.turboOn && speed > 6 && p.pos.z < 0.5 && tickCount % FX.streakEveryTicks === 0) {
        add({
          kind: 'streak', x: p.pos.x - Math.sign(p.vel.x || p.facing) * rnd(1, 2), y: p.pos.y + rnd(-0.2, 0.2), z: rnd(0.6, 5.6),
          vx: p.vel.x * 0.25, vy: p.vel.y * 0.25, life: 0.18, size: Math.round(rnd(6, 13)), owner: p.idx,
        });
      }
    }
    const { ball } = state;
    const free = ball.mode === 'shot' || ball.mode === 'pass' || ball.mode === 'loose';
    if (ball.flaming && free) {
      for (let n = FX.flame.ballPerTick; n > 0; n--) {
        if (n < 1 && Math.random() > n) break;
        add({
          kind: 'flame', x: ball.pos.x + rnd(-0.25, 0.25) - ball.vel.x * rnd(0, 0.03), y: ball.pos.y, z: ball.pos.z + rnd(-0.3, 0.3) - ball.vel.z * rnd(0, 0.03),
          vx: ball.vel.x * 0.08, vz: rnd(0, 3), life: rnd(0.2, 0.42), size: rnd(4, 7), owner: BALL_OWNER,
        });
      }
    }
    if (state.phase === 'final') {
      for (let i = 0; i < FX.confettiPerTick; i++) {
        add({
          kind: 'confetti', x: rnd(0, VIEW.width), y: 0, z: -6, vx: rnd(-14, 14), vz: rnd(38, 74), life: 5.5, size: Math.random() < 0.5 ? 2 : 3,
          color: CONFETTI[Math.floor(Math.random() * CONFETTI.length)],
        });
      }
    }
  };

  const draw = (ctx: Ctx2D, cam: Camera, p: Particle) => {
    const t = p.age / p.life;
    if (p.kind === 'confetti') {
      const flip = Math.floor(p.age * 9 + p.x) % 2;
      ctx.fillStyle = p.color;
      ctx.fillRect(Math.round(p.x + Math.sin(p.age * 4 + p.life) * 4), Math.round(p.z), flip ? p.size : 1, flip ? 2 : p.size);
      return;
    }
    const at = project(p.x, p.y, p.z, cam);
    const x = Math.round(at.sx);
    const y = Math.round(at.sy);
    if (x < -20 || x > VIEW.width + 20) return;
    if (p.kind === 'feather') {
      if (t > 0.8 && Math.floor(p.age * 24) % 2) return;
      const frame = p.z <= 0 ? 1 : Math.floor(p.age * 5 + p.size) % FEATHER_FRAMES.length;
      const s = featherSprite(p.color, frame);
      blit(ctx, s, x - 4, y - 4);
      return;
    }
    if (p.kind === 'text') {
      if (t > 0.75 && Math.floor(p.age * 20) % 2) return;
      drawText(ctx, p.text, x, y - 9, { font: 'big', scale: 2, align: 'center', color: '#ffffff', color2: p.color, outline: '#0b0814' });
      return;
    }
    if (p.kind === 'star') {
      stars ??= [buildStar(8, ['#ffc83a', '#ffffff']), buildStar(14, ['#ff8a1c', '#fff6c0']), buildStar(17, ['#ff5a1c', '#ffc83a'])];
      const s = stars[Math.min(2, Math.floor(t * 3))];
      blit(ctx, s, x - s.width / 2, y - s.height / 2);
      return;
    }
    if (p.kind === 'streak') {
      const dir = p.vx >= 0 ? -1 : 1;
      ctx.fillStyle = t < 0.5 ? '#ffffff' : '#a8d8ff';
      ctx.fillRect(dir < 0 ? x - p.size : x, y, p.size, 1);
      return;
    }
    const tones = RAMPS[p.kind]!;
    ctx.fillStyle = tones[Math.min(tones.length - 1, Math.floor(t * tones.length))];
    const swelling = p.kind === 'flame' && t < 0.18;
    const grow = p.kind === 'smoke' || p.kind === 'dust' ? 0.6 + t * 0.7 : swelling ? 0.55 : 1 - t * 0.75;
    const size = Math.max(1, Math.round(p.size * grow));
    if (size >= 4) {
      const half = size >> 1;
      ctx.fillRect(x - half + 1, y - half, size - 2, size);
      ctx.fillRect(x - half, y - half + 1, size, size - 2);
    } else ctx.fillRect(x - (size >> 1), y - (size >> 1), size, size);
  };

  return {
    boardFlash,
    tick(state, uniforms) {
      colors = uniforms;
      tickCount++;
      for (const e of state.events) onEvent(state, e);
      emit(state);
      const dt = FX.tickSeconds;
      particles = particles.filter((p) => {
        p.age += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'feather') {
          p.vx *= FX.feathers.drag;
          p.vy *= FX.feathers.drag;
          p.vz = p.vz * FX.feathers.drag + FX.feathers.fall * (1 - FX.feathers.drag);
          if (p.z > 0.1) p.x += Math.sin(p.age * 5 + p.size) * FX.feathers.sway * dt;
        }
        p.vz += p.gravity * dt;
        p.z += p.vz * dt;
        if (p.kind === 'feather' && p.z < 0) p.z = p.vz = 0;
        if (p.kind === 'spark' && p.z < 0) p.vz = Math.abs(p.vz) * 0.4;
        return p.age < p.life;
      });
      shake = shake < 0.4 ? 0 : shake * FX.shake.decay;
      for (const i of [0, 1] as const) boardFlash[i] = Math.max(0, boardFlash[i] - dt);
    },
    drawOwned(ctx, cam, owner, front) {
      for (const p of particles) if (p.owner === owner && p.front === front) draw(ctx, cam, p);
    },
    drawFree(ctx, cam) {
      for (const p of particles) if (p.owner === NO_OWNER) draw(ctx, cam, p);
    },
    shakeOffset() {
      if (shake === 0) return { x: 0, y: 0 };
      const sign = tickCount % 2 ? 1 : -1;
      return { x: Math.round(sign * shake * 0.45 * (tickCount % 3 === 0 ? 1 : 0.5)), y: Math.round(-sign * shake * 0.8) };
    },
    reset() {
      particles = [];
      shake = 0;
      boardFlash[0] = boardFlash[1] = 0;
    },
  };
}
