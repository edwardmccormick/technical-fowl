// Placeholder sprite system: flat block figures. The sprites module replaces this file.
import { createCanvas } from '../canvas';
import type { AnimRequest, AthleteLook, HeadInfo, SpriteFrame, SpriteSystem } from './api';

export function createSpriteSystem(): SpriteSystem {
  const cache = new Map<string, SpriteFrame>();
  return {
    getFrame(look: AthleteLook, req: AnimRequest): SpriteFrame {
      const key = `${look.uniform.primary}|${req.facing}|${req.hasBall}`;
      let frame = cache.get(key);
      if (!frame) {
        const { canvas, ctx } = createCanvas(32, 64);
        ctx.fillStyle = '#101018';
        ctx.fillRect(8, 20, 16, 44);
        ctx.fillStyle = look.uniform.primary;
        ctx.fillRect(9, 21, 14, 24);
        ctx.fillStyle = '#c68642';
        ctx.fillRect(7, 2, 18, 18);
        frame = {
          canvas,
          ax: 16,
          ay: 63,
          ball: { dx: req.facing * 12, dy: -28, behind: false },
          headTopDy: -62,
        };
        cache.set(key, frame);
      }
      return frame;
    },
    getPortrait(_look: AthleteLook, size: number) {
      const { canvas, ctx } = createCanvas(size, size);
      ctx.fillStyle = '#c68642';
      ctx.fillRect(4, 4, size - 8, size - 8);
      return canvas;
    },
    listHeads(): HeadInfo[] {
      return [{ id: 'default', label: 'DEFAULT', kind: 'human', secret: false }];
    },
  };
}
