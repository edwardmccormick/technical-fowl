import {
  LADDER_NAME,
  UNLOCKS,
  applyGameResult,
  bestPair,
  careerStage,
  getTeam,
  makeProfileTeamSetup,
  makeTeamSetup,
  nextOpponent,
  toAthleteDef,
  upsertProfile,
  type LadderOpponent,
  type Profile,
  type Unlock,
} from '../../meta';
import type { ControlSource, MatchSetup } from '../../shared/types';
import type { App } from '../context';
import type { MatchRequest, MatchResult, RunMatch } from '../flow';
import { persistSave } from './kit';
import { BOSS_ID, profileById, rememberWingman, resolveClash, type WingmanChoice } from './model';

/** What a finished career game changed, for the reward and champion screens. */
export interface AfterMatch {
  quit: boolean;
  won: boolean;
  score: [number, number];
  opponentId: string;
  pointsAwarded: number;
  unlocks: Unlock[];
  /** This game beat The Geese for the first time. */
  champion: boolean;
  /** This game beat the last team on the ladder. */
  complete: boolean;
}

const CPU: ControlSource = { kind: 'cpu' };

export function humanPads(app: App): number[] {
  return app.input.slots.flatMap((device, slot) => (device === null ? [] : [slot]));
}

export function gameNumber(profile: Profile): number {
  return profile.record.wins + profile.record.losses + 1;
}

export function buildCareerMatch(
  app: App,
  profile: Profile,
  opponent: Pick<LadderOpponent, 'team' | 'difficulty'>,
  wingman: WingmanChoice,
  seed: number,
): MatchRequest {
  const side = getTeam(wingman.teamId);
  if (!side) throw new Error(`The league has no team ${wingman.teamId}`);
  const pads = humanPads(app);
  const wingmanPad = wingman.human ? pads[1] : undefined;
  const alt = resolveClash(profile, side, opponent.team);
  const [a, b] = bestPair(opponent.team);
  const setup: MatchSetup = {
    teams: [
      makeProfileTeamSetup(
        profile,
        side,
        wingman.athleteId,
        [{ kind: 'human', pad: pads[0] ?? 0 }, wingmanPad === undefined ? CPU : { kind: 'human', pad: wingmanPad }],
        { alt: alt.side },
      ),
      makeTeamSetup(opponent.team, [a.id, b.id], [CPU, CPU], { alt: alt.opponent }),
    ],
    rules: { ...app.save.settings.rules },
    seed,
    difficulty: opponent.difficulty,
    arenaId: opponent.team.arenaId,
    modifiers: {},
  };
  return {
    setup,
    mode: 'career',
    rosters: [[toAthleteDef(profile), ...side.roster], [...opponent.team.roster]],
    lockedSlots: [[true, false], [false, false]],
    title: `${LADDER_NAME} - GAME ${gameNumber(profile)}`,
    allowRematch: false,
  };
}

function recordGame(app: App, profileId: string, opponentId: string, result: MatchResult): { after: AfterMatch; lines: string[] } {
  const before = profileById(app.save, profileId);
  if (!before) throw new Error(`The save has no bird ${profileId}`);
  const { state } = result;
  const won = result.winner === 0;
  const { profile, pointsAwarded, newUnlocks } = applyGameResult(before, {
    mode: 'career',
    won,
    teamScore: state.score[0],
    oppScore: state.score[1],
    opponentTeamId: opponentId,
    teammateAthleteId: state.players[1].slot.athlete.id,
    box: { ...state.players[0].stats },
    date: new Date().toISOString(),
  });
  app.save = upsertProfile(app.save, profile);
  const saved = persistSave(app);
  const unlocks = UNLOCKS.filter((unlock) => newUnlocks.includes(unlock.id));
  const firstWin = !(opponentId in before.defeated) && opponentId in profile.defeated;
  const after: AfterMatch = {
    quit: false,
    won,
    score: [state.score[0], state.score[1]],
    opponentId,
    pointsAwarded,
    unlocks,
    champion: firstWin && opponentId === BOSS_ID,
    complete: firstWin && careerStage(profile) === 'complete',
  };
  const next = nextOpponent(profile);
  const lines = [
    ...(after.champion ? ['TOP OF THE PECKING ORDER!'] : []),
    ...(pointsAwarded ? [`+${pointsAwarded} ATTRIBUTE POINTS!`] : []),
    ...unlocks.map((unlock) => `UNLOCKED: ${unlock.label.toUpperCase()}`),
    ...(next ? [`${won ? 'NEXT UP' : 'STILL WAITING'}: ${next.team.name.toUpperCase()}`] : []),
    ...(saved ? [] : ['SAVE FAILED!']),
  ];
  return { after, lines };
}

/**
 * Runs one career game. A quit changes nothing: no loss, no stats. That matches a closed browser tab,
 * which the game cannot record either.
 */
export function playCareerGame(
  app: App,
  runMatch: RunMatch,
  profileId: string,
  opponent: Pick<LadderOpponent, 'team' | 'difficulty'>,
  wingman: WingmanChoice,
  onAfter: (after: AfterMatch) => void,
): void {
  const profile = profileById(app.save, profileId);
  if (!profile) return;
  app.save = rememberWingman(app.save, profileId, wingman);
  persistSave(app);
  const seed = (Date.now() & 0x7fffffff) >>> 0;
  let after: AfterMatch | null = null;
  runMatch(app, buildCareerMatch(app, profile, opponent, wingman, seed), {
    onGame(result) {
      if (result.quit || after) return;
      const recorded = recordGame(app, profileId, opponent.team.id, result);
      after = recorded.after;
      return recorded.lines;
    },
    onDone(result) {
      onAfter(
        after ?? {
          quit: true,
          won: false,
          score: [result.state.score[0], result.state.score[1]],
          opponentId: opponent.team.id,
          pointsAwarded: 0,
          unlocks: [],
          champion: false,
          complete: false,
        },
      );
    },
  });
}
