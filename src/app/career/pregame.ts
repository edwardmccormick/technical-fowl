import type { Ctx2D } from '../../gfx/canvas';
import { drawText } from '../../gfx/font';
import { UI, barWidth, drawBar, drawCursor, drawLogo, drawPanel, drawSelection } from '../../gfx/ui';
import type { AthleteLook } from '../../gfx/sprites/api';
import type { MenuInput } from '../../input';
import { SPECIES, bestPair, getAthlete, getTeam, teamRating, type LadderOpponent, type Profile, type Team } from '../../meta';
import { ATTR_KEYS, type AthleteDef, type Attributes, type Difficulty, type HeadId } from '../../shared/types';
import type { App } from '../context';
import { drawStage } from './editor';
import { gameNumber, humanPads } from './game';
import {
  CareerScene,
  HINT_BACK,
  HINT_DPAD,
  HINT_OK,
  HOOPING,
  IDLE,
  athleteLook,
  clipped,
  drawArrows,
  drawBird,
  drawFooter,
  drawHeader,
  drawPortrait,
  fillRect,
  fitLook,
  fitText,
  frameRect,
  lookOf,
} from './kit';
import { ATTR_INFO, defaultWingman, finalAttrs, joinableTeams, profileById, resolveClash, type WingmanChoice } from './model';

const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  rookie: 'ROOKIE',
  pro: 'PRO',
  allstar: 'ALL-STAR',
  legend: 'LEGEND',
};

const ARENA_LABELS: Record<string, string> = {
  royal: 'ROYAL HALL',
  rooftop: 'ROOFTOP',
  lunar: 'LUNAR BASE',
  volcano: 'VOLCANO',
};

const speciesLabel = (athlete: AthleteDef) => SPECIES[athlete.appearance.headId as HeadId].label;

function drawRatings(ctx: Ctx2D, attrs: Attributes, x: number, y: number, rowH: number): void {
  ATTR_KEYS.forEach((key, i) => {
    const rowY = y + i * rowH;
    drawText(ctx, ATTR_INFO[key].short, x, rowY + 2, { color: '#cfc4f4', shadow: UI.ink });
    drawBar(ctx, x + 22, rowY, attrs[key]);
    drawText(ctx, `${attrs[key]}`, x + 22 + barWidth() + 14, rowY + 2, { align: 'right', color: attrs[key] >= 9 ? UI.gold : '#ffffff', shadow: UI.ink });
  });
}

const SCOUT = { top: 28, topH: 66, cardY: 99, cardH: 149, cardW: 231 };

export class ScoutScene extends CareerScene {
  constructor(
    app: App,
    private readonly profileId: string,
    private readonly opponent: LadderOpponent,
    private readonly onNext: () => void,
  ) {
    super(app);
  }

  protected onMenu(m: MenuInput): void {
    if (m.confirm || m.start) {
      this.play('menuConfirm');
      this.onNext();
    } else if (m.back) this.leave();
  }

  protected draw(ctx: Ctx2D): void {
    const { team, difficulty } = this.opponent;
    const boss = team.kind === 'boss';
    const profile = profileById(this.app.save, this.profileId)!;
    drawHeader(ctx, boss ? 'FINAL BOSS' : 'SCOUTING REPORT', `GAME ${gameNumber(profile)}`);
    drawPanel(ctx, 6, SCOUT.top, 468, SCOUT.topH, { style: boss ? 'red' : 'steel' });
    drawLogo(ctx, team.logo, team.uniform, 44, SCOUT.top + SCOUT.topH / 2, 50);
    drawText(ctx, team.city, 78, 36, { color: '#cfc4f4', shadow: UI.ink });
    drawText(ctx, team.name, 78, 47, { font: 'big', scale: 2, color: '#ffffff', color2: '#ffd9a0', outline: UI.ink });
    drawText(ctx, `"${team.blurb}"`, 78, 75, { color: UI.gold, shadow: UI.ink });
    const facts: [string, string][] = [
      ['LEVEL', DIFFICULTY_LABELS[difficulty]],
      ['ARENA', ARENA_LABELS[team.arenaId] ?? team.arenaId],
      ['TEAM RATING', `${teamRating(team)}`],
    ];
    facts.forEach(([label, value], i) => {
      drawText(ctx, value, 464, 36 + i * 11, { align: 'right', color: '#ffffff', shadow: UI.ink });
      drawText(ctx, label, 388, 36 + i * 11, { align: 'right', color: '#cfc4f4' });
    });
    bestPair(team).forEach((athlete, i) => this.drawBirdCard(ctx, team, athlete, 6 + i * (SCOUT.cardW + 6)));
    drawFooter(ctx, this.app, [HINT_OK('PICK A WINGMAN'), HINT_BACK('CHICKEN OUT')]);
  }

