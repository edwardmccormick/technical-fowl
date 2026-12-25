import type { MatchSetup } from '../../shared/types';
import type { GameState } from '../../sim/types';
import type { App } from '../context';
import type { MatchResult, RunMatch } from '../flow';
import { MatchScene } from '../matchScene';
import { HalftimeScene, QuarterReportScene } from './breaks';
import { FinalScene } from './final';
import { PauseScene } from './pause';
import { nextSeed } from './seed';
import { leader } from './stats';
import { VersusScene } from './versus';

/** Pops scenes until the stack is back at the scene that called runMatch. */
function unwind(app: App, scenes: number): void {
  for (let i = 0; i < scenes; i++) app.scenes.pop();
}

export const runMatch: RunMatch = (app, request, handlers) => {
  const finish = (result: MatchResult, scenes: number) => {
    unwind(app, scenes);
    handlers.onDone(result);
  };

  const matchScene = (setup: MatchSetup): MatchScene =>
    new MatchScene(app, setup, {
      pause: (state, pad) => {
        app.audio.play('whistle');
        app.scenes.push(new PauseScene(app, state, pad, request.mode, () => finish({ state, quit: true, winner: -1 }, 2)));
      },
      periodEnd: (state, resume) => {
        const halftime = state.period === Math.floor(state.setup.rules.periods / 2);
        app.scenes.push(halftime ? new HalftimeScene(app, state, request, resume) : new QuarterReportScene(app, state, resume));
      },
      final: (state) => showFinal(state),
    });

  const showFinal = (state: GameState) => {
    const result: MatchResult = { state, quit: false, winner: leader(state) };
    const rewards = handlers.onGame?.(result) ?? [];
    app.scenes.push(
      new FinalScene(app, request, result, rewards, {
        onRematch: () => {
          unwind(app, 1);
          app.scenes.replace(matchScene({ ...request.setup, seed: nextSeed(state.setup.seed) }));
        },
        onContinue: () => finish(result, 2),
      }),
    );
  };

  app.scenes.push(
    new VersusScene(app, request.setup, request.title ?? 'EXHIBITION', () => app.scenes.replace(matchScene(request.setup))),
  );
};
