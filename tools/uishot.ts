// Usage: npx tsx tools/uishot.ts <outDir>
import { savePng, createCanvas } from './headless';
import { LOGO_ICONS, type LogoSpec, type Uniform } from '../src/shared/types';
import { drawText } from '../src/gfx/font';
import {
  UI, barWidth, drawBar, drawButtonHint, drawCursor, drawLogo, drawMenuBackdrop, drawPanel, drawSelection, drawTitleLogo, drawCredits,
} from '../src/gfx/ui';

const out = process.argv[2] ?? '.';
const SHAPES: LogoSpec['shape'][] = ['shield', 'circle', 'diamond', 'star', 'hex', 'banner'];
const UNIFORMS: Uniform[] = [
  { primary: '#d8232a', secondary: '#ffc83a', trim: '#ffffff' },
  { primary: '#1c4fd0', secondary: '#ffffff', trim: '#ff8a1c' },
  { primary: '#1f8a4c', secondary: '#f4e04a', trim: '#ffffff' },
  { primary: '#6a2bb8', secondary: '#46d7ff', trim: '#ffffff' },
  { primary: '#16161e', secondary: '#ff5a1c', trim: '#d8d8e8' },
  { primary: '#f2f2f2', secondary: '#c81e5a', trim: '#1c1c3a' },
];

function sheet(name: string, w: number, h: number, scale: number, draw: (ctx: ReturnType<typeof createCanvas>['ctx']) => void) {
  const { canvas, ctx } = createCanvas(w, h);
  ctx.fillStyle = '#2a2448';
  ctx.fillRect(0, 0, w, h);
  draw(ctx);
  savePng(canvas, `${out}/${name}.png`, scale);
}

sheet('ui-title', 480, 270, 3, (ctx) => {
  drawMenuBackdrop(ctx, 3.1);
  drawTitleLogo(ctx, 240, 78, 2.9);
  drawCredits(ctx, 240, 232);
  drawPanel(ctx, 160, 150, 160, 74, { style: 'steel' });
  ['EXHIBITION', 'CAREER', 'CREATE PLAYER'].forEach((label, i) => {
    if (i === 1) drawSelection(ctx, 168, 157 + i * 20, 144, 17, 0.4);
    drawText(ctx, label, 240, 161 + i * 20, { font: 'big', align: 'center', color: i === 1 ? '#ffffff' : UI.textDim, shadow: UI.ink });
  });
  drawCursor(ctx, 163, 185, 0, 'right');
  drawCursor(ctx, 317, 185, 0, 'left');
  const used = drawButtonHint(ctx, 'A', 'SELECT', 180, 254);
  drawButtonHint(ctx, 'B', 'BACK', 180 + used + 14, 254, '#ff4f3a');
});

sheet('ui-kit', 480, 270, 3, (ctx) => {
  drawText(ctx, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 6, 6, { font: 'big' });
  drawText(ctx, '0123456789 .,!?:\'"-+/%&()#*<>', 6, 20, { font: 'big', color: UI.gold, color2: UI.goldDark, outline: UI.ink });
  drawText(ctx, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', 6, 36);
  drawText(ctx, '0123456789 .,!?:;\'"-+/\\%&()[]<>=#*$_', 6, 47, { color: UI.cool, shadow: UI.ink });
  drawText(ctx, 'SKY HIGH!', 6, 62, { font: 'big', scale: 2, color: '#fff6c8', color2: '#ff9d24', outline: UI.ink, shadow: '#7a20a0' });
  drawText(ctx, '1:07 98', 180, 62, { font: 'big', scale: 2, color: '#ffffff', outline: UI.ink });
  drawPanel(ctx, 6, 100, 120, 80, { style: 'steel', title: 'STEEL' });
  drawPanel(ctx, 132, 100, 90, 80, { style: 'gold' });
  drawPanel(ctx, 228, 100, 90, 80, { style: 'dark' });
  drawPanel(ctx, 324, 100, 90, 80, { style: 'red' });
  drawBar(ctx, 14, 114, 7);
  drawBar(ctx, 14, 130, 4, { preview: 6 });
  drawBar(ctx, 14, 146, 9, { preview: 7 });
  drawBar(ctx, 14 + barWidth() + 40, 114, 10, { dim: true });
  UNIFORMS.forEach((u, i) => {
    drawLogo(ctx, { shape: SHAPES[i], icon: LOGO_ICONS[i * 5] }, u, 40 + i * 70, 222, 62);
    drawLogo(ctx, { shape: SHAPES[i], icon: LOGO_ICONS[i * 5] }, u, 30 + i * 70, 262, 12);
  });
});

const cell = 36;
sheet('ui-logos', LOGO_ICONS.length / 2 * cell + 8, 2 * 4 * cell + 8, 2, (ctx) => {
  LOGO_ICONS.forEach((icon, i) => {
    const col = i % 17;
    const block = Math.floor(i / 17);
    for (let r = 0; r < 4; r++) {
      const shape = SHAPES[(i + r) % 6];
      drawLogo(ctx, { shape, icon }, UNIFORMS[(i + r * 2 + 1) % 6], 4 + col * cell + cell / 2, 4 + (block * 4 + r) * cell + cell / 2, r === 0 ? 32 : 30);
    }
  });
});