  private drawBirdCard(ctx: Ctx2D, team: Team, athlete: AthleteDef, x: number): void {
    const { cardY, cardW, cardH } = SCOUT;
    drawPanel(ctx, x, cardY, cardW, cardH, { style: team.kind === 'boss' ? 'red' : 'dark' });
    const boxX = x + 7;
    fillRect(ctx, boxX, cardY + 7, 88, 88, UI.ink);
    clipped(ctx, boxX + 1, cardY + 8, 86, 86, () => {
      drawStage(ctx, boxX + 1, cardY + 8, 86, cardY + 108, team.uniform, this.t);
      drawPortrait(ctx, this.app, athleteLook(athlete, team.uniform), boxX, cardY + 7, 88);
    });
    frameRect(ctx, boxX, cardY + 7, 88, 88, team.uniform.secondary);
    const cx = boxX + 44;
    drawText(ctx, fitText(athlete.name, 94, { font: 'big' }), cx, cardY + 101, { font: 'big', align: 'center', color: '#ffffff', shadow: UI.ink });
    drawText(ctx, fitText(athlete.nickname ? `"${athlete.nickname}"` : '', 92), cx, cardY + 115, { align: 'center', color: UI.gold });
    drawText(ctx, speciesLabel(athlete), cx, cardY + 129, { align: 'center', color: '#cfc4f4' });
    drawRatings(ctx, athlete.attrs, x + 103, cardY + 9, 16.5);
  }
}

const ROWS = ['team', 'bird', 'control', 'go'] as const;
const PICK = { x: 6, y: 28, w: 244, h: 220 };
const DUO = { x: 256, y: 28, w: 218, h: 220, floor: 118 };

export class WingmanScene extends CareerScene {
  private readonly choice: WingmanChoice;
  private readonly teams: Team[];
  private row: number;

  constructor(
    app: App,
    private readonly profileId: string,
    private readonly opponent: LadderOpponent,
    private readonly onReady: (choice: WingmanChoice) => void,
  ) {
    super(app);
    this.teams = joinableTeams(this.profile, opponent.team.id);
    this.choice = defaultWingman(app.save, this.profile, opponent.team.id);
    this.row = ROWS.indexOf('go');
    if (!this.canShare) this.choice.human = false;
  }

  private get profile(): Profile {
    return profileById(this.app.save, this.profileId)!;
  }

  private get canShare(): boolean {
    return humanPads(this.app).length > 1;
  }

  private get team(): Team {
    return getTeam(this.choice.teamId)!;
  }

  /** A button (not a direction) on an unassigned device joins as player 2 while the wingman row has the focus. */
  private joinSecond(m: MenuInput): boolean {
    if (ROWS[this.row] !== 'control' || this.canShare || m.up || m.down || m.left || m.right) return false;
    const { input } = this.app;
    const device = input.deviceJustPressedAnything().find((id) => !input.slots.includes(id));
    const slot = input.slots.indexOf(null);
    if (!device || slot < 0) return false;
    input.assign(slot, device);
    this.choice.human = true;
    this.play('catch');
    this.say('PLAYER 2 HAS LANDED!', UI.good);
    return true;
  }

