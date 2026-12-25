import { getArena } from '../../gfx/arena';
import { THEMES } from '../../gfx/arena/themes';
import { asImage, createCanvas, type Ctx2D, type Surface } from '../../gfx/canvas';
import { drawText } from '../../gfx/font';
import { UI, drawLogo, drawPanel } from '../../gfx/ui';
import { UNLOCKS } from '../../meta';
import { VIEW } from '../../shared/projection';
import type { ArenaId, Difficulty, Modifiers, Uniform } from '../../shared/types';
import type { App } from '../context';
import { DIFFICULTIES, DIFFICULTY_LABELS, MenuScene, QUARTER_LENGTHS, brightTone, clashFreeUniforms, menuHints, minutes, stepOption } from './common';
import { buildExhibitionSetup, exhibitionArenas, exhibitionModifiers, type ExhibitionDraft, type Pair } from './exhibition';
import { runMatch } from './matchFlow';
import { newSeed } from './seed';
import { openMainMenu } from './title';
import { MenuList, drawFooter, drawHeader, drawPortrait, wrapBalanced, type MenuItem } from './widgets';

const LAYOUT = {
  list: { x: 8, y: 34, w: 250, h: 213 },
  rowH: 18,
  preview: { x: 266, y: 34, w: 206, h: 126, cropX: 200, cropY: 88, camX: 72 },
  card: { x: 266, y: 166, w: 206, h: 81 },
} as const;

const MODIFIER_IDS: readonly (keyof Modifiers)[] = ['bigHeads', 'tinyPlayers', 'moonGravity', 'unlimitedTurbo', 'alwaysOnFire'];

const MODIFIER_HELP: Record<keyof Modifiers, string> = {
  bigHeads: 'MORE HEAD. SAME BRAIN.',
  tinyPlayers: 'FUN SIZE. STILL FURIOUS.',
  moonGravity: 'WHAT GOES UP TAKES ITS TIME.',
  unlimitedTurbo: 'NOBODY EVER GETS TIRED OF THIS.',
  alwaysOnFire: 'EVERY BIRD STARTS ON FRYER.',
};

const HELP: Record<string, string> = {
  arena: 'WIN CAREER GAMES TO OPEN MORE ARENAS.',
  difficulty: 'HOW HARD THE CPU BIRDS PECK.',
  quarter: 'FOUR OF THESE, UNLESS SOMEBODY TIES IT.',
  tip: 'THE BIRDS ARE STRETCHING. SORT OF.',
};

const unlockOf = (id: keyof Modifiers) => UNLOCKS.find((u) => u.kind === 'modifier' && u.target === id);

const previews = new Map<ArenaId, Surface>();

/** A still of the arena, painted once, because the full arena layers are slow to build. */
function arenaPreview(id: ArenaId): Surface {
  let surface = previews.get(id);
  if (!surface) {
    const { canvas, ctx } = createCanvas(VIEW.width, VIEW.height);
    const cam = { x: LAYOUT.preview.camX, shakeX: 0, shakeY: 0 };
    const arena = getArena(id);
    arena.drawBackdrop(ctx, cam, 0, 0.4);
    arena.drawFloor(ctx, cam);
    surface = canvas;
    previews.set(id, surface);
  }
  return surface;
}

export class MatchOptionsScene extends MenuScene {
  private readonly arenas: ArenaId[];
  private readonly open: Set<keyof Modifiers>;
  private arenaId: ArenaId;
  private difficulty: Difficulty;
  private periodSeconds: number;
  private readonly modifiers: Modifiers = {};
  private readonly menu: MenuList;
  private readonly uniforms: Pair<Uniform>;

  constructor(
    app: App,
    private readonly draft: ExhibitionDraft,
  ) {
    super(app);
    this.arenas = exhibitionArenas(app.save);
    this.open = exhibitionModifiers(app.save);
    this.arenaId = this.arenas.includes(draft.teams[0].arenaId) ? draft.teams[0].arenaId : 'royal';
    this.difficulty = app.save.settings.difficulty;
    this.periodSeconds = app.save.settings.rules.periodSeconds;
    this.uniforms = clashFreeUniforms(draft.teams);
    this.menu = new MenuList(this.items(), 'tip');
  }

  private items(): MenuItem[] {
    return [
      { id: 'tip', label: 'TIP OFF!', accent: true },
      { id: 'arena', label: 'ARENA', value: THEMES[this.arenaId].name.replace(/^THE /, '') },
      { id: 'difficulty', label: 'CPU', value: DIFFICULTY_LABELS[this.difficulty] },
      { id: 'quarter', label: 'QUARTER', value: minutes(this.periodSeconds) },
      ...MODIFIER_IDS.map((id): MenuItem => {
        const label = unlockOf(id)?.label ?? id;
        return this.open.has(id) ? { id, label, value: this.modifiers[id] ? 'ON' : 'OFF', valueW: 60 } : { id, label, note: 'LOCKED', muted: true };
      }),
    ];
  }

