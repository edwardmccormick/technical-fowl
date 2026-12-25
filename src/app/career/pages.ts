import type { SfxName } from '../../audio/sfx';
import type { Ctx2D } from '../../gfx/canvas';
import { drawText, measureText } from '../../gfx/font';
import { UI, barWidth, drawBar, drawCursor, drawLogo, drawPanel, drawSelection } from '../../gfx/ui';
import type { MenuInput } from '../../input';
import {
  LEAGUE,
  PERKS,
  PROFILE_CONFIG,
  PROGRESSION_CONFIG,
  SPECIES,
  UNLOCKS,
  availableHeads,
  availablePerks,
  careerStats,
  sanitizeNickname,
  ladderOrder,
  teamsDefeated,
} from '../../meta';
import { ATTR_KEYS, BASE_SPECIES_IDS, SECRET_SPECIES_IDS, type HeadId, type Uniform } from '../../shared/types';
import type { App } from '../context';
import {
  HINT_BACK,
  HINT_DPAD,
  HINT_OK,
  drawArrows,
  drawCheck,
  drawLines,
  drawLock,
  drawPortrait,
  drawScrollbar,
  fillRect,
  wrapText,
  frameRect,
  type Hint,
} from './kit';
import { ATTR_INFO, CAREER_CONFIG, SWATCHES, unlockProgress, type Draft } from './model';

export const PAGE = { x: 160, y: 43, w: 314, h: 205, left: 170, right: 464 };
const WIDTH = PAGE.right - PAGE.left;

export interface EditorHost {
  readonly app: App;
  readonly draft: Draft;
  readonly t: number;
  /** Colors on the preview bird. */
  uniform(): Uniform;
  play(name: SfxName): void;
  say(text: string, color?: string): void;
  /** Gives the focus back to the tab strip. */
  toTabs(): void;
  save(): void;
  quit(): void;
}

export abstract class Page {
  protected row = 0;

  constructor(protected readonly host: EditorHost) {}

  /** The page takes the focus. */
  enter(): void {
    this.row = 0;
  }
  abstract menu(m: MenuInput): void;
  abstract draw(ctx: Ctx2D, active: boolean): void;
  hints(): Hint[] {
    return [HINT_OK('SELECT'), HINT_BACK('TABS')];
  }
  /** Species to show on the preview in place of the chosen one. */
  previewSpecies(): { headId: HeadId; locked: boolean } | null {
    return null;
  }

  /** Up and down through rows. Up from the first row and BACK return to the tabs. */
  protected moveRow(m: MenuInput, count: number): boolean {
    if (m.back || (m.up && this.row === 0)) {
      this.host.play(m.back ? 'menuBack' : 'menuMove');
      this.host.toTabs();
      return true;
    }
    if (m.up || (m.down && this.row < count - 1)) {
      this.row += m.up ? -1 : 1;
      this.host.play('menuMove');
      return true;
    }
    return false;
  }

  protected rowBox(ctx: Ctx2D, y: number, h: number, on: boolean, x = PAGE.left, w = WIDTH): void {
    if (on) drawSelection(ctx, x, y, w, h, this.host.t);
    else fillRect(ctx, x, y, w, h, 'rgba(8,4,24,0.35)');
  }
}

const wrapIndex = (value: number, count: number) => ((value % count) + count) % count;

const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'];
const KEYS = [...LETTERS, 'SPC', 'DEL', 'END'] as const;
const GRID = { cols: 10, x: 177, y: 104, cellW: 28, cellH: 23 };

type TextField = 'name' | 'nickname';

export class NamePage extends Page {
  private entry: { field: TextField; text: string; key: number } | null = null;

  enter(): void {
    super.enter();
    this.entry = null;
  }

  hints(): Hint[] {
    if (this.entry) return [HINT_OK('PECK'), HINT_BACK('ERASE'), ['START', 'DONE', UI.good]];
    if (this.row === 2) return [HINT_DPAD('CHANGE'), HINT_OK('+10'), HINT_BACK('TABS')];
    return this.row < 2 ? [HINT_OK('EDIT'), HINT_BACK('TABS')] : [HINT_DPAD('CHANGE'), HINT_BACK('TABS')];
  }

  menu(m: MenuInput): void {
    if (this.entry) this.entryMenu(m, this.entry);
    else if (!this.moveRow(m, 4)) this.fieldMenu(m);
  }

  private fieldMenu(m: MenuInput): void {
    const { host } = this;
    const look = host.draft.profile.appearance;
    const delta = (m.right ? 1 : 0) - (m.left ? 1 : 0);
    if (this.row < 2 && (m.confirm || m.start)) {
      const field: TextField = this.row === 0 ? 'name' : 'nickname';
      this.entry = { field, text: host.draft.profile[field], key: 0 };
      host.play('menuConfirm');
    } else if (this.row === 2 && (delta || m.confirm)) {
      look.jerseyNumber = wrapIndex(look.jerseyNumber + (delta || 10), PROFILE_CONFIG.maxJerseyNumber + 1);
      host.play(delta < 0 ? 'tickDown' : 'tickUp');
    } else if (this.row === 3 && (delta || m.confirm)) {
      look.skinTone = wrapIndex(look.skinTone + (delta || 1), PROFILE_CONFIG.plumages);
      host.play('menuMove');
    }
  }

