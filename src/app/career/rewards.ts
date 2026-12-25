import type { Ctx2D } from '../../gfx/canvas';
import { drawText, measureText } from '../../gfx/font';
import { hash } from '../../gfx/pixels';
import { UI, drawCursor, drawLogo, drawPanel, drawSelection } from '../../gfx/ui';
import type { MenuInput } from '../../input';
import { SPECIES, budgetFor, getTeam, type Profile, type Unlock } from '../../meta';
import { VIEW } from '../../shared/projection';
import type { HeadId } from '../../shared/types';
import type { App } from '../context';
import { drawHeroBird, openEditor } from './editor';
import type { AfterMatch } from './game';
import {
  CareerScene,
  HINT_OK,
  PARTY,
  clipped,
  drawFooter,
  drawHeader,
  drawLines,
  drawPortrait,
  fillRect,
  fitText,
  frameRect,
  lookOf,
} from './kit';
import { menuUniform, profileById } from './model';

export const hasRewards = (after: AfterMatch): boolean => after.pointsAwarded > 0 || after.unlocks.length > 0;

const REVEAL_TICKS = 22;
const FEATHERS = { count: 46, colors: ['#ffffff', '#ffe27a', '#ff8f6a', '#8fe6ff', '#c9a8ff'] };

function drawFeathers(ctx: Ctx2D, t: number): void {
  for (let i = 0; i < FEATHERS.count; i++) {
    const speed = 22 + hash(i, 1) * 34;
    const y = Math.round((hash(i, 2) * 320 + t * speed) % (VIEW.height + 30)) - 15;
    const x = Math.round(hash(i, 3) * VIEW.width + Math.sin(t * 1.7 + i) * 10);
    const tilt = Math.sin(t * 2 + i * 1.3) > 0 ? 1 : -1;
    const color = FEATHERS.colors[i % FEATHERS.colors.length];
    for (let k = 0; k < 6; k++) fillRect(ctx, x + k * tilt, y - k, 2, 2, color);
    fillRect(ctx, x + 2 * tilt, y - 1, 3, 2, color);
    fillRect(ctx, x - tilt, y + 1, 1, 2, '#b8a890');
  }
}

const KIND_LABELS: Record<Unlock['kind'], string> = {
  head: 'NEW SPECIES',
  arena: 'NEW ARENA',
  modifier: 'NEW MODIFIER',
  team: 'NEW TEAM',
};

const CARDS = { x: 170, y: 104, w: 148, h: 34, gap: 4, max: 6, icon: 30 };
const BIG_CARD = { x: 182, y: 108, h: 96, size: 78, textW: 186 };

export class RewardsScene extends CareerScene {
  private selected = 0;
  private revealed = 0;
  private readonly options: ('spend' | 'continue')[];

  constructor(
    app: App,
    private readonly profileId: string,
    private readonly after: AfterMatch,
  ) {
    super(app);
    this.options = after.pointsAwarded > 0 ? ['spend', 'continue'] : ['continue'];
  }

  private get itemCount(): number {
    return (this.after.pointsAwarded > 0 ? 1 : 0) + Math.min(CARDS.max, this.after.unlocks.length);
  }

  enter(): void {
    this.play('unlock');
    this.play('cheer');
  }

  tick(): void {
    const due = Math.min(this.itemCount, 1 + Math.floor(this.frames / REVEAL_TICKS));
    if (due > this.revealed) {
      if (this.revealed > 0) this.play('sting');
      this.revealed = due;
    }
    super.tick();
  }

  protected onMenu(m: MenuInput): void {
    if (m.left || m.right || m.up || m.down) this.selected = this.step(this.selected, m.left || m.up ? -1 : 1, this.options.length);
    else if (m.confirm || m.start) {
      if (this.revealed < this.itemCount) {
        this.frames = this.itemCount * REVEAL_TICKS;
        return;
      }
      this.play('menuConfirm');
      const spend = this.options[this.selected] === 'spend';
      const { app } = this;
      app.scenes.pop();
      if (spend) openEditor(app, profileById(app.save, this.profileId)!, { tab: 'SKILLS', inside: true });
    } else if (m.back && this.revealed >= this.itemCount) this.leave();
  }

