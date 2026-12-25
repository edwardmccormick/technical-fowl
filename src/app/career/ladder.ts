import type { Ctx2D } from '../../gfx/canvas';
import { drawText } from '../../gfx/font';
import { UI, drawCursor, drawLogo, drawPanel, drawSelection } from '../../gfx/ui';
import type { MenuInput } from '../../input';
import {
  LADDER_NAME,
  ladderOrder,
  opponentChecklist,
  teamsDefeated,
  budgetFor,
  type ChecklistEntry,
  type Profile,
} from '../../meta';
import type { App } from '../context';
import type { RunMatch } from '../flow';
import { openEditor } from './editor';
import { gameNumber, playCareerGame, type AfterMatch } from './game';
import {
  CareerScene,
  HINT_BACK,
  HINT_DPAD,
  HINT_OK,
  clipped,
  drawCheck,
  drawFooter,
  drawHeader,
  drawLock,
  drawPortrait,
  drawScrollbar,
  fillRect,
  frameRect,
  lookOf,
} from './kit';
import { Draft, isTeamRevealed, menuUniform, profileById, winsUntilPoints } from './model';
import { ScoutScene, WingmanScene } from './pregame';
import { ChampionScene, RewardsScene, hasRewards } from './rewards';

const TOWER = { x: 6, y: 28, w: 290, h: 220, rowH: 26, rows: 8 };
const SIDE = { x: 302, y: 28, w: 172, cardH: 126, menuY: 158, menuH: 90, rowH: 20 };

const ACTIONS = ['play', 'edit', 'stats', 'switch'] as const;
type Action = (typeof ACTIONS)[number];

export class LadderScene extends CareerScene {
  private focus: 'menu' | 'tower' = 'menu';
  private action = 0;
  private cursor = 0;
  private scroll = 0;
  private after: AfterMatch | null = null;

  constructor(
    app: App,
    private readonly profileId: string,
    private readonly runMatch: RunMatch,
  ) {
    super(app);
    this.toNext();
    this.scroll = this.cursor;
  }

  enter(): void {
    this.app.audio.playMusic('title');
  }

  resume(): void {
    this.app.audio.playMusic('title');
  }

  private get profile(): Profile {
    return profileById(this.app.save, this.profileId)!;
  }

  private nextIndex(): number {
    return opponentChecklist(this.profile).findIndex((entry) => !entry.defeated);
  }

  private toNext(): void {
    const next = this.nextIndex();
    this.cursor = next < 0 ? ladderOrder().length - 1 : next;
  }

  tick(): void {
    if (this.after) {
      const after = this.after;
      this.after = null;
      this.showAfter(after);
      return;
    }
    this.scroll += Math.sign(this.cursor - this.scroll) * Math.min(Math.abs(this.cursor - this.scroll), 0.35);
    super.tick();
  }

  private showAfter(after: AfterMatch): void {
    this.toNext();
    this.focus = 'menu';
    this.action = 0;
    if (after.quit) {
      this.say('GAME ABANDONED. IT NEVER HAPPENED.', UI.textDim);
      return;
    }
    const { app, profileId } = this;
    const rewards = () => {
      if (hasRewards(after)) app.scenes.push(new RewardsScene(app, profileId, after));
    };
    if (after.champion || after.complete) app.scenes.push(new ChampionScene(app, profileId, after, rewards));
    else if (hasRewards(after)) rewards();
    else if (after.won) this.say(`${after.score[0]}-${after.score[1]}! ONE PERCH HIGHER!`, UI.good);
    else this.say(`LOST ${after.score[0]}-${after.score[1]}. SHAKE IT OFF AND RETRY.`, UI.hot);
  }

  protected onMenu(m: MenuInput): void {
    if (this.focus === 'tower') this.towerMenu(m);
    else this.sideMenu(m);
  }