  private static maxFor(field: TextField): number {
    return field === 'name' ? PROFILE_CONFIG.nameMax : PROFILE_CONFIG.nicknameMax;
  }

  private entryMenu(m: MenuInput, entry: NonNullable<NamePage['entry']>): void {
    const { host } = this;
    if (m.confirm) this.press(KEYS[entry.key], entry);
    else if (m.start) this.press('END', entry);
    else if (m.back) {
      if (entry.text) this.press('DEL', entry);
      else {
        this.entry = null;
        host.play('menuBack');
      }
    } else if (m.up || m.down || m.left || m.right) {
      entry.key = moveKey(entry.key, m);
      host.play('menuMove');
    }
  }

  private press(key: string, entry: NonNullable<NamePage['entry']>): void {
    const { host } = this;
    const { profile } = host.draft;
    if (key === 'END') {
      const text = sanitizeNickname(entry.text);
      if (entry.field === 'name' && !text) {
        host.play('turboEmpty');
        host.say('EVEN PIGEONS HAVE NAMES!', UI.hot);
        return;
      }
      profile[entry.field] = text;
      this.entry = null;
      host.play('menuConfirm');
      return;
    }
    if (key === 'DEL') {
      host.play(entry.text ? 'tickDown' : 'turboEmpty');
      entry.text = entry.text.slice(0, -1);
      return;
    }
    if (entry.text.length >= NamePage.maxFor(entry.field)) {
      host.play('turboEmpty');
      return;
    }
    const char = key === 'SPC' ? ' ' : key;
    if (char === ' ' && !entry.text) return;
    entry.text += char;
    host.play('tickUp');
    if (entry.text.length === NamePage.maxFor(entry.field)) entry.key = KEYS.indexOf('END');
  }

  draw(ctx: Ctx2D, active: boolean): void {
    if (this.entry) this.drawEntry(ctx, this.entry);
    else this.drawFields(ctx, active);
  }

  private drawFields(ctx: Ctx2D, active: boolean): void {
    const { host } = this;
    const { profile } = host.draft;
    const rows: [string, string][] = [
      ['NAME', profile.name || '???'],
      ['NICKNAME', profile.nickname || '- NONE -'],
      ['NUMBER', `${profile.appearance.jerseyNumber}`],
    ];
    rows.forEach(([label, value], i) => {
      const y = 58 + i * 27;
      const on = active && this.row === i;
      this.rowBox(ctx, y, 23, on);
      drawText(ctx, label, PAGE.left + 10, y + 8, { color: on ? UI.gold : UI.textDim, shadow: UI.ink });
      drawText(ctx, value, 340, y + 7, { font: 'big', align: 'center', color: '#ffffff', shadow: UI.ink });
      if (i === 2) drawArrows(ctx, 306, 374, y + 11, host.t, on);
      else if (on) drawText(ctx, 'EDIT', PAGE.right - 8, y + 8, { align: 'right', color: UI.gold, shadow: UI.ink });
    });
    const y = 139;
    const on = active && this.row === 3;
    this.rowBox(ctx, y, 98, on);
    drawText(ctx, 'PLUMAGE', PAGE.left + 10, y + 8, { color: on ? UI.gold : UI.textDim, shadow: UI.ink });
    drawText(ctx, `${profile.appearance.skinTone + 1} OF ${PROFILE_CONFIG.plumages}`, PAGE.right - 8, y + 8, {
      align: 'right',
      color: UI.textDim,
      shadow: UI.ink,
    });
    for (let tone = 0; tone < PROFILE_CONFIG.plumages; tone++) {
      const x = PAGE.left + 8 + tone * 47;
      const chosen = tone === profile.appearance.skinTone;
      fillRect(ctx, x, y + 27, 43, 50, chosen ? '#4a3a98' : '#17102f');
      frameRect(ctx, x, y + 27, 43, 50, chosen ? UI.gold : '#3b3170');
      const look = {
        appearance: { ...profile.appearance, skinTone: tone },
        uniform: host.uniform(),
        height: 5,
        weight: 5,
        bigHead: false,
      };
      drawPortrait(ctx, host.app, look, x + 2, y + 33, 40);
      if (chosen) drawCheck(ctx, x + 32, y + 29);
    }
    drawText(ctx, 'SAME BIRD. DIFFERENT FEATHERS.', 317, y + 84, { align: 'center', color: UI.textDim, shadow: UI.ink });
  }

