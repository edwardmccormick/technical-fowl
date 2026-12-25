import type { Ctx2D } from '../../gfx/canvas';
import { drawText } from '../../gfx/font';
import { UI, drawCursor, drawPanel, drawSelection } from '../../gfx/ui';
import type { MenuInput } from '../../input';
import {
  CREATE_PLAYER_NAME,
  LADDER_NAME,
  SPECIES,
  attrTotal,
  ladderOrder,
  nextOpponent,
  removeProfile,
  teamsDefeated,
  type Profile,
} from '../../meta';
import type { HeadId } from '../../shared/types';
import type { App } from '../context';
import type { RunMatch } from '../flow';
import { drawHeroBird, drawStage, openEditor, openNewBird } from './editor';
import {
  CareerScene,
  DialogScene,
  HINT_BACK,
  HINT_OK,
  SHOWCASE,
  clipped,
  drawFooter,
  drawHeader,
  drawPortrait,
  drawScrollbar,
  fillRect,
  fitText,
  lookOf,
  persistSave,
} from './kit';
import { LadderScene } from './ladder';
import { CAREER_CONFIG, archetypeLabel, finalAttrs, menuUniform } from './model';

export type SelectMode = 'build' | 'career';

const LIST = { x: 6, y: 28, w: 286, h: 220, rowH: 34, rows: 6 };
const CARD = { x: 298, y: 28, w: 176, h: 220, plateY: 188 };

type Action = 'play' | 'edit' | 'delete';
const ACTIONS: Record<Action, string> = { play: 'PLAY CAREER', edit: 'EDIT BIRD', delete: 'DELETE' };

export class ProfileSelectScene extends CareerScene {
  private cursor = 0;
  private action = -1;

  constructor(
    app: App,
    private readonly mode: SelectMode,
    private readonly runMatch: RunMatch,
  ) {
    super(app);
    this.selectLast();
  }

  enter(): void {
    this.app.audio.playMusic('title');
  }

  resume(): void {
    this.app.audio.playMusic('title');
    this.cursor = Math.min(this.cursor, this.count - 1);
  }

  private get profiles(): Profile[] {
    return this.app.save.profiles;
  }

  private get canAdd(): boolean {
    return this.profiles.length < CAREER_CONFIG.maxProfiles;
  }

  private get count(): number {
    return Math.max(1, this.profiles.length + (this.canAdd ? 1 : 0));
  }

  private get actions(): Action[] {
    return this.mode === 'career' ? ['play', 'edit', 'delete'] : ['edit', 'play', 'delete'];
  }

  private selectLast(): void {
    this.cursor = Math.max(0, this.profiles.findIndex((profile) => profile.id === this.app.save.lastProfileId));
  }

  protected onMenu(m: MenuInput): void {
    const profile = this.profiles[this.cursor];
    if (this.action >= 0 && profile) {
      if (m.up || m.down) this.action = this.step(this.action, m.up ? -1 : 1, this.actions.length);
      else if (m.confirm || m.start) this.run(this.actions[this.action], profile);
      else if (m.back || m.left) {
        this.action = -1;
        this.play('menuBack');
      }
      return;
    }
    if (m.up || m.down) this.cursor = this.step(this.cursor, m.up ? -1 : 1, this.count);
    else if (m.confirm || m.start || (m.right && profile)) {
      this.play('menuConfirm');
      if (profile) this.action = 0;
      else this.create();
    } else if (m.back) this.leave();
  }

  private create(): void {
    openNewBird(this.app, (profile) => {
      this.selectLast();
      if (this.mode === 'career') this.openLadder(profile);
      else this.say(`${profile.name} HAS HATCHED!`);
    });
  }

  private openLadder(profile: Profile): void {
    this.app.save = { ...this.app.save, lastProfileId: profile.id };
    persistSave(this.app);
    this.action = -1;
    this.app.scenes.push(new LadderScene(this.app, profile.id, this.runMatch));
  }

  private run(action: Action, profile: Profile): void {
    this.play('menuConfirm');
    if (action === 'play') this.openLadder(profile);
    else if (action === 'edit') openEditor(this.app, profile, { onSaved: () => this.say('BIRD SAVED') });
    else {
      this.app.scenes.push(
        new DialogScene(this.app, {
          title: 'RELEASE THIS BIRD?',
          text: `${profile.name} and the whole ${profile.record.wins}-${profile.record.losses} career fly away for good.`,
          danger: true,
          options: [
            { label: 'KEEP THE BIRD' },
            {
              label: 'DELETE FOREVER',
              run: () => {
                this.app.save = removeProfile(this.app.save, profile.id);
                const saved = persistSave(this.app);
                this.action = -1;
                this.cursor = Math.min(this.cursor, this.count - 1);
                if (saved) this.say(`${profile.name} HAS LEFT THE FLOCK`);
              },
            },
          ],
        }),
      );
    }
  }

