import { ARENA_IDS, type ArenaId } from '../../shared/types';
import type { Camera } from '../../shared/projection';
import type { Ctx2D } from '../canvas';
import { BACKDROP, buildBackdrop } from './backdrop';
import { buildCrowd } from './crowd';
import { buildFloor } from './floor';
import { buildHoops, type HoopPainter } from './hoop';
import { THEMES, type ArenaTheme } from './themes';

export { THEMES, type ArenaTheme } from './themes';
export { HOOP } from './hoop';

export interface Arena extends HoopPainter {
  id: ArenaId;
  theme: ArenaTheme;
  /** Sky or roof, stands, crowd and courtside boards. t in seconds, excitement 0..1. */
  drawBackdrop(ctx: Ctx2D, cam: Camera, t: number, excitement: number): void;
  drawFloor(ctx: Ctx2D, cam: Camera): void;
}

const arenas = new Map<ArenaId, Arena>();

export function resolveArenaId(id: string): ArenaId {
  return (ARENA_IDS as readonly string[]).includes(id) ? (id as ArenaId) : 'royal';
}

/** Build an arena, or return the cached one. The first call paints every static layer. */
export function getArena(arenaId: string): Arena {
  const id = resolveArenaId(arenaId);
  let arena = arenas.get(id);
  if (!arena) {
    const theme = THEMES[id];
    const backdrop = buildBackdrop(theme);
    const crowd = buildCrowd(theme, [...BACKDROP.rows[theme.backdrop]]);
    const floor = buildFloor(theme);
    arena = {
      id,
      theme,
      drawBackdrop(ctx, cam, t, excitement) {
        backdrop.drawBehindCrowd(ctx, cam, t, excitement);
        crowd.draw(ctx, cam, t, excitement);
      },
      drawFloor(ctx, cam) {
        floor.draw(ctx, cam);
        backdrop.drawBoards(ctx, cam);
      },
      ...buildHoops(theme),
    };
    arenas.set(id, arena);
  }
  return arena;
}