  private drawEntry(ctx: Ctx2D, entry: NonNullable<NamePage['entry']>): void {
    const { host } = this;
    const max = NamePage.maxFor(entry.field);
    drawText(ctx, entry.field === 'name' ? 'NAME THAT BIRD' : 'STREET NAME', 317, 54, {
      font: 'big',
      align: 'center',
      color: UI.gold,
      shadow: UI.ink,
    });
    const slotW = 21;
    const x0 = Math.round(317 - (max * slotW) / 2);
    for (let i = 0; i < max; i++) {
      const x = x0 + i * slotW;
      const cursor = i === entry.text.length;
      fillRect(ctx, x + 1, 68, slotW - 2, 25, UI.ink);
      fillRect(ctx, x + 1, 91, slotW - 2, 2, cursor && host.app.ticks % 30 < 18 ? UI.gold : '#5d50a0');
      const char = entry.text[i];
      if (char && char !== ' ') {
        drawText(ctx, char, x + slotW / 2, 71, { font: 'big', scale: 2, align: 'center', color: '#fff6c8', color2: '#ff9d24' });
      }
    }
    KEYS.forEach((key, i) => {
      const { x, y, w } = keyRect(i);
      const on = i === entry.key;
      fillRect(ctx, x, y, w - 3, GRID.cellH - 3, i < LETTERS.length ? '#241b52' : '#4b1f46');
      frameRect(ctx, x, y, w - 3, GRID.cellH - 3, UI.ink);
      if (on) {
        drawSelection(ctx, x - 1, y - 1, w - 1, GRID.cellH - 1, host.t);
      }
      drawText(ctx, key, x + (w - 3) / 2 + 0.5, y + (key.length > 1 ? 7 : 6), {
        font: key.length > 1 ? 'small' : 'big',
        align: 'center',
        color: on ? '#ffffff' : i < LETTERS.length ? '#cfc4f4' : '#ffb7a0',
        shadow: UI.ink,
      });
    });
    drawText(ctx, `${entry.text.length} OF ${max} LETTERS`, 317, 207, { align: 'center', color: UI.textDim, shadow: UI.ink });
    drawText(ctx, entry.field === 'name' ? 'THE ANNOUNCER WILL YELL THIS.' : 'WHAT THE POND CALLS YOU.', 317, 222, {
      align: 'center',
      color: UI.cool,
      shadow: UI.ink,
    });
  }
}

function keyRect(index: number): { x: number; y: number; w: number } {
  const col = index % GRID.cols;
  const rowIndex = Math.floor(index / GRID.cols);
  const wide = index === KEYS.length - 1;
  return { x: GRID.x + col * GRID.cellW, y: GRID.y + rowIndex * GRID.cellH, w: wide ? GRID.cellW * 2 : GRID.cellW };
}

function moveKey(index: number, m: MenuInput): number {
  const rowsCount = Math.ceil(KEYS.length / GRID.cols);
  let col = index % GRID.cols;
  let rowIndex = Math.floor(index / GRID.cols);
  const rowLength = (r: number) => Math.min(GRID.cols, KEYS.length - r * GRID.cols);
  if (m.left || m.right) col = wrapIndex(col + (m.right ? 1 : -1), rowLength(rowIndex));
  else rowIndex = wrapIndex(rowIndex + (m.down ? 1 : -1), rowsCount);
  return rowIndex * GRID.cols + Math.min(col, rowLength(rowIndex) - 1);
}

const SPECIES_IDS: readonly HeadId[] = [...BASE_SPECIES_IDS, ...SECRET_SPECIES_IDS];
const CHIP_GAP = 10;
const FLOCK = { cols: 9, x: 169, y: 52, cellW: 33, cellH: 31, portrait: 29 };

export class SpeciesPage extends Page {
  private cursor = 0;

  enter(): void {
    this.cursor = Math.max(0, SPECIES_IDS.indexOf(this.host.draft.profile.appearance.headId as HeadId));
  }

  hints(): Hint[] {
    return [HINT_OK('HATCH'), HINT_BACK('TABS')];
  }

  previewSpecies() {
    const headId = SPECIES_IDS[this.cursor];
    return { headId, locked: !availableHeads(this.host.draft.profile).includes(headId) };
  }

  menu(m: MenuInput): void {
    const { host } = this;
    if (m.back || (m.up && this.cursor < FLOCK.cols)) {
      host.play(m.back ? 'menuBack' : 'menuMove');
      host.toTabs();
      return;
    }
    const delta = (m.right ? 1 : 0) - (m.left ? 1 : 0) + (m.down ? FLOCK.cols : 0) - (m.up ? FLOCK.cols : 0);
    const last = SPECIES_IDS.length - 1;
    const lastRow = Math.floor(last / FLOCK.cols);
    const canDrop = m.down && Math.floor(this.cursor / FLOCK.cols) < lastRow;
    const next = canDrop ? Math.min(last, this.cursor + delta) : this.cursor + delta;
    if (delta && next >= 0 && next <= last) {
      this.cursor = next;
      host.play('menuMove');
    } else if (m.confirm || m.start) {
      const id = SPECIES_IDS[this.cursor];
      if (host.draft.setSpecies(id)) {
        host.play('menuConfirm');
        host.say(`${SPECIES[id].label.toUpperCase()} IT IS!`);
      } else {
        host.play('turboEmpty');
        host.say('STILL IN THE EGG!', UI.hot);
      }
    }
  }