  protected draw(ctx: Ctx2D): void {
    drawHeader(ctx, this.mode === 'career' ? LADDER_NAME : CREATE_PLAYER_NAME, 'WHO IS PLAYING?');
    drawPanel(ctx, LIST.x, LIST.y, LIST.w, LIST.h);
    const first = Math.max(0, Math.min(this.cursor - LIST.rows + 2, this.count - LIST.rows));
    for (let i = first; i < Math.min(this.count, first + LIST.rows); i++) {
      this.drawRow(ctx, i, LIST.y + 7 + (i - first) * LIST.rowH);
    }
    drawScrollbar(ctx, LIST.x + LIST.w - 9, LIST.y + 7, LIST.rows * LIST.rowH - 2, first, LIST.rows, this.count);
    const profile = this.profiles[this.cursor];
    if (profile) this.drawCard(ctx, profile);
    else this.drawEggCard(ctx);
    drawFooter(ctx, this.app, [HINT_OK(profile ? 'SELECT' : 'HATCH'), HINT_BACK()]);
  }

  private drawRow(ctx: Ctx2D, index: number, y: number): void {
    const x = LIST.x + 7;
    const w = LIST.w - 18;
    const h = LIST.rowH - 3;
    const on = index === this.cursor;
    const profile = this.profiles[index];
    if (on && this.action < 0) drawSelection(ctx, x, y, w, h, this.t);
    else fillRect(ctx, x, y, w, h, on ? '#4a3a98' : 'rgba(8,4,24,0.4)');
    if (!profile) {
      drawEgg(ctx, x + 18, y + 16, 1);
      drawText(ctx, 'NEW BIRD', x + 42, y + 7, { font: 'big', color: on ? '#ffffff' : UI.gold, shadow: UI.ink });
      drawText(ctx, 'CRACK OPEN A FRESH EGG', x + 42, y + 20, { color: on ? '#fff3c4' : UI.textDim });
      return;
    }
    const small = on ? '#fff3c4' : UI.textDim;
    const look = lookOf(profile, menuUniform(this.app.save, profile));
    clipped(ctx, x + 1, y + 1, w - 2, h - 2, () => drawPortrait(ctx, this.app, look, x + 3, y - 1, 34));
    drawText(ctx, profile.name, x + 42, y + 5, { font: 'big', color: on ? '#ffffff' : '#e6dcff', shadow: UI.ink });
    const species = SPECIES[profile.appearance.headId as HeadId].label;
    drawText(ctx, fitText(profile.nickname || species, 100), x + 42, y + 19, { color: small });
    drawText(ctx, `${profile.record.wins}-${profile.record.losses}`, x + 190, y + 5, { font: 'big', align: 'center', color: UI.gold, shadow: UI.ink });
    drawText(ctx, 'RECORD', x + 190, y + 19, { align: 'center', color: small });
    drawText(ctx, `${teamsDefeated(profile)}/${ladderOrder().length}`, x + w - 6, y + 5, {
      font: 'big',
      align: 'right',
      color: UI.cool,
      shadow: UI.ink,
    });
    drawText(ctx, 'LADDER', x + w - 6, y + 19, { align: 'right', color: small });
  }

