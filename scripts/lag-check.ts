/** Display lag and measurement availability on fast, realistic movements (synthetic truth). */
import { PoseStabilizer, DEFAULT_STABILIZER, type StabilizerConfig } from '../src/core/tracking/stabilizer';
import { ExerciseEngine } from '../src/core/engine/engine';
import { generateSequence, NOISE_PRESETS } from '../src/core/synthetic';
import { kneeFlexion } from '../src/core/metrics';
import type { ExerciseId } from '../src/core/exercises';

function lagMs(a: number[], b: number[], fps = 30) {
  // lag (frames) of b behind a maximising correlation
  let best = 0;
  let bestC = -Infinity;
  for (let L = 0; L <= 15; L++) {
    let c = 0;
    for (let i = L; i < a.length; i++) c -= Math.abs(a[i - L] - b[i]);
    if (c > bestC) {
      bestC = c;
      best = L;
    }
  }
  return (best * 1000) / fps;
}

export function evalCfg(cfg: StabilizerConfig, label: string, fps = 30) {
  const out: string[] = [];
  for (const repSec of [1.2, 2.5]) {
    const seq = generateSequence({ exerciseId: 'knee_flexion_standing', side: 'right', reps: 4, repSec, holdSec: 0.2, restSec: 0.6, noiseModel: NOISE_PRESETS.mediapipe_full, seed: 5, leadInSec: 2, fps });
    const st = new PoseStabilizer(cfg);
    const truth: number[] = [];
    const shown: number[] = [];
    seq.frames.forEach((f, i) => {
      const s = st.process(f);
      truth.push(kneeFlexion({ ...f, landmarks: seq.clean[i] }, 'right', 'image2d'));
      shown.push(kneeFlexion(s, 'right', 'image2d'));
    });
    const err = Math.sqrt(truth.reduce((q, t, i) => q + (t - shown[i]) ** 2, 0) / truth.length);
    out.push(`rep ${repSec}s: lag ${lagMs(truth, shown, fps).toFixed(0)} ms, angle RMSE ${err.toFixed(1)}°`);
  }
  console.log(`${label} @${fps}fps`.padEnd(34), out.join(' | '));
}

function availability(ex: ExerciseId, cfg?: StabilizerConfig) {
  const seq = generateSequence({ exerciseId: ex, side: 'right', reps: 4, repSec: 1.8, holdSec: 0.3, noiseModel: NOISE_PRESETS.mediapipe_lite, seed: 9, leadInSec: 2 });
  const eng = new ExerciseEngine({ exerciseId: ex, side: 'right', stabilizer: cfg });
  const reasons: Record<string, number> = {};
  let un = 0;
  seq.frames.forEach((f) => {
    const o = eng.process(f);
    if (!o.reliable) {
      un++;
      reasons[o.reason ?? '?'] = (reasons[o.reason ?? '?'] ?? 0) + 1;
    }
  });
  console.log(ex.padEnd(24), `unreliable ${((100 * un) / seq.frames.length).toFixed(0)}%`, JSON.stringify(reasons), 'reps', eng.summary().repCount, '/4');
}

if (process.argv.includes('--run')) {
  const RAW = { ...DEFAULT_STABILIZER, filter: { ...DEFAULT_STABILIZER.filter, method: 'none' as const }, deadbandK: 0, deadbandFrac: 0 };
  for (const fps of [30, 15, 10]) {
    evalCfg(DEFAULT_STABILIZER, 'current default', fps);
    evalCfg(RAW, 'raw', fps);
  }
  for (const ex of ['knee_flexion_standing', 'heel_slide', 'sit_to_stand', 'mini_squat', 'hip_abduction_standing', 'straight_leg_raise'] as ExerciseId[]) availability(ex);
}
