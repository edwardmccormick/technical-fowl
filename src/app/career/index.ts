import type { App } from '../context';
import type { OpenScreen, RunMatch } from '../flow';
import { runMatch } from '../screens/matchFlow';
import { openBuildABirdWith, openCareerWith } from './open';

// The screens module imports this file too. The wrapper reads runMatch at call time, so the import
// cycle is safe in either load order.
const run: RunMatch = (app, request, handlers) => runMatch(app, request, handlers);

export const openBuildABird: OpenScreen = (app: App) => openBuildABirdWith(app, run);
export const openCareer: OpenScreen = (app: App) => openCareerWith(app, run);