  private drawCard(ctx: Ctx2D, profile: Profile): void {
    const uniform = menuUniform(this.app.save, profile);
    const cx = CARD.x + CARD.w / 2;
    drawPanel(ctx, CARD.x, CARD.y, CARD.w, CARD.h, { style: 'gold' });
    const box = { x: CARD.x + 4, y: CARD.y + 4, w: CARD.w - 8, h: CARD.plateY - CARD.y - 4 };
    clipped(ctx, box.x, box.y, box.w, box.h, () => drawHeroBird(ctx, this.app, lookOf(profile, uniform), box, SHOWCASE, this.t));
    const plate = CARD.plateY + 2;
    fillRect(ctx, CARD.x + 4, plate - 2, CARD.w - 8, CARD.y + CARD.h - 2 - plate, UI.ink);
    fillRect(ctx, CARD.x + 4, plate - 2, CARD.w - 8, 1, UI.gold);
    if (this.action >= 0) {
      this.actions.forEach((action, i) => {
        const y = plate + 1 + i * 18;
        const on = i === this.action;
        if (on) drawSelection(ctx, CARD.x + 20, y, CARD.w - 40, 17, this.t, action === 'delete' ? UI.hot : UI.gold);
        drawText(ctx, ACTIONS[action], cx, y + 4, { font: 'big', align: 'center', color: on ? '#ffffff' : UI.textDim, shadow: UI.ink });
        if (on) drawCursor(ctx, CARD.x + 17, y + 8, this.t);
      });
      return;
    }
    const attrs = finalAttrs(profile);
    drawText(ctx, archetypeLabel(attrs), cx, plate + 3, { font: 'big', align: 'center', color: '#fff6c8', color2: UI.gold });
    const next = nextOpponent(profile);
    const facts: [string, string][] = [
      ['SPECIES', SPECIES[profile.appearance.headId as HeadId].label],
      ['POINTS', `${attrTotal(profile.attrs)}`],
      ['NEXT', next ? next.team.name : 'NOBODY LEFT'],
    ];
    facts.forEach(([label, value], i) => {
      const y = plate + 18 + i * 12;
      drawText(ctx, label, CARD.x + 12, y, { color: UI.textDim });
      drawText(ctx, fitText(value, 88), CARD.x + CARD.w - 12, y, { align: 'right', color: '#ffffff' });
    });
  }

  private drawEggCard(ctx: Ctx2D): void {
    const cx = CARD.x + CARD.w / 2;
    drawPanel(ctx, CARD.x, CARD.y, CARD.w, CARD.h, { style: 'gold' });
    const floor = CARD.plateY - 11;
    clipped(ctx, CARD.x + 4, CARD.y + 4, CARD.w - 8, CARD.plateY - CARD.y - 4, () => {
      drawStage(ctx, CARD.x + 4, CARD.y + 4, CARD.w - 8, floor, { primary: '#7a35e0', secondary: '#ffffff', trim: '#ffffff' }, this.t);
      const wobble = Math.floor(this.t * 6) % 8;
      drawEgg(ctx, cx + (wobble === 1 ? -2 : wobble === 3 ? 2 : 0), floor - 42, 4);
    });
    const plate = CARD.plateY + 2;
    fillRect(ctx, CARD.x + 4, plate - 2, CARD.w - 8, CARD.y + CARD.h - 2 - plate, UI.ink);
    fillRect(ctx, CARD.x + 4, plate - 2, CARD.w - 8, 1, UI.gold);
    drawText(ctx, 'NEW BIRD', cx, plate + 5, { font: 'big', align: 'center', color: '#fff6c8', color2: UI.gold });
    drawText(ctx, '40 POINTS. 16 SPECIES.', cx, plate + 24, { align: 'center', color: UI.text });
    drawText(ctx, 'NO REFUNDS ON SHELLS.', cx, plate + 38, { align: 'center', color: UI.textDim });
  }
}

const EGG_ROWS = [4, 7, 9, 10, 12, 13, 14, 15, 16, 17, 18, 18, 18, 18, 18, 17, 16, 14, 11, 7];

/** Speckled egg centered on cx, cy. */
export function drawEgg(ctx: Ctx2D, cx: number, cy: number, scale: number): void {
  const top = Math.round(cy - (EGG_ROWS.length * scale) / 2);
  const row = (i: number, grow: number, color: string, dy = 0) => {
    const half = Math.round((EGG_ROWS[i] * scale) / 2) + grow;
    fillRect(ctx, Math.round(cx) - half, top + i * scale + dy, half * 2, scale, color);
  };
  EGG_ROWS.forEach((_, i) => row(i, Math.max(1, scale / 2), UI.ink));
  row(0, 0, UI.ink, -Math.max(1, scale / 2));
  row(EGG_ROWS.length - 1, 0, UI.ink, Math.max(1, scale / 2));
  EGG_ROWS.forEach((_, i) => row(i, 0, i > 15 ? '#cdb58a' : i > 11 ? '#e6d3ab' : '#f7ecd0'));
  for (const [x, y] of [[-3, 6], [4, 4], [2, 10], [-6, 11], [6, 13], [-1, 15]]) {
    fillRect(ctx, Math.round(cx) + x * scale, top + y * scale, scale * 2, scale, '#8f6fd0');
  }
  fillRect(ctx, Math.round(cx) - 4 * scale, top + 3 * scale, scale, scale * 2, '#ffffff');
}
