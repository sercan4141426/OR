/**
 * Voice-guided (timer based) exercise plan: a flat list of steps the UI plays with
 * speech and a countdown. Pure and deterministic so it can be unit tested.
 */
import type { ExerciseDef } from './exercises';
import type { SessionSummary } from './analyzer';
import type { SideSetting } from './types';

export type GuidedStepKind = 'prepare' | 'hold' | 'rest' | 'set_rest' | 'done';

export interface GuidedStep {
  kind: GuidedStepKind;
  durationSec: number;
  set: number;
  rep: number;
  /** Sentence spoken at the start of the step. */
  say: string;
  /** Speak the remaining seconds during the step (countdown). */
  countdown: boolean;
}

export function buildGuidedPlan(def: ExerciseDef, reps: number, sets: number, setRestSec = 30, holdOverride?: number): GuidedStep[] {
  const base = def.guided;
  if (!base) throw new Error(`${def.id} sesli rehberli bir egzersiz değil`);
  // the doctor's prescribed hold/duration wins over the exercise default
  const g = holdOverride && holdOverride > 0 ? { ...base, holdSec: holdOverride } : base;
  const steps: GuidedStep[] = [
    { kind: 'prepare', durationSec: 5, set: 1, rep: 0, say: `${def.shortName}. Başlangıç pozisyonunu alın. ${sets > 1 ? `${sets} set, her sette ` : ''}${reps} tekrar yapacağız.`, countdown: false },
  ];
  for (let s = 1; s <= sets; s++) {
    for (let r = 1; r <= reps; r++) {
      steps.push({ kind: 'hold', durationSec: g.holdSec, set: s, rep: r, say: `${r}. ${g.cue}`, countdown: g.holdSec >= 3 && g.holdSec <= 10 });
      const last = r === reps;
      if (!last) steps.push({ kind: 'rest', durationSec: g.restSec, set: s, rep: r, say: g.release, countdown: false });
    }
    if (s < sets) steps.push({ kind: 'set_rest', durationSec: setRestSec, set: s, rep: reps, say: `${g.release}. ${s}. set bitti. ${setRestSec} saniye dinlenin.`, countdown: false });
  }
  steps.push({ kind: 'done', durationSec: 0, set: sets, rep: reps, say: `${g.release}. Tebrikler, egzersizi tamamladınız.`, countdown: false });
  return steps;
}

export function planDurationSec(steps: GuidedStep[]): number {
  return steps.reduce((a, s) => a + s.durationSec, 0);
}

/** Session summary compatible with tracked sessions (no angle data). */
export function guidedSummary(def: ExerciseDef, side: SideSetting, completedReps: number, targetReps: number, durationSec: number): SessionSummary {
  const completion = Math.min(1, completedReps / Math.max(1, targetReps));
  return {
    exerciseId: def.id,
    side,
    angleSource: 'image2d',
    targetAngle: 0,
    targetReps,
    durationSec: Math.round(durationSec),
    repCount: completedReps,
    partialReps: 0,
    reps: [],
    bestAngle: null,
    meanPeakAngle: null,
    targetHitRate: completion,
    formIssueCounts: {},
    meanRepDurationSec: def.guided ? def.guided.holdSec : null,
    trackedRatio: 0,
    qualityScore: Math.round(completion * 100),
    timeline: [],
    minAngle: null,
    maxAngle: null,
    mode: 'guided',
  };
}
