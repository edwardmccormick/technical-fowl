import type { SfxName } from '../../audio/sfx';
import type { Ctx2D } from '../../gfx/canvas';
import { drawText, measureText } from '../../gfx/font';
import { UI, drawPanel } from '../../gfx/ui';
import type { AthleteLook } from '../../gfx/sprites/api';
import type { MenuInput } from '../../input';
import { CREATE_PLAYER_NAME, SPECIES, createProfile, upsertProfile, type Profile } from '../../meta';
import type { HeadId, Uniform } from '../../shared/types';
import type { App } from '../context';
import {
  CareerScene,
  DialogScene,
  HINT_BACK,
  HINT_DPAD,
  HINT_OK,
  IDLE,
  SHOWCASE,
  clipped,
  drawBird,
  drawFooter,
  drawHeader,
  fillRect,
  fitText,
  frameRect,
  persistSave,
  previewAt,
  type PreviewStep,
} from './kit';
import { Draft, archetypeLabel, menuUniform, newProfileName, profileById } from './model';
import { KitPage, NamePage, PAGE, PerksPage, SavePage, SkillsPage, SpeciesPage, StatsPage, type EditorHost, type Page } from './pages';

export const EDITOR_TABS = ['NAME', 'SPECIES', 'KIT', 'SKILLS', 'PERKS', 'STATS', 'SAVE'] as const;
export type EditorTab = (typeof EDITOR_TABS)[number];

const HERO = { x: 6, y: 28, w: 150, h: 220, plateY: 201 };
const TABS = { y: 28, h: 16, pad: 7, gap: 2 };

export interface EditorOptions {
  isNew?: boolean;
  tab?: EditorTab;
  /** Focus starts inside the tab's page. */
  inside?: boolean;
  onSaved?(profile: Profile): void;
}

export class EditorScene extends CareerScene implements EditorHost {
  readonly draft: Draft;
  private readonly pages: Page[];
  private tab: number;
  private inside: boolean;

  constructor(
    readonly app: App,
    source: Profile,
    private readonly options: EditorOptions = {},
  ) {
    super(app);
    this.draft = new Draft(source, options.isNew ?? false);
    this.pages = [
      new NamePage(this),
      new SpeciesPage(this),
      new KitPage(this),
      new SkillsPage(this),
      new PerksPage(this),
      new StatsPage(this),
      new SavePage(this),
    ];
    this.tab = Math.max(0, EDITOR_TABS.indexOf(options.tab ?? 'NAME'));
    this.inside = options.inside ?? false;
    this.pages[this.tab].enter();
  }

  get t(): number {
    return super.t;
  }

  uniform(): Uniform {
    return menuUniform(this.app.save, this.draft.profile);
  }

  play(name: SfxName): void {
    super.play(name);
  }

  say(text: string, color?: string): void {
    super.say(text, color);
  }

  toTabs(): void {
    this.inside = false;
  }

  save(): void {
    const errors = this.draft.errors();
    if (errors.length) {
      this.play('turboEmpty');
      this.say('CANNOT SAVE THIS BIRD YET', UI.hot);
      return;
    }
    const current = profileById(this.app.save, this.draft.profile.id) ?? this.draft.profile;
    const saved = this.draft.mergeInto(current);
    this.app.save = upsertProfile(this.app.save, saved);
    if (!persistSave(this.app)) {
      this.play('turboEmpty');
      this.app.scenes.push(
        new DialogScene(this.app, {
          title: 'SAVE FAILED',
          text: 'The nest is full or blocked. Your bird lives in memory only until a save works.',
          danger: true,
          options: [{ label: 'TRY AGAIN', run: () => this.save() }, { label: 'LEAVE ANYWAY', run: () => this.finish(saved) }],
        }),
      );
      return;
    }
    this.play('unlock');
    this.finish(saved);
  }

  private finish(saved: Profile): void {
    this.app.scenes.pop();
    this.options.onSaved?.(saved);
  }

  quit(): void {
    if (!this.draft.dirty) {
      this.leave();
      return;
    }
    this.play('menuMove');
    this.app.scenes.push(
      new DialogScene(this.app, {
        title: this.draft.isNew ? 'ABANDON THE EGG?' : 'LOSE CHANGES?',
        text: this.draft.isNew ? 'This bird was never saved. It will not hatch.' : 'Changes since the last save will fly away.',
        options: [
          { label: 'KEEP EDITING' },
          { label: 'SAVE & EXIT', run: () => this.save() },
          { label: 'DISCARD', run: () => this.app.scenes.pop() },
        ],
      }),
    );
  }