  draw(ctx: Ctx2D, active: boolean): void {
    const { host } = this;
    const { profile } = host.draft;
    const open = availableHeads(profile);
    const chosen = SPECIES_IDS.indexOf(profile.appearance.headId as HeadId);
    const focus = active ? this.cursor : chosen;
    SPECIES_IDS.forEach((id, i) => {
      const x = FLOCK.x + (i % FLOCK.cols) * FLOCK.cellW;
      const y = FLOCK.y + Math.floor(i / FLOCK.cols) * FLOCK.cellH;
      const w = FLOCK.cellW - 2;
      const h = FLOCK.cellH - 2;
      const locked = !open.includes(id);
      fillRect(ctx, x, y, w, h, locked ? '#120c28' : i === chosen ? '#4a3a98' : '#2a2160');
      frameRect(ctx, x, y, w, h, i === chosen ? UI.good : '#0b0814');
      if (active && i === focus) drawSelection(ctx, x - 1, y - 1, w + 2, h + 2, host.t);
      const look = {
        appearance: { ...profile.appearance, headId: id },
        uniform: host.uniform(),
        height: 5,
        weight: 5,
        bigHead: false,
      };
      drawPortrait(ctx, host.app, look, x + 1, y, FLOCK.portrait, locked ? '#3f3478' : undefined);
      if (locked) drawText(ctx, '?', x + w - 8, y + h - 10, { font: 'big', color: '#8f7fd8', shadow: UI.ink });
      if (i === chosen) drawCheck(ctx, x + w - 10, y + 1);
    });
    this.drawInfo(ctx, SPECIES_IDS[focus], !open.includes(SPECIES_IDS[focus]));
  }

  private drawInfo(ctx: Ctx2D, id: HeadId, locked: boolean): void {
    const y = 180;
    fillRect(ctx, PAGE.left, y, WIDTH, 60, 'rgba(8,4,24,0.6)');
    if (locked) {
      const hint = UNLOCKS.find((entry) => entry.kind === 'head' && entry.target === id);
      drawLock(ctx, PAGE.left + 7, y + 6, UI.hot);
      drawText(ctx, '???', PAGE.left + 22, y + 6, { font: 'big', color: UI.hot, shadow: UI.ink });
      drawText(ctx, 'TO HATCH THIS BIRD:', PAGE.left + 7, y + 22, { color: UI.textDim });
      drawLines(ctx, hint?.hint ?? 'A mystery', PAGE.left + 7, y + 34, WIDTH - 14, 10, { color: UI.gold, shadow: UI.ink });
      return;
    }
    const info = SPECIES[id];
    drawText(ctx, info.label, PAGE.left + 7, y + 6, { font: 'big', color: UI.gold, shadow: UI.ink });
    drawLines(ctx, info.specialty, PAGE.left + 7, y + 19, WIDTH - 14, 10, { color: UI.text, shadow: UI.ink });
    drawLines(ctx, info.blurb, PAGE.left + 7, y + 30, WIDTH - 14, 9, { color: UI.textDim });
    let x = PAGE.left + 7;
    const mods = ATTR_KEYS.filter((key) => info.mods[key]);
    if (!mods.length) drawText(ctx, 'NO RATING CHANGES', x, y + 49, { color: UI.cool, shadow: UI.ink });
    const chipsFor = (name: 'label' | 'short') =>
      mods.map((key) => ({ text: `${info.mods[key]! > 0 ? '+' : ''}${info.mods[key]} ${ATTR_INFO[key][name]}`, up: info.mods[key]! > 0 }));
    const widthOf = (chips: { text: string }[]) => chips.reduce((sum, chip) => sum + measureText(chip.text) + CHIP_GAP, -CHIP_GAP);
    const full = chipsFor('label');
    for (const chip of widthOf(full) > WIDTH - 14 ? chipsFor('short') : full) {
      drawText(ctx, chip.text, x, y + 49, { color: chip.up ? UI.good : UI.hot, shadow: UI.ink });
      x += measureText(chip.text) + CHIP_GAP;
    }
  }
}

const COLOR_PARTS = [
  { key: 'primary', label: 'PRIMARY' },
  { key: 'secondary', label: 'SECONDARY' },
  { key: 'trim', label: 'TRIM' },
] as const;

export class KitPage extends Page {
  private custom: Uniform | null = null;

  hints(): Hint[] {
    if (this.row === 4) return [HINT_OK('SHUFFLE'), HINT_BACK('TABS')];
    return [HINT_DPAD('CHANGE'), HINT_BACK('TABS')];
  }

  menu(m: MenuInput): void {
    const { host } = this;
    const { profile } = host.draft;
    if (this.moveRow(m, profile.uniform === 'team' ? 1 : 5)) return;
    const delta = (m.right ? 1 : 0) - (m.left ? 1 : 0) || (m.confirm || m.start ? 1 : 0);
    if (!delta) return;
    if (this.row === 0) {
      if (profile.uniform === 'team') profile.uniform = this.custom ?? { ...CAREER_CONFIG.customUniform };
      else {
        this.custom = profile.uniform;
        profile.uniform = 'team';
      }
      host.play('menuConfirm');
      return;
    }
    if (profile.uniform === 'team') return;
    if (this.row === 4) {
      if (!m.confirm && !m.start) return;
      const pool = [...SWATCHES].sort(() => Math.random() - 0.5);
      profile.uniform = { primary: pool[0], secondary: pool[1], trim: pool[2] };
      host.play('menuConfirm');
      return;
    }
    const part = COLOR_PARTS[this.row - 1].key;
    const index = SWATCHES.findIndex((color) => color === (profile.uniform as Uniform)[part]);
    profile.uniform = { ...profile.uniform, [part]: SWATCHES[wrapIndex(index + delta, SWATCHES.length)] };
    host.play('menuMove');
  }

