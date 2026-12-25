import { createAi, type Ai } from '../ai';
import type { Ctx2D } from '../gfx/canvas';
import { getArena } from '../gfx/arena';
import { createMatchRenderer, type MatchRenderer } from '../gfx/matchRenderer';
import { drawBall } from '../gfx/sprites/ball';
import { NEUTRAL_PAD, type MatchSetup, type PadInput } from '../shared/types';
import { createMatch, startNextPeriod, stepMatch } from '../sim';
import type { GameState } from '../sim/types';
import type { App } from './context';
import type { Scene } from './scene';

export interface MatchHooks {
  /**
   * A period ended and the game is not over. The hook may push a scene (halftime, quarter stats) and
   * must call resume() when the next period should start. Without a hook the match resumes itself.
   */
  periodEnd?(state: GameState, resume: () => void): void;
  /** The game is over. Called once, a moment after the final buzzer. */
  final(state: GameState): void;
  /** A human pressed start. The hook pushes a pause scene. */
  pause?(state: GameState, pad: number): void;
}

const AUTO_RESUME_TICKS = 150;
const FINAL_HOLD_TICKS = 210;

export class MatchScene implements Scene {
  readonly state: GameState;
  private readonly ai: Ai;
  private readonly renderer: MatchRenderer;
  private readonly inputs: PadInput[] = [NEUTRAL_PAD, NEUTRAL_PAD, NEUTRAL_PAD, NEUTRAL_PAD];
  private readonly humanPads: number[] = [];
  private waiting = false;
  private periodEndTicks = 0;
  private finalTicks = 0;
  private finalSent = false;
  private excitement = 0.2;

  constructor(
    private readonly app: App,
    setup: MatchSetup,
    private readonly hooks: MatchHooks,
  ) {
    this.state = createMatch(setup);
    this.ai = createAi(setup);
    getArena(setup.arenaId);
    this.renderer = createMatchRenderer(app.sprites, { drawBall });
    for (const team of setup.teams) {
      for (const slot of team.players) {
        if (slot.control.kind === 'human') this.humanPads.push(slot.control.pad);
      }
    }
  }

  enter(): void {
    this.app.audio.playMusic('game');
    this.app.audio.setCrowdExcitement(this.excitement);
  }

  exit(): void {
    this.app.audio.stopCrowd();
    this.app.audio.setFireLoop(false);
    this.app.audio.stopMusic();
  }

  resume(): void {
    this.app.audio.setCrowdExcitement(this.excitement);
  }

  tick(): void {
    const { state, app } = this;

    if (state.phase === 'final') {
      this.renderer.onTick(state);
      state.events.length = 0;
      if (!this.finalSent && ++this.finalTicks >= FINAL_HOLD_TICKS) {
        this.finalSent = true;
        this.hooks.final(state);
      }
      return;
    }

    if (state.phase === 'periodEnd') {
      this.renderer.onTick(state);
      state.events.length = 0;
      if (this.waiting) return;
      this.periodEndTicks++;
      if (this.hooks.periodEnd) {
        if (this.periodEndTicks === 90) {
          this.waiting = true;
          this.hooks.periodEnd(state, () => this.nextPeriod());
        }
      } else if (this.periodEndTicks >= AUTO_RESUME_TICKS) {
        this.nextPeriod();
      }
      return;
    }

    if (this.hooks.pause) {
      for (const pad of this.humanPads) {
        if (app.input.menu(pad).start) {
          this.hooks.pause(state, pad);
          return;
        }
      }
    }

    for (let i = 0; i < 4; i++) {
      const control = state.players[i].slot.control;
      this.inputs[i] = control.kind === 'human' ? app.input.getPad(control.pad) : this.ai.input(state, i);
    }
    stepMatch(state, this.inputs);
    this.renderer.onTick(state);
    app.audio.handleEvents(state.events, { panFor: (idx) => this.panFor(idx) });
    this.updateCrowd();
  }

  render(ctx: Ctx2D, alpha: number): void {
    this.renderer.render(ctx, this.state, alpha);
  }

  private nextPeriod(): void {
    this.waiting = false;
    this.periodEndTicks = 0;
    startNextPeriod(this.state);
  }

  private panFor(idx: number): number {
    const cam = this.renderer.getCamera();
    return Math.max(-1, Math.min(1, (this.state.players[idx].pos.x - cam.x) / 24));
  }

  private updateCrowd(): void {
    let bump = 0;
    for (const ev of this.state.events) {
      if (ev.type === 'score') bump = Math.max(bump, ev.kind === 'jumpShot' && ev.points < 3 ? 0.25 : 0.6);
      else if (ev.type === 'block' || ev.type === 'steal') bump = Math.max(bump, 0.3);
      else if (ev.type === 'onFire' || ev.type === 'teamFire') bump = 1;
    }
    const close = Math.abs(this.state.score[0] - this.state.score[1]) <= 4 && this.state.period >= 4 ? 0.2 : 0;
    this.excitement = Math.min(1, Math.max(0.2 + close, this.excitement * 0.995) + bump);
    if (this.state.tick % 6 === 0) this.app.audio.setCrowdExcitement(this.excitement);
  }
}