  protected onMenu(m: MenuInput): void {
    if (this.inside) {
      this.pages[this.tab].menu(m);
      return;
    }
    if (m.left || m.right) {
      this.tab = this.step(this.tab, m.right ? 1 : -1, EDITOR_TABS.length);
      this.pages[this.tab].enter();
    } else if (m.down || m.confirm || m.start) {
      this.inside = true;
      this.pages[this.tab].enter();
      this.play(m.down ? 'menuMove' : 'menuConfirm');
    } else if (m.back) this.quit();
  }

  protected draw(ctx: Ctx2D): void {
    drawHeader(ctx, CREATE_PLAYER_NAME, this.draft.isNew ? 'NEW BIRD' : '');
    this.drawHero(ctx);
    drawPanel(ctx, PAGE.x, PAGE.y, PAGE.w, PAGE.h, { style: this.inside ? 'gold' : 'steel' });
    this.drawTabs(ctx);
    this.pages[this.tab].draw(ctx, this.inside);
    drawFooter(ctx, this.app, this.inside ? this.pages[this.tab].hints() : [HINT_DPAD('TABS'), HINT_OK('OPEN'), HINT_BACK('EXIT')]);
  }

  private drawTabs(ctx: Ctx2D): void {
    const total = EDITOR_TABS.reduce((sum, label) => sum + measureText(label) + TABS.pad * 2 + TABS.gap, -TABS.gap);
    let x = PAGE.x + Math.round((PAGE.w - total) / 2);
    EDITOR_TABS.forEach((label, i) => {
      const w = measureText(label) + TABS.pad * 2;
      const on = i === this.tab;
      const y = on ? TABS.y - 1 : TABS.y + 1;
      const focused = on && !this.inside;
      fillRect(ctx, x, y, w, TABS.h, UI.ink);
      fillRect(ctx, x + 1, y + 1, w - 2, TABS.h - 1, focused ? (this.app.ticks % 30 < 18 ? '#ffd768' : UI.gold) : on ? '#7a56d8' : '#2a2160');
      if (label === 'SKILLS' && this.draft.remaining > 0 && !on) {
        fillRect(ctx, x + w - 6, y + 2, 4, 4, this.app.ticks % 40 < 24 ? UI.gold : UI.goldDark);
      }
      drawText(ctx, label, x + TABS.pad, y + 5, { color: focused ? UI.ink : on ? '#ffffff' : UI.textDim, shadow: focused ? null : UI.ink });
      x += w + TABS.gap;
    });
  }

  private drawHero(ctx: Ctx2D): void {
    const { profile } = this.draft;
    const peek = this.inside ? this.pages[this.tab].previewSpecies() : null;
    const headId = peek?.headId ?? (profile.appearance.headId as HeadId);
    const uniform = this.uniform();
    const attrs = this.draft.finalAttrs;
    drawPanel(ctx, HERO.x, HERO.y, HERO.w, HERO.h, { style: 'gold' });
    const box = { x: HERO.x + 4, y: HERO.y + 4, w: HERO.w - 8, h: HERO.plateY - HERO.y - 4 };
    clipped(ctx, box.x, box.y, box.w, box.h, () => {
      const look = {
        appearance: { ...profile.appearance, headId },
        uniform,
        height: attrs.height,
        weight: attrs.weight,
        bigHead: profile.perks.includes('bigHead'),
      };
      drawHeroBird(ctx, this.app, look, box, peek?.locked ? IDLE : SHOWCASE, this.t, peek?.locked ? '#0b0814' : undefined);
      if (peek?.locked) {
        drawText(ctx, '?', HERO.x + HERO.w / 2, 100, { font: 'big', scale: 4, align: 'center', color: '#c9b8ff', color2: '#7a56d8', outline: UI.ink });
      }
    });
    const cx = HERO.x + HERO.w / 2;
    fillRect(ctx, HERO.x + 4, HERO.plateY, HERO.w - 8, HERO.y + HERO.h - 4 - HERO.plateY, UI.ink);
    fillRect(ctx, HERO.x + 4, HERO.plateY, HERO.w - 8, 1, UI.gold);
    drawText(ctx, profile.name || '???', cx, HERO.plateY + 5, { font: 'big', align: 'center', color: '#fff6c8', color2: UI.gold });
    const sub = profile.nickname ? `"${profile.nickname}"` : peek?.locked ? '???' : SPECIES[headId].label;
    drawText(ctx, fitText(sub, HERO.w - 16), cx, HERO.plateY + 18, { align: 'center', color: UI.textDim });
    const label = archetypeLabel(attrs);
    const w = measureText(label) + 12;
    fillRect(ctx, cx - w / 2, HERO.plateY + 28, w, 11, uniform.primary);
    frameRect(ctx, Math.round(cx - w / 2), HERO.plateY + 28, Math.round(w), 11, UI.gold);
    drawText(ctx, label, cx, HERO.plateY + 30, { align: 'center', color: '#ffffff', shadow: UI.ink });
  }
}