  draw(ctx: Ctx2D, active: boolean): void {
    const { host } = this;
    const { uniform } = host.draft.profile;
    const team = uniform === 'team';
    const on = (row: number) => active && this.row === row;
    this.rowBox(ctx, 56, 24, on(0));
    drawText(ctx, 'JERSEY', PAGE.left + 10, 64, { color: on(0) ? UI.gold : UI.textDim, shadow: UI.ink });
    drawText(ctx, team ? 'TEAM COLORS' : 'CUSTOM KIT', 356, 64, { font: 'big', align: 'center', color: '#ffffff', shadow: UI.ink });
    drawArrows(ctx, 284, 428, 68, host.t, on(0));
    if (team) {
      drawPanel(ctx, PAGE.left + 16, 104, WIDTH - 32, 74, { style: 'dark' });
      drawText(ctx, 'LOYAL TO THE FLOCK', 317, 118, { font: 'big', align: 'center', color: UI.gold, shadow: UI.ink });
      drawText(ctx, 'YOU WEAR THE COLORS OF WHATEVER', 317, 138, { align: 'center', color: UI.text });
      drawText(ctx, 'TEAM YOU JOIN FOR EACH GAME.', 317, 150, { align: 'center', color: UI.text });
      const shift = Math.floor(host.t / 1.5);
      for (let i = 0; i < 7; i++) {
        const sample = LEAGUE[(i + shift) % LEAGUE.length];
        drawLogo(ctx, sample.logo, sample.uniform, 197 + i * 40, 210, 32);
      }
      return;
    }
    COLOR_PARTS.forEach(({ key, label }, i) => {
      const y = 86 + i * 39;
      this.rowBox(ctx, y, 35, on(i + 1));
      drawText(ctx, label, PAGE.left + 10, y + 4, { color: on(i + 1) ? UI.gold : UI.textDim, shadow: UI.ink });
      SWATCHES.forEach((color, s) => {
        const x = PAGE.left + 11 + s * 17;
        const chosen = uniform[key] === color;
        const lift = chosen ? 2 : 0;
        fillRect(ctx, x - 1, y + 16 - lift, 17, 15 + lift * 2, chosen ? '#ffffff' : UI.ink);
        if (chosen) frameRect(ctx, x - 2, y + 13, 19, 21, UI.ink);
        fillRect(ctx, x + 1, y + 18 - lift, 13, 11 + lift * 2, color);
        fillRect(ctx, x + 1, y + 18 - lift, 13, 2, 'rgba(255,255,255,0.35)');
      });
    });
    this.rowBox(ctx, 205, 22, on(4));
    drawText(ctx, 'SURPRISE ME', 317, 212, { font: 'big', align: 'center', color: on(4) ? '#ffffff' : UI.textDim, shadow: UI.ink });
    if (on(4)) drawCursor(ctx, 258, 216, host.t);
    drawText(ctx, 'NOBODY EVER BLOCKED AN OUTFIT.', 317, 233, { align: 'center', color: UI.textDim, shadow: UI.ink });
  }
}

const SKILLS = { rowH: 15, bar: 268, final: 372 };

export class SkillsPage extends Page {
  private flash = 0;

  hints(): Hint[] {
    return this.row === ATTR_KEYS.length ? [HINT_OK('EVEN OUT'), HINT_BACK('TABS')] : [HINT_DPAD('SPEND POINTS'), HINT_BACK('TABS')];
  }

  menu(m: MenuInput): void {
    const { host } = this;
    if (this.moveRow(m, ATTR_KEYS.length + 1)) return;
    if (this.row === ATTR_KEYS.length) {
      if (!m.confirm && !m.start) return;
      host.draft.resetToEven();
      host.play('menuConfirm');
      host.say('POINTS SPREAD EVENLY, LIKE BIRDSEED');
      return;
    }
    const delta = (m.right ? 1 : 0) - (m.left ? 1 : 0);
    if (!delta) return;
    const key = ATTR_KEYS[this.row];
    if (host.draft.adjust(key, delta)) host.play(delta > 0 ? 'tickUp' : 'tickDown');
    else {
      host.play('turboEmpty');
      if (delta > 0 && host.draft.remaining === 0) this.flash = host.app.ticks + 40;
    }
  }

