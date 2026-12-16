import { describe, expect, it } from 'vitest';
import { buildWorldPose, generateSequence, neutralPose, neutralFrame } from '../../src/core/synthetic';
import { TRACKED_EXERCISES as EXERCISE_LIST, getExercise } from '../../src/core/exercises';
import { frontalityRatio } from '../../src/core/metrics';

describe('synthetic skeleton', () => {
  it('produces 33 landmarks with plausible anatomy', () => {
    const w = buildWorldPose(neutralPose());
    expect(w).toHaveLength(33);
    // feet below hips, head above shoulders (y down)
    expect(w[27][1]).toBeGreaterThan(0.8);
    expect(w[0][1]).toBeLessThan(w[11][1]);
  });
  it('front and side views differ in frontality', () => {
    expect(frontalityRatio(neutralFrame('front'))).toBeGreaterThan(0.6);
    expect(frontalityRatio(neutralFrame('side'))).toBeLessThan(0.1);
  });
  for (const def of EXERCISE_LIST) {
    it(`ground-truth metric follows the commanded angle for ${def.id}`, () => {
      const seq = generateSequence({ exerciseId: def.id, reps: 2, peak: def.defaultTarget });
      for (let i = 0; i < 2; i++) {
        // the 3D metric should equal the commanded joint angle within anatomical offsets
        expect(Math.abs(seq.truePeaks[i] - seq.commandedPeaks[i])).toBeLessThan(8);
      }
      expect(seq.frames.every((f) => f.landmarks.length === 33)).toBe(true);
      expect(getExercise(def.id).measure(seq.frames[0], 'left', 'world3d')).toBeCloseTo(seq.trueAngles[0], 0);
    });
  }
});