  private towerMenu(m: MenuInput): void {
    const entries = opponentChecklist(this.profile);
    if (m.up || m.down) this.cursor = this.step(this.cursor, m.up ? 1 : -1, entries.length, false);
    else if (m.right || m.back) {
      this.focus = 'menu';
      this.toNext();
      this.play(m.back ? 'menuBack' : 'menuMove');
    } else if (m.confirm || m.start) this.challenge(entries[this.cursor]);
  }

  private sideMenu(m: MenuInput): void {
    if (m.up || m.down) this.action = this.step(this.action, m.up ? -1 : 1, ACTIONS.length);
    else if (m.left) {
      this.focus = 'tower';
      this.play('menuMove');
    } else if (m.confirm || m.start) this.run(ACTIONS[this.action]);
    else if (m.back) this.leave();
  }

  private run(action: Action): void {
    const { app, profile } = this;
    if (action === 'play') {
      const next = this.nextIndex();
      if (next >= 0) this.challenge(opponentChecklist(profile)[next]);
      else {
        this.focus = 'tower';
        this.play('menuConfirm');
        this.say('EVERYONE IS PLUCKED. PICK A REMATCH.');
      }
      return;
    }
    this.play('menuConfirm');
    if (action === 'edit') openEditor(app, profile, { tab: 'SKILLS', onSaved: () => this.say('BIRD SAVED') });
    else if (action === 'stats') openEditor(app, profile, { tab: 'STATS', inside: true });
    else app.scenes.pop();
  }

  private challenge(entry: ChecklistEntry): void {
    if (!entry.open) {
      this.play('turboEmpty');
      this.say('WAIT YOUR TURN IN THE ORDER', UI.hot);
      return;
    }
    this.play('menuConfirm');
    const { app, profileId } = this;
    app.scenes.push(
      new ScoutScene(app, profileId, entry, () => {
        app.scenes.push(
          new WingmanScene(app, profileId, entry, (wingman) => {
            app.scenes.pop();
            app.scenes.pop();
            playCareerGame(app, this.runMatch, profileId, entry, wingman, (after) => {
              this.after = after;
            });
          }),
        );
      }),
    );
  }

  protected draw(ctx: Ctx2D): void {
    const { profile } = this;
    drawHeader(ctx, LADDER_NAME);
    drawPanel(ctx, TOWER.x, TOWER.y, TOWER.w, TOWER.h, { style: this.focus === 'tower' ? 'gold' : 'steel' });
    this.drawTower(ctx, profile);
    this.drawCard(ctx, profile);
    this.drawMenu(ctx, profile);
    drawFooter(
      ctx,
      this.app,
      this.focus === 'tower'
        ? [HINT_DPAD('CLIMB'), HINT_OK('SCOUT'), HINT_BACK('MENU')]
        : [HINT_DPAD('LADDER'), HINT_OK('SELECT'), HINT_BACK()],
    );
  }

  private drawTower(ctx: Ctx2D, profile: Profile): void {
    const entries = opponentChecklist(profile);
    const innerH = TOWER.h - 10;
    const maxFirst = entries.length - innerH / TOWER.rowH;
    const first = Math.max(0, Math.min(maxFirst, this.scroll - 3));
    clipped(ctx, TOWER.x + 5, TOWER.y + 5, TOWER.w - 10, innerH, () => {
      entries.forEach((entry, i) => {
        const y = Math.round(TOWER.y + 5 + innerH - (i - first + 1) * TOWER.rowH);
        if (y > TOWER.y + TOWER.h || y < TOWER.y - TOWER.rowH) return;
        this.drawEntry(ctx, profile, entry, y + 1, i === this.nextIndex());
      });
    });
    const visible = innerH / TOWER.rowH;
    drawScrollbar(ctx, TOWER.x + TOWER.w - 10, TOWER.y + 6, innerH - 2, entries.length - visible - first, visible, entries.length);
  }

