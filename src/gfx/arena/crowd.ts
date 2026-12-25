import { VIEW, type Camera } from '../../shared/projection';
import { asImage, type Ctx2D, type Surface } from '../canvas';
import { PixelBuffer, hash, mix, rgb } from '../pixels';
import { layerScroll, layerWidth } from './layer';
import type { ArenaTheme } from './themes';

export const CROWD = {
  /** Horizontal pixels that one animation chunk covers. */
  chunk: 34,
  spacing: 15,
  personHeight: 30,
  idleRate: 1.6,
  hypeRate: 7,
  flashChance: 0.5,
} as const;

export interface CrowdRow {
  /** Screen y of the lowest visible body pixel. */
  base: number;
  scale: number;
}

type Pose = 'sit' | 'sway' | 'cheer' | 'jump';
const POSES: Pose[] = ['sit', 'sway', 'cheer', 'jump'];
interface Plumage {
  head: string;
  crest: string;
  beak: string;
  shape: 'smooth' | 'tuft' | 'cheek' | 'ears';
}
const PLUMAGE: Plumage[] = [
  { head: '#2c8a58', crest: '#1c6440', beak: '#ffc83a', shape: 'smooth' },
  { head: '#f4f2ea', crest: '#dcd8ec', beak: '#ff8a24', shape: 'smooth' },
  { head: '#383444', crest: '#242030', beak: '#8a8494', shape: 'cheek' },
  { head: '#f08aa8', crest: '#d8608a', beak: '#3a2c38', shape: 'smooth' },
  { head: '#a07048', crest: '#6a4428', beak: '#ffb040', shape: 'ears' },
  { head: '#4a8ae0', crest: '#ffd650', beak: '#ff9a34', shape: 'tuft' },
  { head: '#e84a3c', crest: '#ffc83a', beak: '#ffd878', shape: 'tuft' },
  { head: '#ffe06a', crest: '#f0b030', beak: '#ff7a24', shape: 'tuft' },
];

function paintPerson(b: PixelBuffer, cx: number, base: number, seed: number, pose: Pose, theme: ArenaTheme, dim: number): void {
  const ambient = rgb(theme.crowd.ambient);
  const tone = (hex: string, shade = 0) => mix(mix(rgb(hex), 0x000000, shade), ambient, dim);
  const pick = (list: string[], salt: number) => list[Math.floor(hash(seed, salt) * list.length)];
  const shirt = pick(theme.crowd.shirts, 1);
  const bird = PLUMAGE[Math.floor(hash(seed, 2) * PLUMAGE.length)];
  const skin = bird.head;
  const excited = pose === 'cheer' || pose === 'jump';
  const lift = pose === 'jump' ? 2 + Math.floor(hash(seed, 4) * 4) : pose === 'cheer' ? Math.floor(hash(seed, 5) * 2) : pose === 'sway' ? Math.floor(hash(seed, 6) * 2) : 0;
  const lean = pose === 'sway' && hash(seed, 7) > 0.6 ? 1 : 0;
  const x = cx + lean;
  const y = base - lift;
  const ink = mix(0x0b0814, ambient, dim * 0.4);

  b.rect(x - 6, y - 9, 12, 9 + lift + 3, ink);
  b.rect(x - 5, y - 10, 10, 1, ink);
  b.rect(x - 5, y - 9, 10, 9 + lift + 3, tone(shirt));
  b.rect(x + 2, y - 8, 3, 8 + lift + 3, tone(shirt, 0.28));
  if (hash(seed, 8) > 0.6) b.rect(x - 5, y - 5, 10, 2, tone(pick(theme.crowd.shirts, 9)));

  const armsUp = excited && hash(seed, 10) > 0.22;
  if (armsUp) {
    const spread = pose === 'jump' ? 1 : 0;
    for (const side of [-1, 1]) {
      const ax = side < 0 ? x - 8 - spread : x + 6 + spread;
      const high = 9 + Math.floor(hash(seed, 11 + side) * 4);
      b.rect(ax - 1, y - 9 - high, 4, high + 4, ink);
      b.rect(ax, y - 8 - high, 2, high + 2, tone(shirt, 0.12));
      b.rect(ax, y - 8 - high, 2, 4, tone(skin));
    }
    if (hash(seed, 13) > 0.86) {
      const sx = x - 8;
      b.rect(sx, y - 27, 17, 7, ink);
      b.rect(sx + 1, y - 26, 15, 5, tone('#f8f0d8'));
      for (let i = 0; i < 4; i++) b.rect(sx + 3 + i * 3, y - 25, 2, 3, tone(pick(['#d8232a', '#3b2a8c', '#1f8a4c'], 14)));
    }
  }

  const hy = y - 18;
  b.rect(x - 4, hy, 8, 9, ink);
  b.rect(x - 3, hy - 1, 6, 11, ink);
  b.rect(x - 3, hy + 1, 6, 7, tone(skin));
  b.rect(x + 1, hy + 2, 2, 6, tone(skin, 0.16));
  const style = hash(seed, 15);
  if (theme.crowd.hats === 'helmet') {
    b.rect(x - 5, hy - 2, 10, 11, tone('#e8f4ff', 0.05));
    b.rect(x - 4, hy - 3, 8, 13, tone('#e8f4ff', 0.05));
    b.rect(x - 4, hy, 8, 7, tone('#2a6a8c'));
    b.rect(x - 3, hy + 1, 6, 5, tone(skin, 0.1));
    b.rect(x - 4, hy, 2, 2, tone('#ffffff'));
  } else if (theme.crowd.hats === 'hood' && style > 0.6) {
    b.rect(x - 4, hy - 1, 8, 3, tone(shirt, 0.15));
    b.rect(x - 4, hy, 2, 9, tone(shirt, 0.15));
    b.rect(x + 2, hy, 2, 9, tone(shirt, 0.3));
  } else if (style > 0.82) {
    b.rect(x - 4, hy - 1, 8, 3, tone(pick(theme.crowd.shirts, 16)));
    b.rect(x - 6, hy + 1, 5, 1, tone(pick(theme.crowd.shirts, 16), 0.3));
  } else if (bird.shape === 'tuft') {
    b.rect(x - 1, hy - 4, 2, 5, tone(bird.crest));
    b.rect(x - 3, hy - 2, 2, 3, tone(bird.crest));
    b.rect(x + 1, hy - 2, 2, 3, tone(bird.crest, 0.15));
  } else if (bird.shape === 'ears') {
    b.rect(x - 4, hy - 2, 2, 4, tone(bird.crest));
    b.rect(x + 2, hy - 2, 2, 4, tone(bird.crest));
  } else b.rect(x - 3, hy, 6, 2, tone(bird.crest));
  if (bird.shape === 'cheek' && theme.crowd.hats !== 'helmet') b.rect(x - 3, hy + 5, 6, 3, tone('#f0ece4'));

  const eyes = mix(0x140c18, ambient, dim * 0.5);
  const white = tone('#ffffff');
  for (const ex of [x - 3, x + 1]) {
    b.rect(ex, hy + 2, 2, 2, white);
    b.set(ex + (ex < x ? 1 : 0), hy + 3, eyes);
  }
  b.rect(x - 2, hy + 4, 4, 1, tone(bird.beak));
  if (excited) {
    b.rect(x - 1, hy + 5, 2, 2, tone('#7a1420'));
    b.rect(x - 2, hy + 7, 4, 1, tone(bird.beak, 0.2));
  } else b.rect(x - 1, hy + 5, 2, 1, tone(bird.beak, 0.2));
}

