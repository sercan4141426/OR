/** Metrics on real-model recordings (test-results/bench/*.json): jitter, visibility, L/R order. */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { PoseStabilizer, DEFAULT_STABILIZER } from '../src/core/tracking/stabilizer';
import type { PoseFrame } from '../src/core/types';

const dir = 'test-results/bench';
const LOWER = [23, 24, 25, 26, 27, 28, 29, 30, 31, 32];
const UPPER = [11, 12, 13, 14, 15, 16];
interface Rec { variant: string; scenario: string; width: number; height: number; frames: { ms: number; landmarks: { x: number; y: number; z: number; visibility: number }[] | null }[] }

function jitter(frames: { x: number; y: number; visibility?: number }[][], aspect: number, idx: number[]): number {
  // RMS of per-landmark std (x scaled by aspect), normalised by mean torso length
  const torso = frames.map((f) => Math.hypot(((f[11].x + f[12].x) / 2 - (f[23].x + f[24].x) / 2) * aspect, (f[11].y + f[12].y) / 2 - (f[23].y + f[24].y) / 2));
  const T = torso.reduce((a, b) => a + b, 0) / torso.length;
  let acc = 0;
  for (const i of idx) {
    const xs = frames.map((f) => f[i].x * aspect);
    const ys = frames.map((f) => f[i].y);
    const v = (a: number[]) => { const m = a.reduce((p, q) => p + q, 0) / a.length; return a.reduce((p, q) => p + (q - m) ** 2, 0) / a.length; };
    acc += v(xs) + v(ys);
  }
  return Math.sqrt(acc / idx.length) / T;
}

const rows: Record<string, unknown>[] = [];
for (const f of readdirSync(dir).filter((x) => x.endsWith('.json') && x !== 'summary.json' && x !== 'metrics.json')) {
  const r = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')) as Rec;
  const aspect = r.width / r.height;
  const det = r.frames.filter((x) => x.landmarks);
  const lms = det.map((x) => x.landmarks!);
  const ms = r.frames.slice(3).map((x) => x.ms);
  const visLower = lms.length ? lms.flatMap((l) => LOWER.map((i) => l[i].visibility)).reduce((a, b) => a + b, 0) / (lms.length * LOWER.length) : 0;
  // stabilised version
  const stab = new PoseStabilizer(DEFAULT_STABILIZER);
  const frames: PoseFrame[] = det.map((x, k) => ({ t: k * 33.3, landmarks: x.landmarks!, aspect }));
  const st = frames.map((fr) => stab.process(fr).landmarks);
  const skip = 10; // filter warm-up
  const static_ = !['camera_shake'].includes(r.scenario);
  // L/R: subject's left wrist should be on image right when facing the camera unmirrored
  const lrOrder = lms.length ? lms.filter((l) => l[15].x > l[16].x).length / lms.length : null;
  rows.push({
    variant: r.variant,
    scenario: r.scenario,
    detection: det.length / r.frames.length,
    inferenceMs: ms.reduce((a, b) => a + b, 0) / ms.length,
    visLower,
    rawJitterLower: lms.length > skip ? jitter(lms.slice(skip), aspect, LOWER) : null,
    rawJitterUpper: lms.length > skip ? jitter(lms.slice(skip), aspect, UPPER) : null,
    stabJitterLower: static_ && st.length > skip ? jitter(st.slice(skip), aspect, LOWER) : null,
    stabJitterUpper: static_ && st.length > skip ? jitter(st.slice(skip), aspect, UPPER) : null,
    leftWristOnImageRight: lrOrder,
  });
}
rows.sort((a, b) => String(a.variant + a.scenario).localeCompare(String(b.variant + b.scenario)));
writeFileSync(`${dir}/metrics.json`, JSON.stringify(rows, null, 2));
const f3 = (x: unknown) => (typeof x === 'number' ? x.toFixed(4) : String(x));
console.log('variant scenario det ms visLower rawJitL stabJitL rawJitU stabJitU lwRight');
for (const r of rows) console.log([r.variant, r.scenario, f3(r.detection), (r.inferenceMs as number).toFixed(1), f3(r.visLower), f3(r.rawJitterLower), f3(r.stabJitterLower), f3(r.rawJitterUpper), f3(r.stabJitterUpper), f3(r.leftWristOnImageRight)].join(' '));