  private drawEntry(ctx: Ctx2D, profile: Profile, entry: ChecklistEntry, y: number, isNext: boolean): void {
    const { team, defeated, position } = entry;
    const x = TOWER.x + 7;
    const w = TOWER.w - 20;
    const h = TOWER.rowH - 2;
    const boss = team.kind === 'boss';
    const shown = isTeamRevealed(profile, team);
    const cursor = this.focus === 'tower' && position === this.cursor;
    if (cursor) drawSelection(ctx, x, y, w, h, this.t, boss ? UI.hot : UI.gold);
    else if (isNext) {
      fillRect(ctx, x, y, w, h, boss ? '#7a1426' : '#54308f');
      frameRect(ctx, x, y, w, h, this.app.ticks % 40 < 22 ? UI.gold : UI.goldDark);
    } else fillRect(ctx, x, y, w, h, boss ? (defeated ? '#3a1522' : '#5a0f1e') : defeated ? '#1d2c3c' : '#17102f');

    const rank = boss ? '!!' : team.kind === 'secret' ? `+${position + 1 - ladderOrder().findIndex((t) => t.kind === 'secret')}` : `${position + 1}`;
    drawText(ctx, rank, x + 13, y + 8, { font: 'big', align: 'center', color: boss ? UI.hot : isNext ? UI.gold : UI.textDim, shadow: UI.ink });
    if (shown) drawLogo(ctx, team.logo, team.uniform, x + 39, y + h / 2, 22);
    else drawLock(ctx, x + 34, y + 7);
    const bright = defeated || isNext || cursor || boss;
    drawText(ctx, shown ? team.name : '??????', x + 56, y + 3, { font: 'big', color: bright ? '#ffffff' : '#9d90c4', shadow: UI.ink });
    drawText(ctx, shown ? (boss ? 'FINAL BOSS. HONK.' : team.city) : 'BEAT THE GEESE FIRST', x + 56, y + 14, {
      color: cursor ? '#fff3c4' : boss ? '#ff9a7a' : isNext ? '#c9b8ff' : UI.textDim,
    });
    const right = x + w - 6;
    if (defeated) {
      drawCheck(ctx, right - 9, y + 8);
      drawText(ctx, `${defeated.teamScore}-${defeated.oppScore}`, right - 16, y + 4, { align: 'right', color: UI.good, shadow: UI.ink });
      drawText(ctx, shortDate(defeated.date), right - 16, y + 14, { align: 'right', color: cursor ? '#fff3c4' : UI.textDim });
    } else if (isNext) {
      drawText(ctx, 'NEXT', right, y + 4, { font: 'big', align: 'right', color: UI.gold, shadow: UI.ink });
      const { losses } = entry.record;
      drawText(ctx, losses ? `0-${losses}` : 'UNPLAYED', right, y + 15, { align: 'right', color: losses ? '#ff9a7a' : '#c9b8ff' });
    } else drawTier(ctx, right - 38, y + 8, team.tier);
  }

