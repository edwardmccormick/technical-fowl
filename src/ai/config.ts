import type { Difficulty } from '../shared/types';

type Range = readonly [atStrength0: number, atStrength1: number];

export const AI_CONFIG = {
  strengthByDifficulty: { rookie: 0.08, pro: 0.42, allstar: 0.72, legend: 1 } as Record<Difficulty, number>,

  comeback: { enabled: false, deficit: 10, strengthBonus: 0.12 },

  /** Each pair is interpolated by strength. */
  skill: {
    /** Age in ticks of what the AI sees of its opponents. */
    reactTicks: [22, 4],
    /** Share of the reaction delay that the AI removes by extrapolating movement. */
    anticipation: [0.1, 0.85],
    thinkTicks: [30, 9],
    /** Standard deviation of the release error in ticks. */
    timingError: [9, 1.8],
    /** Standard deviation of the noise on each option value, in points. */
    readNoise: [0.45, 0.05],
    stickEffort: [0.84, 1],
    /** Points subtracted from the value of a drive. */
    driveDoubt: [0.55, 0.03],
    guardGap: [4.6, 3],
    guardError: [2.6, 0.3],
    /** On-ball swipes per second while the ball is in reach. */
    swipeRate: [0.22, 0.5],
    /** Shoves per second on a ball handler who threatens the rim. */
    shoveRate: [0.5, 1.5],
    blockTry: [0.8, 0.72],
    interceptTry: [0.08, 0.5],
    oopRead: [0.45, 0.85],
    oopRate: [0.2, 0.24],
    trailTry: [0.06, 0.16],
    spinRate: [0.1, 1.1],
    fakeTry: [0.03, 0.14],
    fakeDiscipline: [0.25, 0.85],
    help: [0.2, 1],
    turboDefense: [0.3, 1],
    reboundRead: [0.35, 1],
  } satisfies Record<string, Range>,

  offense: {
    holdValue: 1.12,
    holdFloor: 0.05,
    patienceSeconds: 7,
    panicSeconds: 1.3,
    driveBase: 1.58,
    drivePerDunking: 0.02,
    drivePerSpeed: 0.035,
    drivePerFoot: 0.012,
    laneWidth: 5.5,
    lanePenalty: 0.62,
    driveCommit: 0.18,
    driveMaxTicks: 170,
    dunkValue: 1.65,
    dunkBlockRisk: 0.55,
    passFriction: 0.16,
    passBiasValue: 0.3,
    passRiskCost: 1.5,
    minHoldBeforePass: 28,
    troubleRadius: 4,
    troublePassBonus: 0.15,
    heroValue: 0.35,
    heroClockSeconds: 6,
    clutchSeconds: 30,
    clutchMargin: 5,
    /** Share of drives that end in a layup or hook: grows with shooting, shrinks with dunking. */
    softPerDunking: 0.12,
    softPerShooting: 0.06,
    softBase: 0.5,
    softMin: 0.05,
    hookMinValue: 0.7,
    hookDefenderDist: 6.5,
    maxShotDist: 27,
    /** A defender inside this radius closes out before the release. */
    closeoutRadius: 7,
    closeoutCost: 0.4,
    /** The estimate runs high because the AI picks the shot that looks best. */
    jumperRealism: 0.9,
    turboStart: 0.32,
    turboStop: 0.05,
    avoidRadius: 9,
    avoidWeight: 1.15,
    elbowRate: 0.35,
    callDelayTicks: 8,
    callMaxRisk: 0.3,
    callForceTicks: 26,
    inboundTicks: [14, 60] as readonly [number, number],
    inboundOpenRadius: 4.5,
  },

  offBall: {
    spotTicks: [100, 210] as readonly [number, number],
    minMateDist: 17,
    /** Beyond this distance of the ball from the rim, the teammate runs the far lane ahead of the ball. */
    transitionDist: 42,
    transitionLead: 14,
    transitionLaneY: 9,
    cutRate: 0.6,
    cutTicks: 75,
    oopMinDist: 6,
    oopMaxDist: 25.6,
    oopMateMaxDist: 42,
    oopCooldownTicks: 300,
    oopHumanRateMult: 2.4,
    oopHumanCooldownTicks: 150,
    oopMinTurbo: 0.18,
    oopClearRadius: 2.6,
    crashBase: 0.45,
    crashPerRebounding: 0.03,
    retreatDist: 34,
  },

  defense: {
    switchMargin: 5,
    shooterGapPerPoint: 0.6,
    farGapPerFoot: 0.14,
    offBallGap: 5,
    sagShare: 0.6,
    sagPerShooting: 0.3,
    sagMax: 2,
    beatenMargin: 1,
    leadSeconds: 0.32,
    swipeReach: 3.6,
    shoveReach: 4.1,
    shoveTurboMin: 0.14,
    rimThreatMargin: 5,
    openFloorShoveMult: 0.3,
    offBallShoveRate: 0.32,
    aggressionBase: 0.45,
    aggressionScale: 1.4,
    contestDist: 6,
    dunkLeadTicks: 14,
    dunkContestDist: 5,
    passLaneReach: 5.5,
    passSwipeDist: 4,
    pressDist: 30,
  },

  rebound: { lookaheadTicks: 26, minCatchTicks: 6, jumpSlack: 0.4, positionDist: 5 },
};

export type SkillKey = keyof typeof AI_CONFIG.skill;
export type Skill = Record<SkillKey, number>;

export function skillAt(strength: number): Skill {
  const s = Math.max(0, Math.min(1, strength));
  const entries = Object.entries(AI_CONFIG.skill).map(([key, [lo, hi]]) => [key, lo + (hi - lo) * s]);
  return Object.fromEntries(entries) as Skill;
}
