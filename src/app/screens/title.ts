import { openBuildABird, openCareer } from '../career';
import { asImage, type Ctx2D } from '../../gfx/canvas';
import { drawText } from '../../gfx/font';
import { UI, drawCredits, drawPanel, drawTitleLogo } from '../../gfx/ui';
import { LEAGUE } from '../../meta';
import type { App } from '../context';
import { ATTRACT, AttractScene } from './attract';
import { MenuScene, menuHints } from './common';
import { openExhibition } from './exhibition';
import { openOptions } from './options';
import { MenuList, accepts, athleteLook, drawFooter } from './widgets';

const TITLE_LAYOUT = {
  logoY: 66,
  promptY: 128,
  creditsY: 235,
  blinkTicks: 36,
  /** Birds that jog across the floor line: team index, roster index. */
  parade: [[2, 0], [8, 2], [14, 1], [20, 3], [26, 0], [5, 4]] as const,
  paradeY: 226,
  paradeGap: 104,
  paradeSpeed: 46,
};

const MENU_LAYOUT = { logoY: 66, panel: { x: 138, y: 132, w: 204, h: 92 }, rowH: 19, taglineY: 233 };

function drawParade(ctx: Ctx2D, app: App, t: number): void {
  const { parade, paradeY, paradeGap, paradeSpeed } = TITLE_LAYOUT;
  const span = parade.length * paradeGap;
  ctx.fillStyle = UI.ink;
  ctx.fillRect(0, paradeY - 4, 480, 50);
  ctx.fillStyle = '#c46a12';
  ctx.fillRect(0, paradeY - 6, 480, 2);
  parade.forEach(([team, bird], i) => {
    const x = ((t * paradeSpeed + i * paradeGap) % span) - 60;
    const athlete = LEAGUE[team].roster[bird];
    const frame = app.sprites.getFrame(athleteLook(athlete, LEAGUE[team].uniform), {
      anim: i % 2 ? 'run' : 'dribbleRun', t: t + i * 0.37, dur: 0, variant: 0, facing: 1, hasBall: false,
    });
    ctx.drawImage(asImage(frame.canvas), Math.round(x - frame.ax), paradeY - frame.ay);
  });
}

export class TitleScene extends MenuScene {
  private idle = 0;

  resume(): void {
    super.resume();
    this.idle = 0;
  }

  protected update(): void {
    const { app } = this;
    const m = app.input.menu('any');
    const openMenu = () => app.scenes.push(new MainMenuScene(app));
    if (accepts(m)) {
      app.audio.play('menuConfirm');
      openMenu();
      return;
    }
    const touched = app.input.deviceJustPressedAnything().length > 0 || Object.values(m).some(Boolean);
    this.idle = touched ? 0 : this.idle + 1;
    if (this.idle >= ATTRACT.idleTicks) app.scenes.push(new AttractScene(app, openMenu));
  }

  protected draw(ctx: Ctx2D): void {
    drawParade(ctx, this.app, this.t);
    drawTitleLogo(ctx, 240, TITLE_LAYOUT.logoY, this.t);
    if (this.ticks % (TITLE_LAYOUT.blinkTicks * 2) < TITLE_LAYOUT.blinkTicks * 1.4) {
      drawText(ctx, 'PRESS START', 240, TITLE_LAYOUT.promptY, {
        font: 'big', scale: 2, align: 'center', color: '#ffffff', color2: UI.gold, outline: UI.ink, shadow: '#7a20a0',
      });
    }
    drawCredits(ctx, 240, TITLE_LAYOUT.creditsY);
    drawText(ctx, 'NO BIRDS WERE FOULED. SEVERAL WERE FOWLED.', 240, 260, { align: 'center', color: '#6a5ca8' });
  }
}

const TAGLINES: Record<string, string> = {
  exhibition: 'ONE GAME. FOUR BIRDS. ZERO FOUL CALLS.',
  career: 'CLIMB THE LADDER. TRY NOT TO LOOK AT THE GEESE.',
  build: 'PICK A SPECIES. PICK A NUMBER. PICK A FIGHT.',
  options: 'VOLUME, RULES, AND WHICH BUTTON HONKS.',
};

export class MainMenuScene extends MenuScene {
  private readonly menu = new MenuList([
    { id: 'exhibition', label: 'EXHIBITION' },
    { id: 'career', label: 'THE PECKING ORDER' },
    { id: 'build', label: 'BUILD-A-BIRD' },
    { id: 'options', label: 'OPTIONS' },
  ]);

  protected update(): void {
    const { app } = this;
    const event = this.menu.handle(app.input.menu('any'), app.audio);
    if (event.type === 'back') app.scenes.pop();
    if (event.type !== 'select') return;
    if (event.id === 'options') openOptions(app);
    else if (event.id === 'exhibition') openExhibition(app, this.device);
    else {
      // The career screens read player 1, so player 1 is the device that opened them.
      app.input.assign(0, this.device);
      if (event.id === 'career') openCareer(app);
      else openBuildABird(app);
    }
  }

  protected draw(ctx: Ctx2D): void {
    const { panel, rowH, logoY, taglineY } = MENU_LAYOUT;
    drawTitleLogo(ctx, 240, logoY, this.t);
    drawPanel(ctx, panel.x, panel.y, panel.w, panel.h, { style: 'steel' });
    this.menu.draw(ctx, panel.x + 9, panel.y + 9, panel.w - 18, this.t, { rowH, align: 'center' });
    drawText(ctx, TAGLINES[this.menu.current.id], 240, taglineY, { align: 'center', color: '#ffe08a', shadow: UI.ink });
    drawFooter(ctx, menuHints(this.app.input, this.device));
  }
}

export function openTitle(app: App): void {
  app.scenes.reset(new TitleScene(app));
}

export function openMainMenu(app: App): void {
  openTitle(app);
  app.scenes.push(new MainMenuScene(app));
}