  private drawCard(ctx: Ctx2D, profile: Profile): void {
    const { x, y, w, cardH } = SIDE;
    const uniform = menuUniform(this.app.save, profile);
    drawPanel(ctx, x, y, w, cardH);
    fillRect(ctx, x + 7, y + 7, 46, 46, UI.ink);
    fillRect(ctx, x + 8, y + 8, 44, 44, '#4a3a98');
    clipped(ctx, x + 8, y + 8, 44, 44, () => drawPortrait(ctx, this.app, lookOf(profile, uniform), x + 8, y + 9, 44));
    drawText(ctx, profile.name, x + 60, y + 9, { font: 'big', color: '#ffffff', shadow: UI.ink });
    drawText(ctx, `${profile.record.wins}-${profile.record.losses}`, x + 60, y + 23, {
      font: 'big',
      scale: 2,
      color: '#fff6c8',
      color2: '#ff9d24',
      outline: UI.ink,
    });
    const { current } = profile.streaks;
    drawText(ctx, current > 1 ? `${current} WINS IN A ROW` : `BEST STREAK ${profile.streaks.best}`, x + 60, y + 46, {
      color: current > 1 ? UI.good : UI.textDim,
    });

    const total = ladderOrder().length;
    const done = teamsDefeated(profile);
    drawText(ctx, 'LADDER', x + 9, y + 61, { color: UI.textDim });
    drawText(ctx, `${done} OF ${total}`, x + w - 9, y + 61, { align: 'right', color: UI.cool });
    fillRect(ctx, x + 9, y + 71, w - 18, 7, UI.ink);
    fillRect(ctx, x + 10, y + 72, Math.round(((w - 20) * done) / total), 5, UI.cool);
    fillRect(ctx, x + 10, y + 72, Math.round(((w - 20) * done) / total), 2, '#b8f2ff');

    const { left, perWins, points } = winsUntilPoints(profile);
    drawText(ctx, `+${points} POINTS IN ${left} WIN${left > 1 ? 'S' : ''}`, x + 9, y + 87, { color: UI.gold, shadow: UI.ink });
    for (let i = 0; i < perWins; i++) {
      const px = x + w - 9 - (perWins - i) * 11;
      const full = i < profile.winsTowardPoints;
      fillRect(ctx, px, y + 86, 9, 9, UI.ink);
      fillRect(ctx, px + 1, y + 87, 7, 7, full ? UI.gold : '#3b3170');
    }
    drawText(ctx, 'SKILL BUDGET', x + 9, y + 103, { color: UI.textDim });
    drawText(ctx, `${budgetFor(profile)}`, x + w - 9, y + 102, { font: 'big', align: 'right', color: '#ffffff', shadow: UI.ink });
  }

  private drawMenu(ctx: Ctx2D, profile: Profile): void {
    const { x, menuY, w, menuH, rowH } = SIDE;
    const next = this.nextIndex();
    const revenge = next >= 0 && opponentChecklist(profile)[next].record.losses > 0;
    const unspent = new Draft(profile, false).remaining;
    const labels: Record<Action, string> = {
      play: next < 0 ? 'REMATCH' : revenge ? 'RETRY' : `PLAY GAME ${gameNumber(profile)}`,
      edit: 'EDIT BIRD',
      stats: 'STATS',
      switch: 'SWITCH BIRD',
    };
    drawPanel(ctx, x, menuY, w, menuH, { style: this.focus === 'menu' ? 'gold' : 'steel' });
    ACTIONS.forEach((action, i) => {
      const y = menuY + 6 + i * rowH;
      const on = this.focus === 'menu' && i === this.action;
      if (on) drawSelection(ctx, x + 12, y, w - 19, rowH - 1, this.t);
      drawText(ctx, labels[action], x + 24, y + 5, { font: 'big', color: on ? '#ffffff' : UI.textDim, shadow: UI.ink });
      if (on) drawCursor(ctx, x + 14, y + 9, this.t);
      if (action === 'edit' && unspent > 0) {
        fillRect(ctx, x + w - 37, y + 4, 24, 11, this.app.ticks % 40 < 24 ? UI.gold : UI.goldDark);
        drawText(ctx, `+${unspent}`, x + w - 25, y + 6, { align: 'center', color: UI.ink });
      }
    });
  }
}

function drawTier(ctx: Ctx2D, x: number, y: number, tier: number): void {
  for (let i = 0; i < 5; i++) {
    const on = i < tier;
    fillRect(ctx, x + i * 8 + 2, y, 2, 6, on ? UI.goldDark : '#2a2258');
    fillRect(ctx, x + i * 8, y + 2, 6, 2, on ? UI.goldDark : '#2a2258');
    fillRect(ctx, x + i * 8 + 1, y + 1, 4, 4, on ? '#d99a30' : '#2a2258');
  }
}

function shortDate(iso: string): string {
  const match = /^(\d{4})-(\d\d)-(\d\d)/.exec(iso);
  return match ? `${match[2]}/${match[3]}/${match[1].slice(2)}` : '';
}
