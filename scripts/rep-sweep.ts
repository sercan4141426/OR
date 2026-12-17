/** Repetition-count / false "faulty rep" sweep over seeds, noise presets and frame rates (synthetic truth). */
import { ExerciseEngine } from '../src/core/engine/engine';
import { generateSequence, NOISE_PRESETS } from '../src/core/synthetic';
const exs = ['knee_flexion_standing', 'heel_slide', 'sit_to_stand', 'mini_squat', 'hip_abduction_standing', 'straight_leg_raise'] as const;
for (const fps of [30, 15]) for (const preset of ['mediapipe_full', 'mediapipe_lite'] as const) {
  const row: string[] = [];
  for (const ex of exs) {
    let wrong = 0, un = 0, tot = 0, bad = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const seq = generateSequence({ exerciseId: ex, side: 'right', reps: 4, repSec: 2, holdSec: 0.5, noiseModel: NOISE_PRESETS[preset], seed, leadInSec: 2, fps });
      const eng = new ExerciseEngine({ exerciseId: ex, side: 'right' });
      seq.frames.forEach((f) => { const o: any = eng.process(f); tot++; if (!o.reliable) un++; for (const c of o.cues ?? []) if (c.type === 'rep_bad') { bad++; (globalThis as any).iss = (globalThis as any).iss ?? {}; const k = ex + ':' + c.issue; (globalThis as any).iss[k] = ((globalThis as any).iss[k] ?? 0) + 1; } });
      if (eng.summary().repCount !== 4) wrong++;
    }
    row.push(`${ex.slice(0, 12)} wrongCount ${wrong}/8 bad ${bad}/32 unrel ${((100 * un) / tot).toFixed(0)}%`);
  }
  console.log(`${fps}fps ${preset}\n  ` + row.join('\n  '));
}
console.log((globalThis as any).iss);
