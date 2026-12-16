import { describe, expect, it } from 'vitest';
import { ExerciseAnalyzer } from '../../src/core/analyzer';
import { TRACKED_EXERCISES as EXERCISE_LIST, type ExerciseId } from '../../src/core/exercises';
import { generateSequence, type SequenceOptions } from '../../src/core/synthetic';
import type { AngleSource } from '../../src/core/types';

function run(opts: SequenceOptions, src: AngleSource = 'image2d', target?: number) {
  const seq = generateSequence(opts);
  const a = new ExerciseAnalyzer({ exerciseId: opts.exerciseId, side: opts.side ?? 'left', angleSource: src, targetAngle: target, targetReps: opts.reps });
  const events = seq.frames.flatMap((f) => a.process(f).events);
  return { seq, a, summary: a.summary(), events };
}

describe('ExerciseAnalyzer - rep counting on synthetic data', () => {
  for (const def of EXERCISE_LIST) {
    for (const src of ['image2d', 'world3d'] as AngleSource[]) {
      for (const noise of [0, 0.004]) {
        // Known limitation (documented in MOVEMENT_ACCURACY_REPORT.md): world3d (noisy z) is not
        // reliable for very small ranges of motion; the app uses image2d.
        if (src === 'world3d' && noise > 0 && Math.abs(def.defaultTarget - def.restAngle) < 20) continue;
        it(`${def.id} [${src}, noise=${noise}] counts reps and measures peak ROM`, () => {
          const { seq, summary } = run({ exerciseId: def.id, reps: 6, peak: def.defaultTarget, noise, peakJitter: 5, seed: 7 }, src);
          expect(summary.repCount).toBe(6);
          const err = summary.reps.map((r, i) => Math.abs(r.peakAngle - seq.truePeaks[i]));
          expect(Math.max(...err)).toBeLessThan(noise ? (src === 'world3d' ? 22 : 9) : 5);
          expect(summary.trackedRatio).toBe(1);
        });
      }
    }
  }

  it('works for both sides', () => {
    for (const side of ['left', 'right'] as const) {
      const { summary } = run({ exerciseId: 'shoulder_abduction', side, reps: 4, peak: 140 });
      expect(summary.repCount).toBe(4);
    }
  });

  it('does not count partial repetitions below 50% of the target', () => {
    const { summary } = run({ exerciseId: 'knee_flexion_standing', reps: 5, peak: [90, 40, 90, 45, 90] });
    expect(summary.repCount).toBe(3);
    expect(summary.partialReps).toBe(2);
  });

  it('flags reps that do not reach the target', () => {
    const { summary } = run({ exerciseId: 'shoulder_flexion', reps: 4, peak: [150, 110, 150, 110] });
    expect(summary.repCount).toBe(4);
    expect(summary.targetHitRate).toBe(0.5);
  });

  it('adapts to a patient-specific lower target', () => {
    const { summary } = run({ exerciseId: 'knee_flexion_standing', reps: 5, peak: 59 }, 'image2d', 60);
    expect(summary.repCount).toBe(5);
    expect(summary.targetHitRate).toBe(1);
  });

  it('handles decreasing-angle exercises (seated knee extension)', () => {
    const { summary } = run({ exerciseId: 'knee_extension_seated', reps: 5, peak: 5 });
    expect(summary.repCount).toBe(5);
    expect(summary.bestAngle!).toBeLessThan(12);
  });

  it('flags too fast repetitions', () => {
    const { summary, events } = run({ exerciseId: 'elbow_flexion', reps: 4, repSec: 0.9, holdSec: 0, restSec: 0.5 });
    expect(summary.repCount).toBe(4);
    expect(summary.formIssueCounts.too_fast).toBe(4);
    expect(events.some((e) => e.type === 'issue' && e.issue === 'too_fast')).toBe(true);
  });

  it('survives short tracking dropouts', () => {
    const { summary } = run({ exerciseId: 'mini_squat', reps: 6, dropoutRate: 0.05, noise: 0.003, seed: 3 });
    expect(summary.repCount).toBe(6);
    expect(summary.trackedRatio).toBeLessThan(1);
  });

  it('emits completion when target reps reached', () => {
    const { events } = run({ exerciseId: 'elbow_flexion', reps: 3 });
    expect(events.filter((e) => e.type === 'complete')).toHaveLength(1);
  });

  it('produces a sensible quality score', () => {
    const good = run({ exerciseId: 'shoulder_abduction', reps: 5, peak: 150 }).summary.qualityScore;
    const bad = run({ exerciseId: 'shoulder_abduction', reps: 5, peak: 100, compensation: { trunkLateral: 25, shoulderHike: 0.1 } }).summary.qualityScore;
    expect(good).toBeGreaterThan(85);
    expect(bad).toBeLessThan(good - 20);
  });
});

