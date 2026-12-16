/**
 * Mandatory scenario tests (TEST 01-18, synthetic). Synthetic success is NOT proof of accuracy
 * on real people; physical tests are listed in MOVEMENT_ACCURACY_REPORT.md.
 */
import { describe, expect, it } from 'vitest';
import { ExerciseEngine, type EngineFrame } from '../../src/core/engine/engine';
import { generateSequence, NOISE_PRESETS, type SequenceOptions } from '../../src/core/synthetic';
import { FeedbackScheduler } from '../../src/core/engine/feedback';
import { LM } from '../../src/core/landmarks';
import type { Side } from '../../src/core/types';

const FULL = NOISE_PRESETS.mediapipe_full;
const LITE = NOISE_PRESETS.mediapipe_lite;

function runEngine(o: SequenceOptions, extra: Partial<ConstructorParameters<typeof ExerciseEngine>[0]> = {}) {
  const seq = generateSequence({ leadInSec: 2.5, ...o });
  const eng = new ExerciseEngine({ exerciseId: o.exerciseId, side: o.side ?? 'left', targetReps: o.reps, ...extra });
  eng.calibrate(seq.frames[0].t, 1500);
  const out: EngineFrame[] = seq.frames.map((f) => eng.process(f));
  return { seq, eng, out, summary: eng.summary() };
}

const footOf = (s: Side) => (s === 'left' ? [LM.LEFT_ANKLE, LM.LEFT_HEEL, LM.LEFT_FOOT_INDEX] : [LM.RIGHT_ANKLE, LM.RIGHT_HEEL, LM.RIGHT_FOOT_INDEX]);
const other = (s: Side): Side => (s === 'left' ? 'right' : 'left');

/** fraction of frames (after warm-up) in which any point of `pts` is classified as moving */
function movingRate(out: EngineFrame[], pts: number[], from = 75) {
  const fr = out.slice(from).filter((f) => f.stab);
  return fr.filter((f) => pts.some((i) => f.stab!.tracks[i]?.state === 'moving')).length / fr.length;
}

describe('TEST 01 / 18 – patient completely still', () => {
  it('counts no repetitions and keeps landmarks still (lite-like noise)', () => {
    const { out, summary } = runEngine({ exerciseId: 'heel_slide', reps: 0, leadInSec: 12, noiseModel: LITE, seed: 11 });
    expect(summary.repCount).toBe(0);
    const legs = [25, 26, 27, 28, 29, 30, 31, 32];
    expect(movingRate(out, legs.slice(0, 1))).toBeLessThan(0.05);
    expect(movingRate(out, legs)).toBeLessThan(0.15);
  });
  it('counts no repetitions with hard noise, spikes and swaps', () => {
    for (const ex of ['heel_slide', 'straight_leg_raise', 'knee_flexion_standing', 'mini_squat'] as const) {
      const { summary } = runEngine({ exerciseId: ex, reps: 0, leadInSec: 12, noiseModel: NOISE_PRESETS.hard, seed: 5 });
      expect(summary.repCount).toBe(0);
    }
  });
});

for (const [test, ex, side] of [
  ['TEST 02', 'knee_flexion_standing', 'right'],
  ['TEST 03', 'knee_flexion_standing', 'left'],
  ['TEST 04', 'heel_slide', 'right'],
  ['TEST 05', 'heel_slide', 'left'],
] as const) {
  describe(`${test} – ${side} leg moves (${ex}), contralateral leg still`, () => {
    it('detects motion only on the moving leg and counts reps', () => {
      const { out, summary, seq } = runEngine({ exerciseId: ex, side, reps: 4, noiseModel: FULL, seed: 21, repSec: 4 });
      expect(summary.repCount).toBe(4);
      expect(summary.stableLimbViolations).toBe(0);
      expect(summary.faultyReps).toBe(0);
      // still leg: rarely classified as moving even though the noise model leaks motion into it
      expect(movingRate(out, footOf(other(side)))).toBeLessThan(0.08);
      // moving leg: detected while it truly moves
      const ankle = side === 'left' ? LM.LEFT_ANKLE : LM.RIGHT_ANKLE;
      const trulyMoving = seq.clean.map((c, i) => i > 0 && Math.hypot(c[ankle].x - seq.clean[i - 1][ankle].x, c[ankle].y - seq.clean[i - 1][ankle].y) > 0.002);
      const idx = trulyMoving.map((m, i) => (m ? i : -1)).filter((i) => i > 75);
      const det = idx.filter((i) => out[i].stab?.tracks[ankle].state === 'moving').length / idx.length;
      expect(det).toBeGreaterThan(0.7);
    });
  });
}