  protected onMenu(m: MenuInput): void {
    if (this.joinSecond(m)) return;
    const delta = (m.right ? 1 : 0) - (m.left ? 1 : 0);
    if (m.up || m.down) this.row = this.step(this.row, m.up ? -1 : 1, ROWS.length);
    else if (delta) this.adjust(delta);
    else if (m.confirm || m.start) {
      if (ROWS[this.row] === 'go') {
        this.play('sting');
        this.onReady({ ...this.choice });
      } else {
        this.row++;
        this.play('menuConfirm');
      }
    } else if (m.back) this.leave();
  }

  private adjust(delta: number): void {
    const { choice } = this;
    const row = ROWS[this.row];
    if (row === 'team') {
      const index = this.teams.findIndex((team) => team.id === choice.teamId);
      const team = this.teams[(index + delta + this.teams.length) % this.teams.length];
      choice.teamId = team.id;
      choice.athleteId = bestPair(team)[0].id;
      this.play('menuMove');
    } else if (row === 'bird') {
      const { roster } = this.team;
      const index = roster.findIndex((athlete) => athlete.id === choice.athleteId);
      choice.athleteId = roster[(index + delta + roster.length) % roster.length].id;
      this.play('menuMove');
    } else if (row === 'control') {
      if (!this.canShare) {
        this.play('turboEmpty');
        this.say('PLAYER 2: PRESS A BUTTON TO JOIN', UI.hot);
        return;
      }
      choice.human = !choice.human;
      this.play('menuMove');
    }
  }

  private rowBox(ctx: Ctx2D, y: number, h: number, index: number): boolean {
    const on = this.row === index;
    if (on) drawSelection(ctx, PICK.x + 8, y, PICK.w - 16, h, this.t);
    else fillRect(ctx, PICK.x + 8, y, PICK.w - 16, h, 'rgba(8,4,24,0.4)');
    return on;
  }

  protected draw(ctx: Ctx2D): void {
    const { profile, team, choice } = this;
    const wingman = getAthlete(choice.athleteId)!;
    drawHeader(ctx, 'PICK YOUR WINGMAN', `VS ${this.opponent.team.name}`);
    drawPanel(ctx, PICK.x, PICK.y, PICK.w, PICK.h);
    const cx = PICK.x + PICK.w / 2;

    const teamOn = this.rowBox(ctx, 36, 50, 0);
    drawLogo(ctx, team.logo, team.uniform, 54, 61, 38);
    drawText(ctx, team.city, 82, 43, { color: UI.textDim });
    drawText(ctx, team.name, 82, 54, { font: 'big', color: '#ffffff', shadow: UI.ink });
    drawText(ctx, `RATING ${teamRating(team)}`, 82, 70, { color: UI.gold });
    drawArrows(ctx, 20, PICK.x + PICK.w - 15, 61, this.t, teamOn);

    const birdOn = this.rowBox(ctx, 90, 82, 1);
    const count = team.roster.length;
    const startX = cx - (count * 41) / 2;
    team.roster.forEach((athlete, i) => {
      const x = Math.round(startX + i * 41);
      const picked = athlete.id === choice.athleteId;
      fillRect(ctx, x + 1, 95, 39, 39, picked ? '#6a48d0' : '#17102f');
      clipped(ctx, x + 1, 95, 39, 39, () => drawPortrait(ctx, this.app, athleteLook(athlete, team.uniform), x + 2, 96, 38));
      frameRect(ctx, x + 1, 95, 39, 39, picked ? (birdOn && this.app.ticks % 30 < 15 ? '#ffffff' : UI.gold) : UI.ink);
    });
    drawText(ctx, wingman.name, cx, 139, { font: 'big', align: 'center', color: UI.gold, shadow: UI.ink });
    const tag = wingman.nickname ? `"${wingman.nickname}"  ${speciesLabel(wingman)}` : speciesLabel(wingman);
    drawText(ctx, fitText(tag, PICK.w - 24), cx, 151, { align: 'center', color: UI.text });
    drawText(ctx, fitText(SPECIES[wingman.appearance.headId as HeadId].specialty, PICK.w - 24), cx, 161, { align: 'center', color: birdOn ? '#fff3c4' : UI.textDim });

    const controlOn = this.rowBox(ctx, 176, 24, 2);
    drawText(ctx, 'WINGMAN', 24, 185, { color: controlOn ? UI.gold : UI.textDim, shadow: UI.ink });
    drawText(ctx, choice.human ? 'PLAYER 2' : 'CPU', 166, 184, { font: 'big', align: 'center', color: '#ffffff', shadow: UI.ink });
    if (this.canShare) drawArrows(ctx, 118, 214, 188, this.t, controlOn);
    else if (controlOn && this.app.ticks % 60 < 42) drawText(ctx, 'P2: JOIN!', PICK.x + PICK.w - 14, 185, { align: 'right', color: '#fff3c4', shadow: UI.ink });

    const goOn = this.rowBox(ctx, 205, 34, 3);
    drawText(ctx, 'TIP OFF!', cx, 213, {
      font: 'big',
      scale: 2,
      align: 'center',
      color: goOn ? '#ffffff' : UI.textDim,
      color2: goOn ? '#ffd04a' : '#6b5fa0',
      outline: UI.ink,
    });
    if (goOn) {
      drawCursor(ctx, 68, 222, this.t);
      drawCursor(ctx, 188, 222, this.t, 'left');
    }
    this.drawDuo(ctx, profile, wingman);
    drawFooter(ctx, this.app, [HINT_DPAD('CHANGE'), HINT_OK(goOn ? 'PLAY' : 'NEXT'), HINT_BACK()]);
  }

