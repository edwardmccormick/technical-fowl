import type { Ctx2D } from '../../gfx/canvas';
import { drawText } from '../../gfx/font';
import { UI } from '../../gfx/ui';
import { LEAGUE, bestPair, makeTeamSetup, type Team } from '../../meta';
import { VIEW } from '../../shared/projection';
import { DEFAULT_RULES, type ControlSource, type MatchSetup } from '../../shared/types';
import type { App } from '../context';
import { MatchScene } from '../matchScene';
import type { Scene } from '../scene';
import { clashFreeUniforms, confirmLabel } from './common';
import { newSeed } from './seed';
import { accepts, cycle, drawHints } from './widgets';

export const ATTRACT = {
  /** Ticks without input on the title before the demo starts. */
  idleTicks: 12 * 60,
  maxTicks: 45 * 60,
  periodSeconds: 60,
  strip: { y: 243, coinY: 248 },
  coinBlink: 50,
} as const;

const CPU: ControlSource = { kind: 'cpu' };

export function demoSetup(seed: number): MatchSetup {
  const first = seed % LEAGUE.length;
  const gap = 1 + (Math.floor(seed / LEAGUE.length) % (LEAGUE.length - 1));
  const teams: [Team, Team] = [LEAGUE[first], LEAGUE[cycle(first, gap, LEAGUE.length)]];
  const uniforms = clashFreeUniforms(teams);
  const side = (i: 0 | 1) => {
    const ids = bestPair(teams[i]).map((a) => a.id) as [string, string];
    return { ...makeTeamSetup(teams[i], ids, [CPU, CPU]), uniform: uniforms[i] };
  };
  return {
    teams: [side(0), side(1)],
    rules: { ...DEFAULT_RULES, periodSeconds: ATTRACT.periodSeconds },
    seed,
    difficulty: 'allstar',
    arenaId: teams[0].arenaId,
    modifiers: {},
  };
}

/** Demo match between CPU teams. Any button, the end of a period, or the time limit closes it. */
export class AttractScene implements Scene {
  private readonly match: MatchScene;
  private ticks = 0;
  private over = false;

  constructor(
    private readonly app: App,
    /** Runs after the demo closes because a player pressed START or confirm. */
    private readonly onStart: () => void,
  ) {
    const end = () => {
      this.over = true;
    };
    this.match = new MatchScene(app, demoSetup(newSeed()), { periodEnd: end, final: end });
  }

  enter(): void {
    this.match.enter();
    this.app.audio.stopMusic();
  }

  exit(): void {
    this.match.exit();
  }

  tick(): void {
    const { input, audio, scenes } = this.app;
    this.ticks++;
    const pressed = input.deviceJustPressedAnything().length > 0;
    if (!pressed && !this.over && this.ticks < ATTRACT.maxTicks) {
      this.match.tick();
      return;
    }
    const start = pressed && accepts(input.menu('any'));
    scenes.pop();
    if (start) {
      audio.play('menuConfirm');
      this.onStart();
    }
  }

  render(ctx: Ctx2D, alpha: number): void {
    this.match.render(ctx, alpha);
    const { strip, coinBlink } = ATTRACT;
    const cx = VIEW.width / 2;
    ctx.fillStyle = UI.ink;
    ctx.fillRect(0, strip.y, VIEW.width, VIEW.height - strip.y);
    ctx.fillStyle = UI.gold;
    ctx.fillRect(0, strip.y - 1, VIEW.width, 1);
    if (this.ticks % coinBlink < coinBlink * 0.65) {
      drawText(ctx, 'INSERT COIN', cx, strip.coinY, {
        font: 'big', scale: 2, align: 'center', color: '#fff6c8', color2: '#ff9d24', shadow: '#7a20a0',
      });
    }
    drawText(ctx, 'DEMO', 12, strip.coinY + 1, { color: UI.cool });
    drawText(ctx, 'COINS DO NOTHING', 12, strip.coinY + 11, { color: '#9d90c4' });
    const device = this.app.input.slots.find((d) => d !== null) ?? 'kb1';
    drawHints(ctx, [[device.startsWith('gp') ? 'START' : confirmLabel(this.app.input, device), 'PRESS START']], VIEW.width - 62, strip.coinY + 3);
  }
}