  draw(ctx: Ctx2D, active: boolean): void {
    const { host } = this;
    const { draft } = host;
    const { profile } = draft;
    const mods = SPECIES[profile.appearance.headId as HeadId]?.mods ?? {};
    const final = draft.finalAttrs;
    const head = { color: UI.textDim, shadow: UI.ink };
    drawText(ctx, 'RATING', PAGE.left + 6, 57, head);
    drawText(ctx, 'BASE', 246, 57, { ...head, align: 'right' });
    drawText(ctx, 'BIRD', 255, 57, head);
    drawText(ctx, 'IN GAME', SKILLS.final + 4, 57, { ...head, align: 'right' });
    ATTR_KEYS.forEach((key, i) => {
      const y = 69 + i * SKILLS.rowH;
      const on = active && this.row === i;
      this.rowBox(ctx, y, SKILLS.rowH - 1, on, PAGE.left, 210);
      const mod = mods[key] ?? 0;
      drawText(ctx, ATTR_INFO[key].label, PAGE.left + 6, y + 4, { color: on ? '#ffffff' : '#cfc4f4', shadow: UI.ink });
      drawText(ctx, `${profile.attrs[key]}`, 243, y + 4, { align: 'right', color: UI.text, shadow: UI.ink });
      if (mod) {
        drawText(ctx, `${mod > 0 ? '+' : ''}${mod}`, 251, y + 4, { color: mod > 0 ? UI.good : UI.hot, shadow: UI.ink });
      }
      drawBar(ctx, SKILLS.bar, y + 1, profile.attrs[key], { preview: final[key] });
      drawText(ctx, `${final[key]}`, SKILLS.bar + barWidth() + 24, y + 3, {
        font: 'big',
        align: 'right',
        color: final[key] >= 9 ? UI.gold : '#ffffff',
        shadow: UI.ink,
      });
    });

    const left = draft.remaining;
    const angry = host.app.ticks < this.flash && host.app.ticks % 8 < 4;
    drawPanel(ctx, 386, 53, 80, 86, { style: angry ? 'red' : left > 0 ? 'gold' : 'dark' });
    drawText(ctx, 'POINTS', 426, 61, { font: 'big', align: 'center', color: '#fff3c4', shadow: UI.ink });
    drawText(ctx, 'LEFT', 426, 73, { font: 'big', align: 'center', color: '#fff3c4', shadow: UI.ink });
    const pulse = left > 0 && host.app.ticks % 40 < 20;
    drawText(ctx, `${left}`, 426, 88, {
      font: 'big',
      scale: 3,
      align: 'center',
      color: left > 0 ? '#ffffff' : UI.textDim,
      color2: left > 0 ? (pulse ? '#ffe27a' : UI.gold) : '#6b5fa0',
      outline: UI.ink,
    });
    drawText(ctx, `OF ${draft.budget}`, 426, 123, { align: 'center', color: UI.textDim, shadow: UI.ink });
    if (profile.earnedPoints) {
      drawText(ctx, `${PROGRESSION_CONFIG.startPoints} HATCHED`, 426, 147, { align: 'center', color: UI.textDim, shadow: UI.ink });
      drawText(ctx, `+${profile.earnedPoints} EARNED`, 426, 159, { align: 'center', color: UI.good, shadow: UI.ink });
    } else {
      drawText(ctx, 'WIN TO', 426, 147, { align: 'center', color: UI.textDim, shadow: UI.ink });
      drawText(ctx, 'EARN MORE', 426, 159, { align: 'center', color: UI.textDim, shadow: UI.ink });
    }

    const resetOn = active && this.row === ATTR_KEYS.length;
    this.rowBox(ctx, 192, 15, resetOn, PAGE.left, 210);
    drawText(ctx, 'RESET TO EVEN', PAGE.left + 105, 196, { align: 'center', color: resetOn ? '#ffffff' : UI.textDim, shadow: UI.ink });

    fillRect(ctx, PAGE.left, 212, WIDTH, 29, 'rgba(8,4,24,0.6)');
    if (this.row < ATTR_KEYS.length) {
      const key = ATTR_KEYS[this.row];
      const wasted = profile.attrs[key] + (mods[key] ?? 0) - PROGRESSION_CONFIG.attrMax;
      drawText(ctx, ATTR_INFO[key].label, PAGE.left + 6, 216, { color: UI.gold, shadow: UI.ink });
      if (wasted > 0) {
        drawText(ctx, `${wasted} OVER THE CAP - WASTED!`, PAGE.right - 6, 216, { align: 'right', color: UI.hot, shadow: UI.ink });
      }
      drawText(ctx, ATTR_INFO[key].effect, PAGE.left + 6, 229, { color: UI.text });
    } else {
      drawText(ctx, 'START OVER', PAGE.left + 6, 216, { color: UI.gold, shadow: UI.ink });
      drawText(ctx, 'EARNED POINTS ARE YOURS TO KEEP. MOVE THEM.', PAGE.left + 6, 229, { color: UI.text });
    }
  }
}

export class PerksPage extends Page {
  hints(): Hint[] {
    return [HINT_OK('TOGGLE'), HINT_BACK('TABS')];
  }