  protected draw(ctx: Ctx2D): void {
    const { after, app } = this;
    const profile = profileById(app.save, this.profileId)!;
    drawFeathers(ctx, this.t);
    drawHeader(ctx, 'SPOILS OF THE POND', `${after.won ? 'WON' : 'LOST'} ${after.score[0]}-${after.score[1]}`);
    drawHeroStage(ctx, app, profile, 6, 28, 150, 220, this.t);

    let shown = this.revealed;
    if (after.pointsAwarded > 0) {
      drawPanel(ctx, 162, 28, 312, 66, { style: 'gold' });
      const pop = this.frames < 10 ? 10 - this.frames : 0;
      drawText(ctx, `+${after.pointsAwarded}`, 206, 44 - pop, {
        font: 'big',
        scale: 4,
        align: 'center',
        color: '#fff6c8',
        color2: '#ff9d24',
        outline: UI.ink,
      });
      drawText(ctx, 'ATTRIBUTE POINTS!', 350, 44, { font: 'big', align: 'center', color: '#ffffff', shadow: UI.ink });
      drawText(ctx, `SKILL BUDGET IS NOW ${budgetFor(profile)}`, 350, 62, { align: 'center', color: UI.gold, shadow: UI.ink });
      drawText(ctx, 'YOURS TO KEEP. MOVE THEM ANY TIME.', 350, 75, { align: 'center', color: UI.textDim });
      shown--;
    } else {
      drawPanel(ctx, 162, 28, 312, 66);
      drawText(ctx, 'SOMETHING HATCHED!', 318, 46, { font: 'big', scale: 2, align: 'center', color: '#fff6c8', color2: '#ff9d24', outline: UI.ink });
      drawText(ctx, 'IT WAS NOT AN EGG A MINUTE AGO.', 318, 74, { align: 'center', color: UI.textDim });
    }
    if (after.unlocks.length === 1 && shown > 0) this.drawBigUnlock(ctx, profile, after.unlocks[0]);
    else after.unlocks.slice(0, Math.min(CARDS.max, shown)).forEach((unlock, i) => this.drawUnlock(ctx, profile, unlock, i));
    if (!after.unlocks.length) {
      drawPanel(ctx, 170, 118, 296, 66, { style: 'dark' });
      drawText(ctx, 'THE GYM SMELLS LIKE BIRDSEED.', 318, 136, { align: 'center', color: UI.text });
      drawText(ctx, 'SMART BIRDS SPEND NOW AND DUNK LATER.', 318, 152, { align: 'center', color: UI.textDim });
    }
    if (after.unlocks.length > CARDS.max) {
      drawText(ctx, `AND ${after.unlocks.length - CARDS.max} MORE!`, 466, 96, { align: 'right', color: UI.gold, shadow: UI.ink });
    }

    const buttonW = 146;
    const startX = 318 - (this.options.length * (buttonW + 6) - 6) / 2;
    this.options.forEach((option, i) => {
      const x = startX + i * (buttonW + 6);
      const on = i === this.selected;
      drawPanel(ctx, x, 222, buttonW, 26, { style: on ? 'gold' : 'dark' });
      if (on) drawSelection(ctx, x + 4, 226, buttonW - 8, 18, this.t);
      drawText(ctx, option === 'spend' ? 'SPEND POINTS' : 'CONTINUE', x + buttonW / 2, 231, {
        font: 'big',
        align: 'center',
        color: on ? '#ffffff' : UI.textDim,
        shadow: UI.ink,
      });
      if (on) drawCursor(ctx, x + 6, 235, this.t);
    });
    drawFooter(ctx, app, [HINT_OK('SELECT')]);
  }

  private drawBigUnlock(ctx: Ctx2D, profile: Profile, unlock: Unlock): void {
    const { x, y, size } = BIG_CARD;
    drawPanel(ctx, CARDS.x, y, CARDS.w * 2 + CARDS.gap, BIG_CARD.h, { style: 'dark' });
    fillRect(ctx, x, y + 9, size, size, '#4a3a98');
    frameRect(ctx, x, y + 9, size, size, UI.gold);
    clipped(ctx, x + 1, y + 10, size - 2, size - 2, () => this.drawIcon(ctx, profile, unlock, x + size / 2, y + 9 + size / 2, size, 56));
    const textX = x + size + 12;
    const info = unlock.kind === 'head' ? SPECIES[unlock.target as HeadId] : null;
    const team = unlock.kind === 'team' ? getTeam(unlock.target) : undefined;
    drawText(ctx, KIND_LABELS[unlock.kind], textX, y + 16, { color: UI.gold, shadow: UI.ink });
    drawText(ctx, info?.label ?? unlock.label, textX, y + 29, { font: 'big', color: '#ffffff', shadow: UI.ink });
    drawLines(ctx, info?.blurb ?? team?.blurb ?? 'Find it on the exhibition screens.', textX, y + 48, BIG_CARD.textW, 11, { color: UI.text });
  }

  private drawIcon(ctx: Ctx2D, profile: Profile, unlock: Unlock, cx: number, cy: number, portrait: number, badge: number): void {
    const uniform = menuUniform(this.app.save, profile);
    const team = unlock.kind === 'team' ? getTeam(unlock.target) : undefined;
    if (unlock.kind === 'head') {
      const look = {
        appearance: { headId: unlock.target, skinTone: 0, jerseyNumber: profile.appearance.jerseyNumber },
        uniform,
        height: 5,
        weight: 5,
        bigHead: false,
      };
      drawPortrait(ctx, this.app, look, cx - portrait / 2, cy - portrait / 2, portrait);
    } else if (team) drawLogo(ctx, team.logo, team.uniform, cx, cy, badge);
    else drawLogo(ctx, { shape: 'hex', icon: unlock.kind === 'arena' ? 'moon' : 'dice' }, uniform, cx, cy, badge);
  }

