import type { App } from '../context';
import type { RunMatch } from '../flow';
import { ProfileSelectScene } from './profileSelect';

/** Entry points with an explicit match runner, so tests can replace the real match. */
export function openBuildABirdWith(app: App, runMatch: RunMatch): void {
  app.scenes.push(new ProfileSelectScene(app, 'build', runMatch));
}

export function openCareerWith(app: App, runMatch: RunMatch): void {
  app.scenes.push(new ProfileSelectScene(app, 'career', runMatch));
}