  menu(m: MenuInput): void {
    const { host } = this;
    if (this.moveRow(m, PERKS.length) || !(m.confirm || m.start)) return;
    const perk = PERKS[this.row];
    const had = host.draft.profile.perks.includes(perk.id);
    if (host.draft.togglePerk(perk.id)) {
      host.play(had ? 'menuBack' : 'menuConfirm');
      return;
    }
    host.play('turboEmpty');
    const locked = !availablePerks(host.draft.profile).includes(perk.id);
    host.say(locked ? 'THAT PRIVILEGE IS NOT EARNED YET' : `${PROGRESSION_CONFIG.maxPerks} PRIVILEGES MAX. DROP ONE FIRST.`, UI.hot);
  }

  draw(ctx: Ctx2D, active: boolean): void {
    const { host } = this;
    const { profile } = host.draft;
    const open = availablePerks(profile);
    drawText(ctx, 'PRIVILEGES', PAGE.left + 4, 53, { font: 'big', color: UI.gold, shadow: UI.ink });
    drawText(ctx, `PICKED ${profile.perks.length} OF ${PROGRESSION_CONFIG.maxPerks}`, PAGE.right - 4, 54, {
      align: 'right',
      color: profile.perks.length === PROGRESSION_CONFIG.maxPerks ? UI.good : UI.textDim,
      shadow: UI.ink,
    });
    PERKS.forEach((perk, i) => {
      const y = 67 + i * 19;
      const on = active && this.row === i;
      const picked = profile.perks.includes(perk.id);
      const locked = !open.includes(perk.id);
      this.rowBox(ctx, y, 17, on);
      if (locked) drawLock(ctx, PAGE.left + 8, y + 3, on ? '#ffffff' : UI.textDim);
      else {
        fillRect(ctx, PAGE.left + 6, y + 3, 12, 11, UI.ink);
        frameRect(ctx, PAGE.left + 6, y + 3, 12, 11, picked ? UI.good : '#5d50a0');
        if (picked) drawCheck(ctx, PAGE.left + 8, y + 4);
      }
      drawText(ctx, perk.label, PAGE.left + 26, y + 4, {
        font: 'big',
        color: locked ? (on ? '#d8ccf8' : '#6b5fa0') : picked ? UI.good : '#ffffff',
        shadow: UI.ink,
      });
      const hint = perk.rule.kind === 'budget' ? `REACH SKILL BUDGET ${perk.rule.count}` : perk.hint;
      if (locked) drawText(ctx, hint, PAGE.right - 6, y + 5, { align: 'right', color: on ? '#ffffff' : UI.textDim, shadow: UI.ink });
    });
    const perk = PERKS[active ? this.row : 0];
    fillRect(ctx, PAGE.left, 204, WIDTH, 36, 'rgba(8,4,24,0.6)');
    if (active) {
      drawText(ctx, perk.label, PAGE.left + 6, 209, { color: UI.gold, shadow: UI.ink });
      drawText(ctx, perk.description, PAGE.left + 6, 223, { color: UI.text });
    } else drawText(ctx, 'EVERY BIRD GETS TWO UNFAIR ADVANTAGES.', 317, 218, { align: 'center', color: UI.text });
  }
}

const STATS_VIEW = { listX: 318, rows: 4, rowH: 42, top: 69, hintLines: 3, hintLineH: 9 };
const UNLOCK_W = PAGE.right - STATS_VIEW.listX - 6;

export const unlockHintLines = (hint: string): string[] => wrapText(hint, UNLOCK_W - 8);
export const MAX_HINT_LINES = STATS_VIEW.hintLines;

export class StatsPage extends Page {
  hints(): Hint[] {
    return [HINT_DPAD('SCROLL'), HINT_BACK('TABS')];
  }

  menu(m: MenuInput): void {
    this.moveRow(m, UNLOCKS.length - STATS_VIEW.rows + 1);
  }

  draw(ctx: Ctx2D, active: boolean): void {
    const { profile } = this.host.draft;
    const { perGame, games, winPct, fgPct, tpPct } = careerStats(profile);
    const { totals, record, streaks } = profile;
    const pct = (value: number) => `${Math.round(value * 100)}%`;
    const x = PAGE.left;
    drawText(ctx, 'CAREER', x + 2, 53, { font: 'big', color: UI.gold, shadow: UI.ink });
    drawText(ctx, `${record.wins}-${record.losses}`, x + 2, 67, {
      font: 'big',
      scale: 2,
      color: '#ffffff',
      color2: '#bfb0ff',
      outline: UI.ink,
    });
    const facts: [string, string][] = [
      ['GAMES', `${games}`],
      ['WIN RATE', pct(winPct)],
      ['STREAK', `${streaks.current}`],
      ['BEST', `${streaks.best}`],
    ];
    facts.forEach(([label, value], i) => {
      const y = 53 + i * 10;
      drawText(ctx, label, 244, y, { color: UI.textDim });
      drawText(ctx, value, 312, y, { align: 'right', color: '#ffffff' });
    });
    drawText(ctx, 'PER GAME', 256, 98, { align: 'right', color: UI.textDim });
    drawText(ctx, 'TOTAL', 310, 98, { align: 'right', color: UI.textDim });
    const lines: [string, keyof typeof totals][] = [
      ['POINTS', 'points'],
      ['REBOUNDS', 'rebounds'],
      ['ASSISTS', 'assists'],
      ['STEALS', 'steals'],
      ['BLOCKS', 'blocks'],
      ['DUNKS', 'dunks'],
      ['SHOVES', 'shoves'],
      ['TURNOVERS', 'turnovers'],
    ];
    lines.forEach(([label, key], i) => {
      const y = 109 + i * 12;
      fillRect(ctx, x, y - 2, 144, 11, i % 2 ? 'rgba(8,4,24,0.25)' : 'rgba(8,4,24,0.55)');
      drawText(ctx, label, x + 3, y, { color: '#cfc4f4' });
      drawText(ctx, perGame[key].toFixed(1), 256, y, { align: 'right', color: UI.gold });
      drawText(ctx, `${totals[key]}`, 310, y, { align: 'right', color: '#ffffff' });
    });
    drawText(ctx, `FG ${pct(fgPct)}`, x + 3, 208, { color: UI.cool, shadow: UI.ink });
    drawText(ctx, `3P ${pct(tpPct)}`, 256, 208, { align: 'right', color: UI.cool, shadow: UI.ink });
    drawText(ctx, `TEAMS PLUCKED ${teamsDefeated(profile)} OF ${ladderOrder().length}`, x + 3, 224, { color: UI.good, shadow: UI.ink });
    this.drawUnlocks(ctx, active);
  }

