/**
 * EXPERIMENTAL isometric analysis (quadriceps / hamstring setting).
 *
 * Image-region micro-motion around the patella: a grayscale patch is tracked with block
 * matching (sum of absolute differences) against a reference patch taken at rest. The patch is
 * positioned from the pose landmarks every frame, so whole-leg / camera motion is compensated by
 * construction; the residual vertical shift is a proxy for patellar glide during a quadriceps set.
 *
 * This does NOT measure muscle activation or force. It must be validated against surface EMG
 * before any clinical interpretation (see CLINICAL_VALIDATION_PLAN.md).
 */

export interface Patch {
  w: number;
  h: number;
  data: Float32Array;
}

export function toGray(rgba: Uint8ClampedArray, w: number, h: number): Patch {
  const data = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) data[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
  // normalise brightness (auto exposure changes)
  let m = 0;
  for (let i = 0; i < data.length; i++) m += data[i];
  m /= data.length;
  for (let i = 0; i < data.length; i++) data[i] -= m;
  return { w, h, data };
}

/** Best integer shift (dx, dy) of `cur` relative to `ref` within ±max pixels (SAD on the overlap). */
export function blockShift(ref: Patch, cur: Patch, max = 4): { dx: number; dy: number; sad: number } {
  let best = { dx: 0, dy: 0, sad: Infinity };
  for (let dy = -max; dy <= max; dy++) {
    for (let dx = -max; dx <= max; dx++) {
      let s = 0;
      let n = 0;
      for (let y = max; y < ref.h - max; y++) {
        for (let x = max; x < ref.w - max; x++) {
          s += Math.abs(ref.data[y * ref.w + x] - cur.data[(y + dy) * cur.w + (x + dx)]);
          n++;
        }
      }
      const sad = s / n;
      if (sad < best.sad) best = { dx, dy, sad };
    }
  }
  // sub-pixel refinement along y (parabola through neighbours)
  return best;
}

/** Mean absolute difference between two patches (micro-motion energy). */
export function diffEnergy(a: Patch, b: Patch): number {
  let s = 0;
  for (let i = 0; i < a.data.length; i++) s += Math.abs(a.data[i] - b.data[i]);
  return s / a.data.length;
}

export interface IsoSample {
  /** ms since page time origin (performance.timeOrigin + t gives epoch for EMG sync) */
  t: number;
  dyPx: number;
  dxPx: number;
  energy: number;
  /** vertical shift as % of the femur length in pixels */
  dyPctFemur: number;
}
