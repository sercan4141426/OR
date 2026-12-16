/**
 * Filter parameter search and method comparison.
 *  - Static jitter: real MediaPipe recordings (test-results/bench, run tests/bench/run-model-bench.mjs)
 *  - Motion fidelity: synthetic movements with the MediaPipe-like noise model (RMSE vs ground truth
 *    while moving, which penalises lag) and still-leg false motion.
 * Writes test-results/filter-tuning.json. Usage: npx vite-node scripts/tune-filters.ts
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { PoseStabilizer, DEFAULT_STABILIZER, type StabilizerConfig } from '../src/core/tracking/stabilizer';
import type { FilterSettings } from '../src/core/tracking/filters';
import { generateSequence, NOISE_PRESETS, type SyntheticSequence } from '../src/core/synthetic';
import type { PoseFrame } from '../src/core/types';

const LOWER = [23, 24, 25, 26, 27, 28, 29, 30, 31, 32];

// ---- data ----
const real: { name: string; frames: PoseFrame[] }[] = [];
if (existsSync('test-results/bench')) {
  for (const f of readdirSync('test-results/bench')) {
    if (!/^(lite|full)-(static|lowlight)\.json$/.test(f)) continue;
    const r = JSON.parse(readFileSync(`test-results/bench/${f}`, 'utf8'));
    real.push({ name: f, frames: r.frames.filter((x: { landmarks: unknown }) => x.landmarks).map((x: { landmarks: PoseFrame['landmarks'] }, k: number) => ({ t: k * 33.3, landmarks: x.landmarks, aspect: r.width / r.height })) });
  }
}
const synth: { name: string; seq: SyntheticSequence; moving: number[] }[] = [];
for (const [ex, side, noise] of [
  ['knee_flexion_standing', 'right', 'mediapipe_full'],
  ['heel_slide', 'left', 'mediapipe_lite'],
  ['straight_leg_raise', 'right', 'mediapipe_full'],
  ['mini_squat', 'right', 'mediapipe_lite'],
] as const) {
  const seq = generateSequence({ exerciseId: ex, side, reps: 3, noiseModel: NOISE_PRESETS[noise], seed: 101, leadInSec: 2, repSec: 3 });
  const ankle = side === 'left' ? 27 : 28;
  const moving = seq.clean.map((c, i) => i).filter((i) => i > 0 && Math.hypot(seq.clean[i][ankle].x - seq.clean[i - 1][ankle].x, seq.clean[i][ankle].y - seq.clean[i - 1][ankle].y) > 0.0015);
  synth.push({ name: `${ex}-${side}-${noise}`, seq, moving });
}

function torso(l: PoseFrame['landmarks'], a: number) {
  return Math.hypot(((l[11].x + l[12].x) / 2 - (l[23].x + l[24].x) / 2) * a, (l[11].y + l[12].y) / 2 - (l[23].y + l[24].y) / 2);
}
function staticJitter(frames: PoseFrame['landmarks'][], a: number) {
  const T = frames.reduce((q, f) => q + torso(f, a), 0) / frames.length;
  let acc = 0;
  for (const i of LOWER) {
    for (const key of ['x', 'y'] as const) {
      const v = frames.map((f) => f[i][key] * (key === 'x' ? a : 1));
      const m = v.reduce((p, q) => p + q, 0) / v.length;
      acc += v.reduce((p, q) => p + (q - m) ** 2, 0) / v.length;
    }
  }
  return Math.sqrt(acc / LOWER.length) / T;
}

export function evaluate(cfg: StabilizerConfig) {
  // static jitter on real recordings (ratio to raw)
  let sRatio = 0;
  for (const r of real) {
    const st = new PoseStabilizer(cfg);
    const out = r.frames.map((f) => st.process(f).landmarks);
    const a = r.frames[0].aspect;
    sRatio += staticJitter(out.slice(10), a) / staticJitter(r.frames.slice(10).map((f) => f.landmarks), a);
  }
  sRatio /= Math.max(1, real.length);
  // synthetic: static-phase jitter, moving-phase RMSE vs truth, still-leg false motion
  let mRatio = 0;
  let synStatic = 0;
  let falseMove = 0;
  for (const s of synth) {
    const st = new PoseStabilizer(cfg);
    const out = s.seq.frames.map((f) => st.process(f));
    const a = s.seq.frames[0].aspect;
    const err = (L: PoseFrame['landmarks'], i: number, k: number) => Math.hypot((L[k].x - s.seq.clean[i][k].x) * a, L[k].y - s.seq.clean[i][k].y);
    const T = torso(s.seq.clean[0], a);
    let eo = 0;
    let er = 0;
    for (const i of s.moving) for (const k of LOWER) {
      eo += err(out[i].landmarks, i, k) ** 2;
      er += err(s.seq.frames[i].landmarks, i, k) ** 2;
    }
    mRatio += Math.sqrt(eo / er);
    // static phase (lead-in) error vs truth
    let so = 0;
    let sr = 0;
    for (let i = 15; i < 60; i++) for (const k of LOWER) {
      so += err(out[i].landmarks, i, k) ** 2;
      sr += err(s.seq.frames[i].landmarks, i, k) ** 2;
    }
    synStatic += Math.sqrt(so / sr);
    // still leg classified as moving (contralateral foot)
    const still = s.name.includes('-left-') ? [28, 30, 32] : [27, 29, 31];
    if (!s.name.startsWith('mini_squat')) falseMove += out.slice(60).filter((o) => still.some((k) => o.tracks[k]?.state === 'moving')).length / (out.length - 60);
    void T;
  }
  mRatio /= synth.length;
  synStatic /= synth.length;
  falseMove /= synth.length - 1;
  // objective: static stability (real + synthetic) while not losing motion fidelity
  const score = 0.35 * sRatio + 0.25 * synStatic + 0.3 * mRatio + 0.1 * falseMove * 5;
  return { sRatio, synStatic, mRatio, falseMove, score };
}

const base = DEFAULT_STABILIZER;
const withF = (f: Partial<FilterSettings>, extra: Partial<StabilizerConfig> = {}): StabilizerConfig => ({ ...base, ...extra, filter: { ...base.filter, ...f } });
const results: { method: string; params: string; cfg: StabilizerConfig; r: ReturnType<typeof evaluate> }[] = [];
const push = (method: string, params: string, cfg: StabilizerConfig) => results.push({ method, params, cfg, r: evaluate(cfg) });

push('raw', '-', { ...base, filter: { ...base.filter, method: 'none' }, deadbandK: 0, swapCorrection: false, maxSpeed: 1e9 });
push('v1-equivalent (no landmark filter)', 'swap/jump off', { ...base, filter: { ...base.filter, method: 'none' }, deadbandK: 0, swapCorrection: false, maxSpeed: 1e9 });
for (const db of [0, 1.5, 2.5, 4]) {
  push('none+gating', `deadband=${db}`, withF({ method: 'none' }, { deadbandK: db, deadbandFrac: 0 }));
  for (const alpha of [0.2, 0.35, 0.5]) push('ema', `alpha=${alpha} deadband=${db}`, withF({ method: 'ema', emaAlpha: alpha }, { deadbandK: db, deadbandFrac: 0 }));
  for (const n of [3, 5, 7]) push('median', `n=${n} deadband=${db}`, withF({ method: 'median', medianWindow: n }, { deadbandK: db, deadbandFrac: 0 }));
  for (const minCutoff of [0.3, 0.6, 1.0, 1.5]) for (const beta of [0.3, 0.8, 1.5, 3]) push('oneeuro', `minCutoff=${minCutoff} beta=${beta} deadband=${db}`, withF({ method: 'oneeuro', oneEuro: { minCutoff, beta, dCutoff: 1 } }, { deadbandK: db, deadbandFrac: 0 }));
  for (const q of [2, 10, 40, 150]) for (const r of [0.01, 0.02, 0.04]) for (const adaptive of [true, false]) push(adaptive ? 'kalman-adaptive' : 'kalman', `q=${q} r=${r} deadband=${db}`, withF({ method: 'kalman', kalman: { q, r, adaptive } }, { deadbandK: db, deadbandFrac: 0 }));
}
// stillness / leakage settings around the best One Euro filter
for (const minMove of [0.06, 0.1]) for (const leakMax of [0, 0.25]) for (const frac of [0, 0.3, 0.5, 0.7]) for (const [minCutoff, beta] of [[1.0, 1.5], [1.5, 3], [0.6, 1.5]]) {
  push('oneeuro+still', `minCutoff=${minCutoff} beta=${beta} deadband=2.5 frac=${frac} minMove=${minMove} leakMax=${leakMax}`, withF({ method: 'oneeuro', oneEuro: { minCutoff, beta, dCutoff: 1 } }, { deadbandK: 2.5, deadbandFrac: frac, stillMinMove: minMove, leakMax }));
}
for (const minMove of [0.08, 0.1]) for (const frac of [0.3, 0.5, 0.7, 0.85]) for (const dbk of [2.5, 4]) for (const [q, r] of [[1, 0.06], [2, 0.04], [5, 0.04], [10, 0.02]]) {
  push('kalman-adaptive+still', `q=${q} r=${r} deadband=${dbk} frac=${frac} minMove=${minMove}`, withF({ method: 'kalman', kalman: { q, r, adaptive: true } }, { deadbandK: dbk, deadbandFrac: frac, stillMinMove: minMove }));
}
results.sort((a, b) => a.r.score - b.r.score);
const bestPer = new Map<string, (typeof results)[number]>();
for (const x of results) if (!bestPer.has(x.method)) bestPer.set(x.method, x);
const fmt = (x: number) => x.toFixed(3);
console.log(`configs: ${results.length}, real recordings: ${real.length}, synthetic sequences: ${synth.length}`);
console.log('method | params | static(real) | static(synth) | motion RMSE ratio | still-leg false motion | score');
for (const x of bestPer.values()) console.log([x.method, x.params, fmt(x.r.sRatio), fmt(x.r.synStatic), fmt(x.r.mRatio), fmt(x.r.falseMove), fmt(x.r.score)].join(' | '));
writeFileSync('test-results/filter-tuning.json', JSON.stringify({ date: new Date().toISOString(), real: real.map((r) => r.name), synthetic: synth.map((s) => s.name), best: [...bestPer.values()].map((x) => ({ method: x.method, params: x.params, ...x.r })), top10: results.slice(0, 10).map((x) => ({ method: x.method, params: x.params, ...x.r })) }, null, 2));