describe('TEST 06 – seated knee extension (long arc quad)', () => {
  it('counts reps with realistic noise', () => {
    expect(runEngine({ exerciseId: 'knee_extension_seated', side: 'right', reps: 5, noiseModel: FULL, seed: 3 }).summary.repCount).toBe(5);
  });
});

describe('TEST 07 – lying straight leg raise', () => {
  it('counts reps, contralateral foot stays still', () => {
    const r = runEngine({ exerciseId: 'straight_leg_raise', side: 'right', reps: 5, noiseModel: FULL, seed: 4 });
    expect(r.summary.repCount).toBe(5);
    expect(r.summary.faultyReps).toBe(0);
  });
  it('marks reps with a bent knee as faulty', () => {
    const r = runEngine({ exerciseId: 'straight_leg_raise', side: 'right', reps: 4, noiseModel: FULL, seed: 4, compensation: { kneeLag: 25 } });
    expect(r.summary.faultyReps).toBe(4);
    expect(r.summary.correctReps).toBe(0);
  });
});

describe('TEST 08 / 09 – partial frame exit and short invisibility', () => {
  it('pauses measurement while the leg is out of frame and does not invent reps', () => {
    const occl = { from: 140, to: 190, indices: [LM.RIGHT_KNEE, LM.RIGHT_ANKLE, LM.RIGHT_HEEL, LM.RIGHT_FOOT_INDEX] };
    const r = runEngine({ exerciseId: 'heel_slide', side: 'right', reps: 4, noiseModel: FULL, seed: 8, occlusion: occl, repSec: 4 });
    const during = r.out.slice(occl.from + 1, occl.to);
    expect(during.every((f) => f.state === 'unreliable')).toBe(true);
    expect(during.every((f) => f.angle === null)).toBe(true);
    expect(r.summary.repCount).toBeLessThanOrEqual(4);
    expect(r.summary.repCount).toBeGreaterThanOrEqual(3);
  });
  it('survives short dropouts', () => {
    expect(runEngine({ exerciseId: 'heel_slide', side: 'left', reps: 5, noiseModel: FULL, dropoutRate: 0.05, seed: 9 }).summary.repCount).toBe(5);
  });
});

describe('TEST 10 – camera moves', () => {
  it('detects camera motion and does not count reps while still', () => {
    const r = runEngine({ exerciseId: 'knee_flexion_standing', side: 'right', reps: 0, leadInSec: 8, noiseModel: FULL, cameraShake: 0.03, seed: 2 });
    expect(r.summary.repCount).toBe(0);
    expect(r.out.some((f) => f.reason === 'camera_motion')).toBe(true);
  });
});

describe('TEST 12 – mirrored image', () => {
  it('warns that left/right may be swapped on a mirrored front view', () => {
    const r = runEngine({ exerciseId: 'hip_abduction_standing', side: 'right', reps: 2, noiseModel: FULL, mirrored: true, seed: 1 });
    expect(r.out.some((f) => f.feedback.some((m) => m.key === 'mirror'))).toBe(true);
    const ok = runEngine({ exerciseId: 'hip_abduction_standing', side: 'right', reps: 2, noiseModel: FULL, seed: 1 });
    expect(ok.out.some((f) => f.feedback.some((m) => m.key === 'mirror'))).toBe(false);
  });
});

describe('TEST 13 – phone rotated (aspect ratio change)', () => {
  it('restarts tracking cleanly and keeps counting', () => {
    const land = generateSequence({ exerciseId: 'heel_slide', side: 'right', reps: 3, noiseModel: FULL, seed: 6, leadInSec: 2.5, aspect: 4 / 3 });
    const tEnd = land.frames[land.frames.length - 1].t;
    const port = generateSequence({ exerciseId: 'heel_slide', side: 'right', reps: 3, noiseModel: FULL, seed: 7, leadInSec: 2.5, aspect: 3 / 4, pxPerMeter: 0.3, startT: tEnd + 33 });
    const eng = new ExerciseEngine({ exerciseId: 'heel_slide', side: 'right' });
    [...land.frames, ...port.frames].forEach((f) => eng.process(f));
    expect(eng.summary().repCount).toBeGreaterThanOrEqual(5);
    expect(eng.summary().repCount).toBeLessThanOrEqual(6);
  });
});

