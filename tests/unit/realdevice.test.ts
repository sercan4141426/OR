/**
 * Regressions for the real-device report "does not measure clearly, points trail the movement,
 * flexion not measured although fully visible" (V3 general check).
 */
import { describe, expect, it } from 'vitest';
import { generateSequence, NOISE_PRESETS } from '../../src/core/synthetic';
import { ExerciseEngine } from '../../src/core/engine/engine';
import { PoseStabilizer, DEFAULT_STABILIZER } from '../../src/core/tracking/stabilizer';
import { kneeFlexion } from '../../src/core/metrics';
import { OverlayPredictor, MAX_HORIZON_MS } from '../../src/ui/session/overlayPredictor';

describe('L/R identity: a swap whose start was missed must not lock the wrong labelling', () => {
  it('knee flexion at 10 fps (low-end phone) stays within 6° RMSE', () => {
    const seq = generateSequence({ exerciseId: 'knee_flexion_standing', side: 'right', reps: 4, repSec: 1.2, holdSec: 0.2, restSec: 0.6, noiseModel: NOISE_PRESETS.mediapipe_full, seed: 5, leadInSec: 2, fps: 10 });
    const st = new PoseStabilizer(DEFAULT_STABILIZER);
    let se = 0;
    seq.frames.forEach((f, i) => {
      const s = st.process(f);
      se += (kneeFlexion({ ...f, landmarks: seq.clean[i] }, 'right', 'image2d') - kneeFlexion(s, 'right', 'image2d')) ** 2;
    });
    expect(Math.sqrt(se / seq.frames.length)).toBeLessThan(6);
  });

  it('standing knee flexion with Lite-model noise counts exactly the performed repetitions', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const seq = generateSequence({ exerciseId: 'knee_flexion_standing', side: 'right', reps: 4, repSec: 1.8, holdSec: 0.3, noiseModel: NOISE_PRESETS.mediapipe_lite, seed, leadInSec: 2 });
      const eng = new ExerciseEngine({ exerciseId: 'knee_flexion_standing', side: 'right' });
      seq.frames.forEach((f) => eng.process(f));
      expect(eng.summary().repCount).toBe(4);
    }
  });
});

describe('planted feet are judged in the camera frame', () => {
  for (const ex of ['mini_squat', 'sit_to_stand'] as const) {
    it(`${ex}: correct repetitions are not flagged as "stable limb moved"`, () => {
      let bad = 0;
      for (let seed = 1; seed <= 4; seed++) {
        const seq = generateSequence({ exerciseId: ex, side: 'right', reps: 4, repSec: 2, holdSec: 0.5, noiseModel: NOISE_PRESETS.mediapipe_full, seed, leadInSec: 2 });
        const eng = new ExerciseEngine({ exerciseId: ex, side: 'right' });
        seq.frames.forEach((f) => eng.process(f));
        bad += eng.summary().stableLimbViolations;
      }
      expect(bad).toBeLessThanOrEqual(1);
    });
  }

  it('straight leg raise with Lite noise: leakage into the other leg is tolerated', () => {
    let bad = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const seq = generateSequence({ exerciseId: 'straight_leg_raise', side: 'right', reps: 4, repSec: 2, holdSec: 0.5, noiseModel: NOISE_PRESETS.mediapipe_lite, seed, leadInSec: 2 });
      const eng = new ExerciseEngine({ exerciseId: 'straight_leg_raise', side: 'right' });
      seq.frames.forEach((f) => eng.process(f));
      bad += eng.summary().stableLimbViolations;
    }
    expect(bad).toBeLessThanOrEqual(2);
  });
});

describe('far-side hint', () => {
  const run = (cameraSide: 'left' | 'right') => {
    const seq = generateSequence({ exerciseId: 'knee_flexion_standing', side: 'right', cameraSide, reps: 2, noiseModel: NOISE_PRESETS.mediapipe_full, seed: 3, leadInSec: 2 });
    const eng = new ExerciseEngine({ exerciseId: 'knee_flexion_standing', side: 'right' });
    let hinted = 0;
    seq.frames.forEach((f) => {
      if (eng.process(f).hint === 'far_side') hinted++;
    });
    return hinted / seq.frames.length;
  };
  it('is raised when the measured leg is turned away from the camera', () => expect(run('left')).toBeGreaterThan(0.5));
  it('is not raised when the measured leg faces the camera', () => expect(run('right')).toBe(0));
});

describe('overlay latency compensation (display only)', () => {
  const pts = (x: number) => Array.from({ length: 33 }, (_, i) => ({ x: i === 25 ? x : 0.5, y: 0.5, z: 0, visibility: 1 }));
  const moving = Array.from({ length: 33 }, (_, i) => i === 25);
  it('extrapolates moving points toward "now" and leaves still points alone', () => {
    const p = new OverlayPredictor();
    p.update({ t: 0, landmarks: pts(0.4), moving });
    p.update({ t: 100, landmarks: pts(0.5), moving }); // 1 unit/s
    const q = p.predict(150)!;
    expect(q[25].x).toBeGreaterThan(0.52);
    expect(q[25].x).toBeLessThan(0.56);
    expect(q[0].x).toBe(0.5);
  });
  it('never extrapolates further than the horizon cap', () => {
    const p = new OverlayPredictor();
    p.update({ t: 0, landmarks: pts(0.4), moving });
    p.update({ t: 100, landmarks: pts(0.5), moving });
    const q = p.predict(100 + 10 * MAX_HORIZON_MS)!;
    expect(q[25].x).toBeLessThanOrEqual(0.5 + (0.6 * 1 * MAX_HORIZON_MS) / 1000 + 1e-9);
  });
});
