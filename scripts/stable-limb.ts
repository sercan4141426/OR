/**
 * Artificial angle change on the STILL limb while the other limb moves (synthetic truth: the
 * still limb's true angle is constant). Raw model-like estimate vs the stabilised output.
 *   npx vite-node scripts/stable-limb.ts
 */
import { PoseStabilizer, DEFAULT_STABILIZER } from '../src/core/tracking/stabilizer';
import { generateSequence, NOISE_PRESETS } from '../src/core/synthetic';
import { kneeFlexion } from '../src/core/metrics';
import type { Side } from '../src/core/types';

const cases = [
  ['heel_slide', 'right'],
  ['heel_slide', 'left'],
  ['knee_flexion_standing', 'right'],
  ['knee_flexion_standing', 'left'],
  ['straight_leg_raise', 'right'],
] as const;
for (const preset of ['mediapipe_full', 'mediapipe_lite'] as const) {
  console.log(`\n${preset}`);
  for (const [ex, side] of cases) {
    const still: Side = side === 'right' ? 'left' : 'right';
    const agg = { rawSd: 0, outSd: 0, rawMax: 0, outMax: 0, moveRmse: 0 };
    const seeds = [1, 2, 3, 4, 5];
    for (const seed of seeds) {
      const seq = generateSequence({ exerciseId: ex, side, reps: 4, noiseModel: NOISE_PRESETS[preset], seed, leadInSec: 2 });
      const st = new PoseStabilizer(DEFAULT_STABILIZER);
      const raw: number[] = [];
      const out: number[] = [];
      const truth: number[] = [];
      let se = 0;
      seq.frames.forEach((f, i) => {
        const s = st.process(f);
        truth.push(kneeFlexion({ ...f, landmarks: seq.clean[i] }, still, 'image2d'));
        raw.push(kneeFlexion(f, still, 'image2d'));
        out.push(kneeFlexion(s, still, 'image2d'));
        se += (kneeFlexion({ ...f, landmarks: seq.clean[i] }, side, 'image2d') - kneeFlexion(s, side, 'image2d')) ** 2;
      });
      const dev = (a: number[]) => a.map((v, i) => v - truth[i]).slice(30);
      const sd = (a: number[]) => Math.sqrt(a.reduce((q, v) => q + v * v, 0) / a.length);
      agg.rawSd += sd(dev(raw)) / seeds.length;
      agg.outSd += sd(dev(out)) / seeds.length;
      agg.rawMax = Math.max(agg.rawMax, ...dev(raw).map(Math.abs));
      agg.outMax = Math.max(agg.outMax, ...dev(out).map(Math.abs));
      agg.moveRmse += Math.sqrt(se / seq.frames.length) / seeds.length;
    }
    console.log(`  ${ex.padEnd(22)} moving ${side.padEnd(5)} | still-limb error RMS raw ${agg.rawSd.toFixed(1)}° -> ${agg.outSd.toFixed(1)}°, max raw ${agg.rawMax.toFixed(0)}° -> ${agg.outMax.toFixed(0)}° | moving-limb RMSE ${agg.moveRmse.toFixed(1)}°`);
  }
}