  private drawDuo(ctx: Ctx2D, profile: Profile, wingman: AthleteDef): void {
    const alt = resolveClash(profile, this.team, this.opponent.team).side;
    const uniform = profile.uniform !== 'team' ? profile.uniform : alt ? this.team.altUniform : this.team.uniform;
    const { x, y, w, h, floor } = DUO;
    drawPanel(ctx, x, y, w, h, { style: 'gold' });
    clipped(ctx, x + 4, y + 4, w - 8, floor - y + 7, () => {
      drawStage(ctx, x + 4, y + 4, w - 8, floor, uniform, this.t);
      const fit = (look: AthleteLook) => fitLook(this.app, look, floor - y - 8);
      drawBird(ctx, this.app, fit(athleteLook(wingman, uniform)), x + 160, floor, IDLE, this.t, { facing: -1 });
      drawBird(ctx, this.app, fit(lookOf(profile, uniform)), x + 58, floor, HOOPING, this.t);
    });
    fillRect(ctx, x + 4, floor + 10, w - 8, 15, UI.ink);
    fillRect(ctx, x + 4, floor + 10, w - 8, 1, UI.gold);
    drawText(ctx, fitText(profile.name, 88, { font: 'big' }), x + 52, floor + 14, { font: 'big', align: 'center', color: '#fff6c8', color2: UI.gold });
    drawText(ctx, '&', x + w / 2, floor + 14, { font: 'big', align: 'center', color: UI.textDim });
    drawText(ctx, fitText(wingman.name, 94, { font: 'big' }), x + w - 54, floor + 14, { font: 'big', align: 'center', color: '#ffffff' });
    const mine = finalAttrs(profile);
    ATTR_KEYS.forEach((key, i) => {
      const rowY = floor + 28 + i * 12;
      drawBar(ctx, x + 9, rowY, mine[key]);
      drawText(ctx, ATTR_INFO[key].short, x + w / 2, rowY + 2, { align: 'center', color: '#cfc4f4', shadow: UI.ink });
      drawBar(ctx, x + w - 9 - barWidth(), rowY, wingman.attrs[key]);
    });
  }
}