  protected update(): void {
    const { app } = this;
    const event = this.menu.handle(app.input.menu('any'), app.audio);
    if (event.type === 'none') return;
    if (event.type === 'back') {
      app.scenes.pop();
      return;
    }
    const step = event.type === 'left' ? -1 : 1;
    const { id } = event;
    if (id === 'tip') {
      this.start();
      return;
    }
    if (id === 'arena') this.arenaId = stepOption(this.arenas, this.arenaId, step);
    else if (id === 'difficulty') this.difficulty = stepOption(DIFFICULTIES, this.difficulty, step);
    else if (id === 'quarter') this.periodSeconds = stepOption<number>(QUARTER_LENGTHS, this.periodSeconds, step);
    else {
      const modifier = MODIFIER_IDS.find((m) => m === id);
      if (modifier && this.open.has(modifier)) this.modifiers[modifier] = !this.modifiers[modifier];
      else app.audio.play('turboEmpty');
    }
    this.menu.setItems(this.items());
  }

  private start(): void {
    const { app, draft } = this;
    const setup = buildExhibitionSetup(draft, {
      arenaId: this.arenaId,
      difficulty: this.difficulty,
      rules: { ...app.save.settings.rules, periodSeconds: this.periodSeconds },
      modifiers: this.modifiers,
      seed: newSeed(),
    });
    runMatch(
      app,
      { setup, mode: 'exhibition', rosters: [draft.teams[0].roster, draft.teams[1].roster], title: `EXHIBITION - ${THEMES[this.arenaId].name}` },
      {
        onDone: ({ quit }) => {
          if (quit) openMainMenu(app);
          else {
            // Back to the team select: these options, then the lineup.
            app.scenes.pop();
            app.scenes.pop();
          }
        },
      },
    );
  }

  protected draw(ctx: Ctx2D): void {
    const { list, rowH, preview, card } = LAYOUT;
    drawHeader(ctx, 'HOUSE RULES', 'THE REF IS A PIGEON');
    drawPanel(ctx, list.x, list.y, list.w, list.h);
    this.menu.draw(ctx, list.x + 10, list.y + 9, list.w - 20, this.t, { rowH, valueW: 124 });
    const { id } = this.menu.current;
    const modifier = MODIFIER_IDS.find((m) => m === id);
    const help = !modifier ? HELP[id] : this.open.has(modifier) ? MODIFIER_HELP[modifier] : `LOCKED: ${unlockOf(modifier)?.hint}`;
    wrapBalanced(help, list.w - 24).forEach((line, i) =>
      drawText(ctx, line, list.x + list.w / 2, list.y + 178 + i * 10, { align: 'center', color: '#ffe08a', shadow: UI.ink }));

    drawPanel(ctx, preview.x, preview.y, preview.w, preview.h, { style: 'gold' });
    const [w, h] = [preview.w - 8, preview.h - 8];
    ctx.drawImage(asImage(arenaPreview(this.arenaId)), preview.cropX, preview.cropY, w, h, preview.x + 4, preview.y + 4, w, h);
    ctx.fillStyle = UI.ink;
    ctx.fillRect(preview.x + 4, preview.y + preview.h - 21, w, 17);
    drawText(ctx, THEMES[this.arenaId].name, preview.x + preview.w / 2, preview.y + preview.h - 17, { font: 'big', align: 'center', color: '#ffffff', color2: UI.gold });

    drawPanel(ctx, card.x, card.y, card.w, card.h, { style: 'dark' });
    for (const side of [0, 1] as const) {
      const team = this.draft.teams[side];
      const uniform = this.uniforms[side];
      const cx = card.x + (side === 0 ? 52 : card.w - 52);
      this.draft.picks[side].forEach((bird, i) => drawPortrait(ctx, this.app.sprites, bird, uniform, cx - 38 + i * 42, card.y + 11, 34, { frame: uniform.secondary, flip: side === 1 }));
      drawText(ctx, team.name, cx, card.y + 53, { align: 'center', color: brightTone(uniform), shadow: UI.ink });
      drawLogo(ctx, team.logo, uniform, cx, card.y + 68, 12);
    }
    drawText(ctx, 'VS', card.x + card.w / 2, card.y + 23, { font: 'big', align: 'center', color: '#ffffff', color2: UI.gold, outline: UI.ink });
    drawFooter(ctx, [['< >', 'CHANGE', '#46d7ff'], ...menuHints(this.app.input, this.device)]);
  }
}
