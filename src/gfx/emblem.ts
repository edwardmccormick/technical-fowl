import type { PixelBuffer, Point, Rgb } from './pixels';

const FOOT: readonly Point[] = [
  [-0.16, 0.78], [-0.84, -0.42], [-0.9, -0.62], [-0.72, -0.7], [-0.4, -0.38], [-0.14, -0.66], [-0.1, -0.92],
  [0.1, -0.92], [0.14, -0.66], [0.4, -0.38], [0.72, -0.7], [0.9, -0.62], [0.84, -0.42], [0.16, 0.78], [0.12, 0.95], [-0.12, 0.95],
];

function insidePolygon(points: readonly Point[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

/** Webbed duck foot in a -1..1 box, toes toward -y. "bone" is the ridge along each toe. */
export function footTone(u: number, v: number): 'web' | 'bone' | null {
  if (!insidePolygon(FOOT, u, v)) return null;
  if (v > 0.72) return 'bone';
  const along = (0.72 - v) / 1.4;
  const reach = Math.abs(u);
  return reach < 0.09 || Math.abs(reach - along * 0.92) < 0.1 ? 'bone' : 'web';
}

export function paintFoot(b: PixelBuffer, x: number, y: number, w: number, h: number, bone: Rgb, web: Rgb): void {
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const tone = footTone(((px + 0.5) / w) * 2 - 1, ((py + 0.5) / h) * 2 - 1);
      if (tone) b.set(x + px, y + py, tone === 'bone' ? bone : web);
    }
  }
}