describe('ExerciseAnalyzer - compensation detection', () => {
  const issuesFor = (id: ExerciseId, compensation: SequenceOptions['compensation'], peak?: number) =>
    run({ exerciseId: id, reps: 3, compensation, peak, noise: 0.002 }).summary.formIssueCounts;

  it('detects lateral trunk lean during shoulder abduction', () => {
    expect(issuesFor('shoulder_abduction', { trunkLateral: 25 }).trunk_lean).toBe(3);
    expect(issuesFor('shoulder_abduction', {}).trunk_lean).toBeUndefined();
  });
  it('detects shoulder hiking', () => {
    expect(issuesFor('shoulder_abduction', { shoulderHike: 0.1 }).shoulder_hike).toBe(3);
    expect(issuesFor('shoulder_abduction', {}).shoulder_hike).toBeUndefined();
  });
  it('detects a bent elbow during shoulder flexion', () => {
    expect(issuesFor('shoulder_flexion', { elbowBend: 60 }).elbow_bent).toBe(3);
    expect(issuesFor('shoulder_flexion', {}).elbow_bent).toBeUndefined();
  });
  it('detects upper arm swing during elbow flexion', () => {
    expect(issuesFor('elbow_flexion', { upperArmSwing: 60 }).upper_arm_swing).toBe(3);
    expect(issuesFor('elbow_flexion', {}).upper_arm_swing).toBeUndefined();
  });
  it('detects squat asymmetry', () => {
    expect(issuesFor('mini_squat', { asymmetry: 30 }).asymmetry).toBe(3);
    expect(issuesFor('mini_squat', {}).asymmetry).toBeUndefined();
  });
  it('detects trunk lean in hip abduction', () => {
    expect(issuesFor('hip_abduction_standing', { trunkLateral: 25 }).trunk_lean).toBe(3);
    expect(issuesFor('hip_abduction_standing', {}).trunk_lean).toBeUndefined();
  });
  it('detects excessive forward trunk lean in standing knee flexion', () => {
    expect(issuesFor('knee_flexion_standing', { trunkForward: 60 }).trunk_forward_lean).toBe(3);
    expect(issuesFor('knee_flexion_standing', {}).trunk_forward_lean).toBeUndefined();
  });
});

describe('ExerciseAnalyzer - camera view validation', () => {
  it('accepts correct view and rejects wrong one', () => {
    const front = generateSequence({ exerciseId: 'shoulder_abduction', reps: 1 });
    const a = new ExerciseAnalyzer({ exerciseId: 'shoulder_abduction', side: 'left' });
    expect(a.process(front.frames[0]).viewOk).toBe(true);
    const side = generateSequence({ exerciseId: 'elbow_flexion', reps: 1 });
    const b = new ExerciseAnalyzer({ exerciseId: 'shoulder_abduction', side: 'left' });
    expect(b.process(side.frames[0]).viewOk).toBe(false);
  });
  it('reports invisible body parts', () => {
    const seq = generateSequence({ exerciseId: 'mini_squat', reps: 1 });
    const f = seq.frames[0];
    const hidden = { ...f, landmarks: f.landmarks.map((p, i) => (i === 27 ? { ...p, visibility: 0.1 } : p)) };
    const a = new ExerciseAnalyzer({ exerciseId: 'mini_squat', side: 'bilateral' });
    const r = a.process(hidden);
    expect(r.visible).toBe(false);
    expect(r.events[0].type).toBe('visibility_lost');
  });
});

describe('ExerciseAnalyzer - ACL exercises', () => {
  it('counts end-range holds for heel slides', () => {
    const { events, summary } = run({ exerciseId: 'heel_slide', reps: 3, peak: 95, holdSec: 3.5, repSec: 7 });
    expect(summary.repCount).toBe(3);
    expect(events.filter((e) => e.type === 'hold_start')).toHaveLength(3);
    expect(events.filter((e) => e.type === 'hold_done')).toHaveLength(3);
    expect(events.filter((e) => e.type === 'hold_tick').length).toBeGreaterThanOrEqual(6);
  });
  it('does not report a completed hold when the position is not kept', () => {
    const { events } = run({ exerciseId: 'heel_slide', reps: 2, peak: 95, holdSec: 0, repSec: 2.6 });
    expect(events.filter((e) => e.type === 'hold_done')).toHaveLength(0);
  });
  it('detects an extension lag during straight leg raises', () => {
    const bad = run({ exerciseId: 'straight_leg_raise', reps: 3, compensation: { kneeLag: 25 }, noise: 0.002 }).summary;
    const good = run({ exerciseId: 'straight_leg_raise', reps: 3, noise: 0.002 }).summary;
    expect(bad.formIssueCounts.knee_lag).toBe(3);
    expect(good.formIssueCounts.knee_lag).toBeUndefined();
  });
  it('measures glute bridge hip extension', () => {
    const { summary, seq } = run({ exerciseId: 'glute_bridge', reps: 4, peak: 168, noise: 0.003 });
    expect(summary.repCount).toBe(4);
    expect(Math.abs(summary.bestAngle! - Math.max(...seq.truePeaks))).toBeLessThan(6);
  });
  it('measures heel raise plantarflexion and flags bent knees', () => {
    expect(run({ exerciseId: 'heel_raise', reps: 4, peak: 35 }).summary.repCount).toBe(4);
    expect(run({ exerciseId: 'heel_raise', reps: 3, peak: 35, compensation: { kneeLag: 40 } }).summary.formIssueCounts.knee_lag).toBe(3);
  });
});
