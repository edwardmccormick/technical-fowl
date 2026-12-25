import { describe, expect, it } from 'vitest';
import { createCanvas } from '../../tools/headless';
import { LOGO_ICONS, type LogoSpec } from '../../src/shared/types';
import { colorDistance } from '../../src/gfx/pixels';
import { drawText, measureText, textBitmap } from '../../src/gfx/font';
import { iconRows } from '../../src/gfx/logoIcons';
import { BIG_GLYPHS, SMALL_GLYPHS } from '../../src/gfx/fontGlyphs';
import { drawLogo, drawMenuBackdrop, drawTitleLogo } from '../../src/gfx/ui';
import { createMatchRenderer, matchUniforms } from '../../src/gfx/matchRenderer';
import { SCENARIOS, mockState, stubSprites } from './mockState';

function inked(draw: (ctx: ReturnType<typeof createCanvas>['ctx']) => void, w = 80, h = 80): { count: number; minX: number; maxX: number } {
  const { ctx } = createCanvas(w, h);
  draw(ctx);
  const { data } = ctx.getImageData(0, 0, w, h);
  let count = 0;
  let minX = w;
  let maxX = -1;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] === 0) continue;
    const x = ((i - 3) / 4) % w;
    count++;
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
  }
  return { count, minX, maxX };
}

describe('match renderer', () => {
  for (const name of Object.keys(SCENARIOS)) {
    it(`fills the whole frame for "${name}"`, () => {
      const { state, warmup } = SCENARIOS[name]();
      const renderer = createMatchRenderer(stubSprites());
      const { ctx } = createCanvas(480, 270);
      for (let i = 0; i < warmup; i++) {
        renderer.onTick(state);
        state.events = [];
        state.tick++;
      }
      renderer.render(ctx, state, 0.5);
      const { data } = ctx.getImageData(0, 0, 480, 270);
      let holes = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] !== 255) holes++;
      expect(holes).toBe(0);
    });
  }

  it('renders before the first tick and after a reset', () => {
    const renderer = createMatchRenderer(stubSprites());
    const { ctx } = createCanvas(480, 270);
    renderer.render(ctx, mockState(), 0);
    renderer.reset();
    renderer.render(ctx, mockState('lunar'), 1);
  });

  it('does not change the game state', () => {
    const { state } = SCENARIOS.slam();
    const before = JSON.stringify(state);
    const renderer = createMatchRenderer(stubSprites());
    renderer.onTick(state);
    renderer.render(createCanvas(480, 270).ctx, state, 0.5);
    expect(JSON.stringify(state)).toBe(before);
  });

  it('keeps the ball on screen while it crosses the court', () => {
    const state = mockState();
    const renderer = createMatchRenderer(stubSprites());
    const { ctx } = createCanvas(480, 270);
    for (let i = 0; i < 240; i++) {
      state.ball.pos.x = 5 + i * 0.35;
      renderer.onTick(state);
      if (i % 20 === 0) {
        renderer.render(ctx, state, 1);
        expect(Math.abs(state.ball.pos.x - renderer.getCamera().x)).toBeLessThan(24);
      }
    }
  });

  it('separates teams with similar primaries', () => {
    const state = mockState();
    state.setup.teams[1].uniform = { primary: '#d02028', secondary: '#1c2a80', trim: '#ffffff' };
    const [a, b] = matchUniforms(state);
    expect(colorDistance(a.primary, b.primary)).toBeGreaterThan(0.24);
  });
});

describe('font', () => {
  it('has rectangular glyphs of the right height', () => {
    for (const [table, height] of [[SMALL_GLYPHS, 7], [BIG_GLYPHS, 9]] as const) {
      for (const [char, art] of Object.entries(table)) {
        const rows = art.split('/');
        expect(rows.length, `rows of "${char}"`).toBe(height);
        expect(new Set(rows.map((r) => r.length)).size, `widths of "${char}"`).toBe(1);
      }
    }
  });

  it('measures what it draws', () => {
    for (const font of ['small', 'big'] as const) {
      for (const scale of [1, 2, 3, 4]) {
        const width = measureText('HOH', { font, scale });
        const ink = inked((ctx) => drawText(ctx, 'HOH', 3, 3, { font, scale }), 160, 60);
        expect(ink.maxX - ink.minX + 1).toBe(width);
        expect(textBitmap('HOH', font, scale)[0].length).toBe(width);
      }
    }
    expect(measureText('')).toBe(0);
  });

  it('aligns to the anchor', () => {
    const width = measureText('HH');
    expect(inked((ctx) => drawText(ctx, 'HH', 60, 3, { align: 'right' })).maxX).toBe(59);
    expect(inked((ctx) => drawText(ctx, 'HH', 40, 3, { align: 'center' })).minX).toBe(Math.round(40 - width / 2));
  });
});

describe('logos', () => {
  const uniform = { primary: '#d8232a', secondary: '#ffc83a', trim: '#ffffff' };
  const shapes: LogoSpec['shape'][] = ['shield', 'circle', 'diamond', 'star', 'hex', 'banner'];

  it('has a 16x16 bitmap for every icon', () => {
    for (const icon of LOGO_ICONS) {
      const rows = iconRows(icon);
      expect(rows.length, icon).toBe(16);
      for (const row of rows) expect(row, icon).toMatch(/^[#ox.]{16}$/);
      expect(rows.join('').replace(/\./g, '').length, icon).toBeGreaterThan(40);
    }
  });

  it('draws every icon in every shape', () => {
    for (const icon of LOGO_ICONS) {
      expect(inked((ctx) => drawLogo(ctx, { shape: 'shield', icon }, uniform, 40, 40, 14)).count, icon).toBeGreaterThan(30);
    }
    for (const shape of shapes) {
      expect(inked((ctx) => drawLogo(ctx, { shape, icon: 'crown' }, uniform, 40, 40, 48)).count, shape).toBeGreaterThan(700);
    }
  });

  it('draws the title and the menu backdrop at any time', () => {
    for (const t of [0, 0.4, 7.7, 100]) {
      expect(inked((ctx) => { drawMenuBackdrop(ctx, t); drawTitleLogo(ctx, 240, 100, t); }, 480, 270).count).toBe(480 * 270);
    }
  });
});