  private drawUnlocks(ctx: Ctx2D, active: boolean): void {
    const { profile } = this.host.draft;
    const { listX, rows, rowH, top, hintLineH } = STATS_VIEW;
    const w = UNLOCK_W;
    drawText(ctx, 'UNLOCKS', listX + 2, 53, { font: 'big', color: active ? UI.gold : UI.textDim, shadow: UI.ink });
    drawText(ctx, `${profile.unlocks.length} OF ${UNLOCKS.length}`, PAGE.right, 54, { align: 'right', color: UI.textDim });
    UNLOCKS.slice(this.row, this.row + rows).forEach((unlock, i) => {
      const y = top + i * rowH;
      const done = profile.unlocks.includes(unlock.id);
      const progress = done ? null : unlockProgress(profile, unlock);
      fillRect(ctx, listX, y, w, rowH - 2, done ? 'rgba(60,140,50,0.35)' : 'rgba(8,4,24,0.5)');
      if (done) drawCheck(ctx, listX + 4, y + 3);
      else drawLock(ctx, listX + 4, y + 2);
      const secret = !done && unlock.kind === 'head';
      drawText(ctx, secret ? '??? SPECIES' : unlock.label, listX + 18, y + 3, { color: done ? UI.good : '#ffffff', shadow: UI.ink });
      unlockHintLines(unlock.hint).forEach((line, n) => drawText(ctx, line, listX + 4, y + 13 + n * hintLineH, { color: UI.textDim }));
      if (progress) {
        drawText(ctx, `${progress.have}/${progress.need}`, listX + w - 3, y + 3, { align: 'right', color: UI.cool });
      }
    });
    drawScrollbar(ctx, PAGE.right - 4, top, rows * rowH - 2, this.row, rows, UNLOCKS.length);
  }
}

export class SavePage extends Page {
  hints(): Hint[] {
    return [HINT_OK('SELECT'), HINT_BACK('TABS')];
  }

  menu(m: MenuInput): void {
    if (this.moveRow(m, 2) || !(m.confirm || m.start)) return;
    if (this.row === 0) this.host.save();
    else this.host.quit();
  }

  draw(ctx: Ctx2D, active: boolean): void {
    const { host } = this;
    const errors = host.draft.errors();
    ['SAVE & EXIT', 'EXIT WITHOUT SAVING'].forEach((label, i) => {
      const y = 62 + i * 32;
      const on = active && this.row === i;
      this.rowBox(ctx, y, 26, on, PAGE.left + 30, WIDTH - 60);
      drawText(ctx, label, 317, y + 9, { font: 'big', align: 'center', color: on ? '#ffffff' : UI.textDim, shadow: UI.ink });
      if (on) drawCursor(ctx, PAGE.left + 26, y + 13, host.t);
    });
    const ok = errors.length === 0;
    drawPanel(ctx, PAGE.left + 6, 146, WIDTH - 12, 84, { style: ok ? 'dark' : 'red', title: ok ? 'READY TO FLY' : 'GROUNDED' });
    if (!ok) {
      errors.forEach((error, i) => drawText(ctx, error, 317, 170 + i * 14, { align: 'center', color: '#ffffff', shadow: UI.ink }));
      return;
    }
    const left = host.draft.remaining;
    drawText(ctx, left ? `${left} POINTS STILL IN THE NEST. SPEND THEM ANY TIME.` : 'EVERY POINT IS SPENT.', 317, 172, {
      align: 'center',
      color: left ? UI.gold : UI.good,
      shadow: UI.ink,
    });
    drawText(ctx, 'YOU CAN REBUILD THIS BIRD WHENEVER YOU LIKE.', 317, 190, { align: 'center', color: UI.text });
    drawText(ctx, `${LEAGUE.length} TEAMS ARE ALREADY NERVOUS.`, 317, 206, { align: 'center', color: UI.textDim });
  }
}
