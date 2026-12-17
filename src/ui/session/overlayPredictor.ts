/**
 * Display-only latency compensation for the skeleton overlay.
 *
 * The live <video> under the overlay always shows the newest camera frame, while the skeleton
 * comes from a frame that was captured `inference + filtering` ms earlier, and on phones it is
 * refreshed only 10–20 times per second. Without compensation the points visibly trail the limb
 * and then jump. Here each landmark that is currently moving is extrapolated with its recent
 * image velocity up to the present moment (bounded horizon and speed), at the screen refresh
 * rate. Still points are never moved.
 *
 * This is a DRAWING aid only: angles, repetitions and safety limits are always computed from
 * the measured (non-extrapolated) landmarks.
 */
import type { Point3 } from '../../core/types';

export interface PredictorInput {
  /** Capture/inference timestamp of the measurement (performance.now() clock). */
  t: number;
  landmarks: Point3[];
  /** Per-landmark motion state from the stabilizer. */
  moving: boolean[];
}

export const MAX_HORIZON_MS = 120;
/** Max extrapolation speed (normalized image units / s); faster = probably a glitch. */
const MAX_SPEED = 3;

export class OverlayPredictor {
  private last: PredictorInput | null = null;
  private vel: [number, number][] = [];

  update(m: PredictorInput) {
    const prev = this.last;
    if (prev && m.t > prev.t && m.t - prev.t < 400 && prev.landmarks.length === m.landmarks.length) {
      const dt = (m.t - prev.t) / 1000;
      this.vel = m.landmarks.map((p, i) => {
        if (!m.moving[i]) return [0, 0];
        let vx = (p.x - prev.landmarks[i].x) / dt;
        let vy = (p.y - prev.landmarks[i].y) / dt;
        const sp = Math.hypot(vx, vy);
        if (sp > MAX_SPEED) {
          vx *= MAX_SPEED / sp;
          vy *= MAX_SPEED / sp;
        }
        const o = this.vel[i] ?? [0, 0];
        return [0.6 * vx + 0.4 * o[0], 0.6 * vy + 0.4 * o[1]];
      });
    } else this.vel = m.landmarks.map(() => [0, 0]);
    this.last = m;
  }

  reset() {
    this.last = null;
    this.vel = [];
  }

  /** Landmarks extrapolated to `now`, or null if there is nothing to draw. */
  predict(now: number): Point3[] | null {
    const m = this.last;
    if (!m) return null;
    const h = Math.max(0, Math.min(MAX_HORIZON_MS, now - m.t)) / 1000;
    if (h === 0) return m.landmarks;
    return m.landmarks.map((p, i) => {
      const v = this.vel[i];
      if (!v || (v[0] === 0 && v[1] === 0)) return p;
      return { ...p, x: p.x + v[0] * h, y: p.y + v[1] * h };
    });
  }
}
