// Headless rendering support for preview scripts. Import this file first in any tool that draws.
import { createCanvas as napiCreate } from '@napi-rs/canvas';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { setCanvasFactory, createCanvas, asImage, type Surface } from '../src/gfx/canvas';

setCanvasFactory((w, h) => napiCreate(w, h) as unknown as Surface);

/** Write a surface to a PNG file, scaled up by an integer factor with nearest-neighbor sampling. */
export function savePng(surface: Surface, path: string, scale = 1): void {
  let out = surface;
  if (scale !== 1) {
    const big = createCanvas(surface.width * scale, surface.height * scale);
    big.ctx.imageSmoothingEnabled = false;
    big.ctx.drawImage(asImage(surface), 0, 0, surface.width * scale, surface.height * scale);
    out = big.canvas;
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, (out as unknown as { toBuffer(mime: string): Buffer }).toBuffer('image/png'));
}

export { createCanvas, asImage };
