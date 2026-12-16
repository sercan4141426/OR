/**
 * v1 (raw landmarks + angle One Euro, as in the deployed demo) vs v2 (stabilizer + exercise
 * engine) on synthetic sequences with the MediaPipe-like noise model and on real recordings.
 * Writes test-results/compare.json. Usage: npx vite-node scripts/compare-v1-v2.ts
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { ExerciseAnalyzer } from '../src/core/analyzer';
import { ExerciseEngine } from '../src/core/engine/engine';
import { PoseStabilizer, DEFAULT_STABILIZER } from '../src/core/tracking/stabilizer';
import { generateSequence, NOISE_PRESETS, type NoiseModel } from '../src/core/synthetic';
import type { ExerciseId } from '../src/core/exercises';
import type { PoseFrame, Side } from '../src/core/types';

const LOWER = [23, 24, 25, 26, 27, 28, 29, 30, 31, 32];
const SEEDS = [1, 2, 3, 4, 5];
const mean = (a: number[]) => (a.length ? a.reduce((p, q) => p + q, 0) / a.length : NaN);
const torso = (l: PoseFrame['landmarks'], a: number) => Math.hypot(((l[11].x + l[12].x) / 2 - (l[23].x + l[24].x) / 2) * a, (l[11].y + l[12].y) / 2 - (l[23].y + l[24].y) / 2);
const std = (v: number[]) => { const m = mean(v); return Math.sqrt(mean(v.map((x) => (x - m) ** 2))); };

function jitterOf(frames: PoseFrame['landmarks'][], a: number) {
  const T = mean(frames.map((f) => torso(f, a)));
  return Math.sqrt(mean(LOWER.map((i) => std(frames.map((f) => f[i].x * a)) ** 2 + std(frames.map((f) => f[i].y)) ** 2))) / T;
}

const out: Record<string, unknown> = {};

// 1) static jitter + angle variability + false reps (TEST 01/18)
for (const [name, nm] of [['full', NOISE_PRESETS.mediapipe_full], ['lite', NOISE_PRESETS.mediapipe_lite], ['hard', NOISE_PRESETS.hard]] as [string, NoiseModel][]) {
  const r = { v1Jitter: [] as number[], v2Jitter: [] as number[], v1AngleStd: [] as number[], v2AngleStd: [] as number[], v1FalseReps: 0, v2FalseReps: 0, v1FalseMove: [] as number[], v2FalseMove: [] as number[] };
  for (const seed of SEEDS) for (const ex of ['heel_slide', 'knee_flexion_standing', 'straight_leg_raise'] as ExerciseId[]) {
    const seq = generateSequence({ exerciseId: ex, side: 'right', reps: 0, leadInSec: 10, noiseModel: nm, seed });
    const a = seq.frames[0].aspect;
    const v1 = new ExerciseAnalyzer({ exerciseId: ex, side: 'right' });
    const v2 = new ExerciseEngine({ exerciseId: ex, side: 'right' });
    const st = new PoseStabilizer(DEFAULT_STABILIZER);
    const a1: number[] = [];
    const a2: number[] = [];
    const disp: PoseFrame['landmarks'][] = [];
    let v1move = 0;
    let v2move = 0;
    seq.frames.forEach((f, i) => {
      const r1 = v1.process(f);
      const r2 = v2.process(f);
      const s = st.process(f);
      if (i >= 45) {
        if (r1.angle !== null) a1.push(r1.angle);
        if (r2.angle !== null) a2.push(r2.angle);
        disp.push(s.landmarks);
        // naive v1 notion of motion: frame-to-frame displacement > 1% torso
        const prev = seq.frames[i - 1].landmarks;
        if ([27, 28].some((k) => Math.hypot((f.landmarks[k].x - prev[k].x) * a, f.landmarks[k].y - prev[k].y) / torso(f.landmarks, a) > 0.01)) v1move++;
        if ([27, 28].some((k) => s.tracks[k].state === 'moving')) v2move++;
      }
    });
    r.v1Jitter.push(jitterOf(seq.frames.slice(45).map((f) => f.landmarks), a));
    r.v2Jitter.push(jitterOf(disp, a));
    r.v1AngleStd.push(std(a1));
    r.v2AngleStd.push(std(a2));
    r.v1FalseReps += v1.summary().repCount;
    r.v2FalseReps += v2.summary().repCount;
    r.v1FalseMove.push(v1move / (seq.frames.length - 45));
    r.v2FalseMove.push(v2move / (seq.frames.length - 45));
  }
  out[`static_${name}`] = {
    runs: SEEDS.length * 3,
    jitterV1: mean(r.v1Jitter), jitterV2: mean(r.v2Jitter), jitterReduction: 1 - mean(r.v2Jitter) / mean(r.v1Jitter),
    angleStdV1: mean(r.v1AngleStd), angleStdV2: mean(r.v2AngleStd),
    falseRepsV1: r.v1FalseReps, falseRepsV2: r.v2FalseReps,
    falseMotionV1: mean(r.v1FalseMove), falseMotionV2: mean(r.v2FalseMove),
  };
}

// 2) single-limb movement: still-leg false motion, L/R confusion, rep error, onset latency
for (const [name, nm] of [['full', NOISE_PRESETS.mediapipe_full], ['lite', NOISE_PRESETS.mediapipe_lite], ['hard', NOISE_PRESETS.hard]] as [string, NoiseModel][]) {
  const acc = { repErrV1: [] as number[], repErrV2: [] as number[], stillFalseV1: [] as number[], stillFalseV2: [] as number[], lrRaw: 0, lrV2: 0, lrN: 0, onsetV2: [] as number[], onsetV1: [] as number[], peakErrV1: [] as number[], peakErrV2: [] as number[], lossV2: [] as number[] };
  for (const seed of SEEDS) for (const [ex, side] of [['knee_flexion_standing', 'right'], ['knee_flexion_standing', 'left'], ['heel_slide', 'right'], ['heel_slide', 'left'], ['straight_leg_raise', 'right'], ['knee_extension_seated', 'left']] as [ExerciseId, Side][]) {
    const reps = 4;
    const seq = generateSequence({ exerciseId: ex, side, reps, noiseModel: nm, seed, leadInSec: 2.5, repSec: 3.5 });
    const a = seq.frames[0].aspect;
    const v1 = new ExerciseAnalyzer({ exerciseId: ex, side });
    const v2 = new ExerciseEngine({ exerciseId: ex, side });
    const stillLeg = side === 'right' ? [27, 29, 31] : [28, 30, 32];
    const ankle = side === 'right' ? 28 : 27;
    let f1 = 0;
    let f2 = 0;
    let n = 0;
    let firstMove = -1;
    let onset2 = -1;
    let onset1 = -1;
    seq.frames.forEach((f, i) => {
      const r1 = v1.process(f);
      const r2 = v2.process(f);
      const c = seq.clean[i];
      if (i > 0 && firstMove < 0 && Math.hypot(c[ankle].x - seq.clean[i - 1][ankle].x, c[ankle].y - seq.clean[i - 1][ankle].y) > 0.001) firstMove = i;
      if (firstMove >= 0 && onset2 < 0 && r2.stab?.tracks[ankle].state === 'moving') onset2 = i;
      if (firstMove >= 0 && onset1 < 0 && r1.angle !== null && r1.progress > 0.1) onset1 = i;
      if (i >= 45) {
        n++;
        const prev = seq.frames[i - 1].landmarks;
        if (stillLeg.some((k) => Math.hypot((f.landmarks[k].x - prev[k].x) * a, f.landmarks[k].y - prev[k].y) / torso(f.landmarks, a) > 0.01)) f1++;
        if (stillLeg.some((k) => r2.stab?.tracks[k].state === 'moving')) f2++;
      }
      // L/R confusion of the moving ankle (only where the ankles are clearly apart)
      const other = ankle === 27 ? 28 : 27;
      if (Math.hypot(c[27].x - c[28].x, c[27].y - c[28].y) > 0.05 && r2.stab) {
        acc.lrN++;
        const conf = (p: PoseFrame['landmarks']) => Math.hypot(p[ankle].x - c[other].x, p[ankle].y - c[other].y) < Math.hypot(p[ankle].x - c[ankle].x, p[ankle].y - c[ankle].y);
        if (conf(f.landmarks)) acc.lrRaw++;
        if (conf(r2.stab.landmarks)) acc.lrV2++;
      }
    });
    const s1 = v1.summary();
    const s2 = v2.summary();
    acc.repErrV1.push(Math.abs(s1.repCount - reps));
    acc.repErrV2.push(Math.abs(s2.repCount - reps));
    acc.stillFalseV1.push(f1 / n);
    acc.stillFalseV2.push(f2 / n);
    if (onset2 >= 0) acc.onsetV2.push(((onset2 - firstMove) * 1000) / 30);
    if (onset1 >= 0) acc.onsetV1.push(((onset1 - firstMove) * 1000) / 30);
    acc.peakErrV1.push(mean(s1.reps.map((r, k) => Math.abs(r.peakAngle - (seq.truePeaks[k] ?? r.peakAngle)))));
    acc.peakErrV2.push(mean(s2.reps.map((r, k) => Math.abs(r.peakAngle - (seq.truePeaks[k] ?? r.peakAngle)))));
    acc.lossV2.push(s2.unreliableRatio);
  }
  out[`movement_${name}`] = {
    runs: SEEDS.length * 6,
    repCountMAE_V1: mean(acc.repErrV1), repCountMAE_V2: mean(acc.repErrV2),
    stillLegFalseMotionV1: mean(acc.stillFalseV1), stillLegFalseMotionV2: mean(acc.stillFalseV2),
    lrConfusionRaw: acc.lrRaw / acc.lrN, lrConfusionV2: acc.lrV2 / acc.lrN,
    onsetLatencyMsV2: mean(acc.onsetV2), onsetLatencyMsV1_angle10pct: mean(acc.onsetV1),
    peakAngleMAE_V1: mean(acc.peakErrV1.filter(Number.isFinite)), peakAngleMAE_V2: mean(acc.peakErrV2.filter(Number.isFinite)),
    unreliableFrameRatioV2: mean(acc.lossV2),
  };
}

// 3) real MediaPipe recordings: static jitter raw vs stabilised (after a 1 s warm-up)
const realRows: Record<string, unknown>[] = [];
for (const f of ['lite-static', 'full-static', 'lite-lowlight', 'full-lowlight', 'heavy-static', 'heavy-lowlight']) {
  const p = `test-results/bench/${f}.json`;
  if (!existsSync(p)) continue;
  const r = JSON.parse(readFileSync(p, 'utf8'));
  const a = r.width / r.height;
  const raw = r.frames.filter((x: { landmarks: unknown }) => x.landmarks).map((x: { landmarks: PoseFrame['landmarks'] }) => x.landmarks);
  const st = new PoseStabilizer(DEFAULT_STABILIZER);
  const sm = raw.map((l: PoseFrame['landmarks'], k: number) => st.process({ t: k * 33.3, landmarks: l, aspect: a }).landmarks);
  const skip = Math.min(30, Math.floor(raw.length / 3));
  const jr = jitterOf(raw.slice(skip), a);
  const js = jitterOf(sm.slice(skip), a);
  realRows.push({ recording: f, frames: raw.length, rawJitter: jr, stabilizedJitter: js, reduction: 1 - js / jr });
}
out.real = realRows;
writeFileSync('test-results/compare.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, (k, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v), 1));