  private drawUnlock(ctx: Ctx2D, profile: Profile, unlock: Unlock, index: number): void {
    const x = CARDS.x + (index % 2) * (CARDS.w + CARDS.gap);
    const y = CARDS.y + Math.floor(index / 2) * (CARDS.h + CARDS.gap);
    drawPanel(ctx, x, y, CARDS.w, CARDS.h, { style: 'dark' });
    clipped(ctx, x + 4, y + 4, 34, CARDS.h - 8, () => this.drawIcon(ctx, profile, unlock, x + 20, y + CARDS.h / 2, CARDS.icon, 24));
    drawText(ctx, KIND_LABELS[unlock.kind], x + 40, y + 7, { color: UI.gold });
    const label = unlock.kind === 'head' ? SPECIES[unlock.target as HeadId].label : unlock.label;
    const wide = measureText(label, { font: 'big' }) > CARDS.w - 46;
    drawText(ctx, wide ? fitText(label, CARDS.w - 46) : label, x + 40, y + 18, { font: wide ? 'small' : 'big', color: '#ffffff', shadow: UI.ink });
  }
}

function drawHeroStage(ctx: Ctx2D, app: App, profile: Profile, x: number, y: number, w: number, h: number, t: number): void {
  const uniform = menuUniform(app.save, profile);
  drawPanel(ctx, x, y, w, h, { style: 'gold' });
  const box = { x: x + 4, y: y + 4, w: w - 8, h: h - 32 };
  clipped(ctx, box.x, box.y, box.w, box.h, () => drawHeroBird(ctx, app, lookOf(profile, uniform), box, PARTY, t));
  fillRect(ctx, x + 4, y + h - 28, w - 8, 24, UI.ink);
  fillRect(ctx, x + 4, y + h - 28, w - 8, 1, UI.gold);
  drawText(ctx, profile.name, x + w / 2, y + h - 19, { font: 'big', align: 'center', color: '#fff6c8', color2: UI.gold });
}

const CHAMPION_COPY = {
  champion: {
    title: 'TOP BIRD!',
    lines: [
      'THE GEESE HAVE LEFT THE POND.',
      'THEY HISSED THE WHOLE WAY OUT.',
      'NOBODY HELPED THEM PACK.',
      '',
      'THE PECKING ORDER HAS A NEW TOP PERCH',
    ],
    tail: 'STRANGE HONKING IS HEARD BEYOND THE POND...',
  },
  complete: {
    title: 'APEX POULTRY!',
    lines: [
      'EVERY TEAM ON EVERY PERCH: PLUCKED.',
      'SCIENTISTS WOULD LIKE A WORD.',
      'THE POND WILL BE RENAMED.',
      '',
      'THERE IS NOBODY LEFT ABOVE',
    ],
    tail: 'REMATCHES STAY OPEN. GRUDGES DO TOO.',
  },
};

export class ChampionScene extends CareerScene {
  constructor(
    app: App,
    private readonly profileId: string,
    private readonly after: AfterMatch,
    private readonly onDone: () => void,
  ) {
    super(app);
  }

  enter(): void {
    this.app.audio.playMusic('victory');
    this.play('cheer');
  }

  protected onMenu(m: MenuInput): void {
    if (this.frames < 45 || !(m.confirm || m.start || m.back)) return;
    this.play('menuConfirm');
    this.app.scenes.pop();
    this.onDone();
  }

  protected draw(ctx: Ctx2D): void {
    const profile = profileById(this.app.save, this.profileId)!;
    const copy = CHAMPION_COPY[this.after.champion ? 'champion' : 'complete'];
    drawHeroStage(ctx, this.app, profile, 6, 12, 176, 234, this.t);
    drawFeathers(ctx, this.t);
    drawPanel(ctx, 190, 62, 284, 184, { style: 'gold' });
    const bounce = Math.abs(Math.round(Math.sin(this.t * 4) * 3));
    drawText(ctx, copy.title, 332, 18 - bounce, {
      font: 'big',
      scale: copy.title.length > 10 ? 2 : 4,
      align: 'center',
      color: '#fff6c8',
      color2: '#ff9d24',
      outline: UI.ink,
      shadow: '#7a20a0',
    });
    copy.lines.forEach((line, i) => {
      if (this.frames > i * 12) drawText(ctx, line, 332, 80 + i * 14, { align: 'center', color: '#ffffff', shadow: UI.ink });
    });
    drawText(ctx, profile.name, 332, 152, { font: 'big', scale: 2, align: 'center', color: '#ffffff', color2: UI.cool, outline: UI.ink });
    drawText(ctx, `${this.after.score[0]}-${this.after.score[1]} FINAL    CAREER ${profile.record.wins}-${profile.record.losses}`, 332, 182, {
      align: 'center',
      color: UI.gold,
      shadow: UI.ink,
    });
    drawText(ctx, copy.tail, 332, 222, { align: 'center', color: this.app.ticks % 50 < 34 ? UI.good : UI.textDim, shadow: UI.ink });
    drawFooter(ctx, this.app, [HINT_OK('CONTINUE')]);
  }
}
