/** Regression: "angle is shown but repetitions are not counted" on real phones. */
import { describe, expect, it } from 'vitest';
import { generateSequence, NOISE_PRESETS } from '../../src/core/synthetic';
import { ExerciseEngine } from '../../src/core/engine/engine';

const run = (opts: { vis?: number; rest?: number; ex?: 'heel_slide' | 'knee_flexion_standing'; target?: number }) => {
  const ex = opts.ex ?? 'heel_slide';
  const seq = generateSequence({ exerciseId: ex, side: 'right', reps: 4, repSec: 2.5, holdSec: 0.5, rest: opts.rest, noiseModel: NOISE_PRESETS.mediapipe_full, seed: 3, leadInSec: 2 });
  if (opts.vis !== undefined) for (const f of seq.frames) for (const p of f.landmarks) p.visibility = Math.min(p.visibility ?? 1, opts.vis);
  const eng = new ExerciseEngine({ exerciseId: ex, side: 'right', targetAngle: opts.target });
  let shown = 0;
  seq.frames.forEach((f) => {
    const o = eng.process(f);
    if (o.reliable && o.angle !== null) shown++;
  });
  return { reps: eng.summary().repCount, shownRatio: shown / seq.frames.length };
};

describe('repetitions are counted whenever the angle is shown', () => {
  it('baseline: normal visibility', () => expect(run({}).reps).toBe(4));
  it('model visibility 0.35–0.5 (far leg, dim light): angle shown AND reps counted', () => {
    const r = run({ vis: 0.42 });
    expect(r.shownRatio).toBeGreaterThan(0.5);
    expect(r.reps).toBe(4);
  });
  it('patient rests with the knee slightly bent (e.g. 25° extension deficit after TKA)', () => {
    expect(run({ rest: 25, target: 90 }).reps).toBe(4);
  });
  it('standing knee flexion with a 20° resting angle', () => {
    expect(run({ ex: 'knee_flexion_standing', rest: 20, target: 90 }).reps).toBe(4);
  });
});