describe('TEST 14 – left/right legs overlap and identities swap', () => {
  it('stabilised output confuses legs less often than the raw estimate', () => {
    const seq = generateSequence({ exerciseId: 'heel_slide', side: 'right', reps: 4, noiseModel: { ...FULL, swapProb: 0.03, swapFrames: 3 }, seed: 14, leadInSec: 2 });
    const eng = new ExerciseEngine({ exerciseId: 'heel_slide', side: 'right' });
    let rawConf = 0;
    let outConf = 0;
    seq.frames.forEach((f, i) => {
      const o = eng.process(f);
      const c = seq.clean[i];
      // only frames where the two ankles are clearly apart (overlap makes identity meaningless)
      if (Math.hypot(c[27].x - c[28].x, c[27].y - c[28].y) < 0.05) return;
      const conf = (p: { x: number; y: number }[]) => Math.hypot(p[27].x - c[28].x, p[27].y - c[28].y) < Math.hypot(p[27].x - c[27].x, p[27].y - c[27].y);
      if (conf(f.landmarks)) rawConf++;
      if (o.stab && conf(o.stab.landmarks)) outConf++;
    });
    expect(seq.swapFrames.length).toBeGreaterThan(5);
    expect(outConf).toBeLessThan(rawConf * 0.5);
  });
});

describe('TEST 15 – wrong movement (stable leg also moves)', () => {
  it('marks repetitions faulty when the contralateral leg moves', () => {
    const r = runEngine({ exerciseId: 'heel_slide', side: 'right', reps: 4, noiseModel: FULL, seed: 15, compensation: { contraKnee: 45 }, repSec: 4 });
    expect(r.summary.stableLimbViolations).toBeGreaterThanOrEqual(3);
    expect(r.summary.faultyReps).toBeGreaterThanOrEqual(3);
  });
});

describe('TEST 16 / 17 – partial and fast repetitions', () => {
  it('does not count reps abandoned half way', () => {
    const r = runEngine({ exerciseId: 'heel_slide', side: 'right', reps: 4, peak: [90, 40, 90, 40], noiseModel: FULL, seed: 16 });
    expect(r.summary.repCount).toBe(2);
  });
  it('flags fast repetitions', () => {
    const r = runEngine({ exerciseId: 'knee_flexion_standing', side: 'right', reps: 4, repSec: 1, holdSec: 0, restSec: 0.6, noiseModel: FULL, seed: 17 });
    expect(r.summary.repCount).toBe(4);
    expect(r.summary.formIssueCounts.too_fast).toBe(4);
  });
});

describe('start position validation', () => {
  it('does not count movement that starts before the start position was confirmed', () => {
    const r = runEngine({ exerciseId: 'heel_slide', side: 'right', reps: 3, leadInSec: 0, noiseModel: FULL, seed: 30 });
    expect(r.summary.repCount).toBeLessThanOrEqual(2);
    expect(r.out[0].state).toBe('preparing');
  });
});

describe('FeedbackScheduler', () => {
  it('prioritises and does not repeat messages every frame', () => {
    const fb = new FeedbackScheduler({ repeatMs: 5000, gapMs: 1000, visibleMs: 2000 });
    const spoken: string[] = [];
    for (let t = 0; t < 10000; t += 33) {
      fb.offer('a', 'düzeltme', 'correction', t);
      if (t > 2000 && t < 2500) fb.offer('b', 'güvenilir değil', 'reliability', t);
      const m = fb.next(t);
      if (m) spoken.push(`${Math.round(t / 100) / 10}:${m.key}`);
    }
    expect(spoken[0]).toBe('0:a');
    expect(spoken.filter((s) => s.endsWith(':a')).length).toBeLessThanOrEqual(2);
    expect(spoken.some((s) => s.endsWith(':b'))).toBe(true);
  });
});