interface RowArt {
  row: CrowdRow;
  poses: Surface[];
  top: number;
  width: number;
}

export interface Crowd {
  /** Draw every row, back to front. excitement 0..1, t in seconds. */
  draw(ctx: Ctx2D, cam: Camera, t: number, excitement: number): void;
}

export function buildCrowd(theme: ArenaTheme, rows: CrowdRow[]): Crowd {
  const art: RowArt[] = rows.map((row, index) => {
    const width = layerWidth(row.scale);
    const dim = theme.crowd.dim[Math.min(index, theme.crowd.dim.length - 1)];
    const poses = POSES.map((pose) => {
      const b = new PixelBuffer(width, CROWD.personHeight + 4);
      const seat = mix(rgb(theme.crowd.seat), rgb(theme.crowd.ambient), dim * 0.6);
      b.rect(0, CROWD.personHeight - 7, width, 11, seat);
      b.rect(0, CROWD.personHeight - 7, width, 1, mix(seat, 0xffffff, 0.12));
      for (let i = 0; i * CROWD.spacing < width; i++) {
        const seed = i * 131 + index * 977 + 17;
        if (hash(seed, 40) < 0.07) continue;
        const cx = i * CROWD.spacing + 8 + (index % 2) * 7 + Math.floor(hash(seed, 41) * 3);
        paintPerson(b, cx, CROWD.personHeight, seed, pose, theme, dim);
      }
      return b.toSurface();
    });
    return { row, poses, top: row.base - CROWD.personHeight, width };
  });

  return {
    draw(ctx, cam, t, excitement) {
      for (let r = art.length - 1; r >= 0; r--) {
        const { row, poses, top, width } = art[r];
        const scroll = layerScroll(width, row.scale, cam);
        const first = Math.max(0, Math.floor(-scroll / CROWD.chunk));
        const last = Math.min(Math.ceil(width / CROWD.chunk), Math.ceil((VIEW.width - scroll) / CROWD.chunk));
        for (let c = first; c < last; c++) {
          const mood = hash(c, r, 21);
          const hyped = excitement > 0.08 + mood * 0.8;
          const beat = Math.floor(t * (hyped ? CROWD.hypeRate : CROWD.idleRate) + mood * 8);
          const pose = hyped ? 2 + (beat & 1) : (beat + (hash(c, r, beat >> 2) > 0.5 ? 1 : 0)) & 1;
          const sx = c * CROWD.chunk;
          const w = Math.min(CROWD.chunk, width - sx);
          const h = CROWD.personHeight + 4;
          ctx.drawImage(asImage(poses[pose]), sx, 0, w, h, scroll + sx, top + cam.shakeY, w, h);
        }
      }
      if (excitement > CROWD.flashChance) drawFlashes(ctx, cam, art, t, excitement);
    },
  };
}

function drawFlashes(ctx: Ctx2D, cam: Camera, art: RowArt[], t: number, excitement: number): void {
  const step = Math.floor(t * 18);
  const count = Math.floor((excitement - CROWD.flashChance) * 9);
  for (let i = 0; i < count; i++) {
    const { row, top } = art[Math.floor(hash(step, i, 31) * art.length)];
    const x = Math.floor(hash(step, i, 32) * VIEW.width + cam.shakeX);
    const y = Math.floor(top + 8 + hash(step, i, 33) * 8 + cam.shakeY);
    const arm = row.scale > 0.75 ? 5 : 3;
    ctx.fillStyle = '#bfe8ff';
    ctx.fillRect(x - arm, y, arm * 2 + 1, 1);
    ctx.fillRect(x, y - arm, 1, arm * 2 + 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - 1, y - 1, 3, 3);
    ctx.fillRect(x - 2, y, 5, 1);
    ctx.fillRect(x, y - 2, 1, 5);
  }
}
