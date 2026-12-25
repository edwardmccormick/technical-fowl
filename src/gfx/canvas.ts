// Canvas indirection so every renderer runs both in the browser and in Node (headless previews
// with @napi-rs/canvas). Rendering code must create canvases only through createCanvas().

export type Ctx2D = CanvasRenderingContext2D;

export interface Surface {
  width: number;
  height: number;
  getContext(kind: '2d'): Ctx2D | null;
}

type Factory = (width: number, height: number) => Surface;

let factory: Factory = (width, height) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas as unknown as Surface;
};

export function setCanvasFactory(next: Factory): void {
  factory = next;
}

export function createCanvas(width: number, height: number): { canvas: Surface; ctx: Ctx2D } {
  const canvas = factory(Math.max(1, Math.ceil(width)), Math.max(1, Math.ceil(height)));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context is not available');
  ctx.imageSmoothingEnabled = false;
  return { canvas, ctx };
}

/** Use as the image argument of ctx.drawImage. */
export function asImage(surface: Surface): CanvasImageSource {
  return surface as unknown as CanvasImageSource;
}