/** Spotlit stage with rays in the team colors, behind a preview bird. */
export function drawStage(ctx: Ctx2D, x: number, y: number, w: number, floor: number, uniform: Uniform, t: number): void {
  const cx = x + w / 2;
  const cy = floor - 62;
  const spin = Math.floor(t * 8) / 100;
  fillRect(ctx, x, y, w, floor - y - 14, '#1a1145');
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, floor - y - 14);
  ctx.clip();
  ctx.globalAlpha = 0.34;
  ctx.fillStyle = uniform.primary;
  for (let row = y; row < floor - 14; row += 2) {
    let start = -1;
    for (let col = x; col <= x + w; col += 2) {
      const angle = Math.atan2(row - cy, col - cx) + spin;
      const lit = col < x + w && Math.floor((angle / (Math.PI * 2)) * 16 + 32) % 2 === 1;
      if (lit && start < 0) start = col;
      else if (!lit && start >= 0) {
        ctx.fillRect(start, row, col - start, 2);
        start = -1;
      }
    }
  }
  ctx.restore();
  for (let i = 0; i < 28; i++) {
    const shade = ['#c8894a', '#b87a3e', '#a86c34'][Math.min(2, Math.floor(i / 10))];
    fillRect(ctx, x, floor - 14 + i, w, 1, shade);
  }
  for (let i = -3; i <= 3; i++) fillRect(ctx, cx + i * 24, floor - 14, 1, 28, '#8f5a2a');
  fillRect(ctx, x, floor - 15, w, 2, UI.ink);
}

const HERO_SCALE = 2;
const HERO_FLOOR_GAP = 11;
const HERO_HEADROOM = 4;
const HERO_MAX_SINK = 24;
/** Space above the head for a raised ball. */
const HERO_REACH = 22;

/** Double-size bird on a stage that fills the box. The floor sinks for tall birds and jumps, so heads stay visible. */
export function drawHeroBird(
  ctx: Ctx2D,
  app: App,
  look: AthleteLook,
  box: { x: number; y: number; w: number; h: number },
  steps: readonly PreviewStep[],
  t: number,
  shade?: string,
): void {
  const standing = app.sprites.getFrame(look, { anim: 'stand', t: 0, dur: 0, variant: 0, facing: 1, hasBall: false });
  const base = box.y + box.h - HERO_FLOOR_GAP;
  const sink = box.y + HERO_HEADROOM + standing.ay * HERO_SCALE - base;
  const rest = base + Math.min(HERO_MAX_SINK, Math.max(0, sink));
  const headroom = Math.max(0, rest - standing.ay * HERO_SCALE - box.y - HERO_REACH);
  const floor = rest + Math.max(0, previewAt(steps, t).lift * HERO_SCALE - headroom);
  drawStage(ctx, box.x, box.y, box.w, floor, look.uniform, t);
  drawBird(ctx, app, look, box.x + box.w / 2 - 4, floor, steps, t, { scale: HERO_SCALE, shade });
}

export function openEditor(app: App, profile: Profile, options: EditorOptions = {}): void {
  app.scenes.push(new EditorScene(app, profile, options));
}

/** A new bird starts with a legal default build and goes straight into the editor. */
export function openNewBird(app: App, onSaved?: (profile: Profile) => void): void {
  const profile = createProfile(newProfileName(app.save), new Date().toISOString());
  openEditor(app, profile, { isNew: true, inside: true, tab: 'NAME', onSaved });
}
