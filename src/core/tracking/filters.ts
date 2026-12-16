/**
 * Scalar temporal filters used per landmark coordinate. Every landmark/axis gets its own
 * independent instance (no shared state between joints or limbs).
 */
export interface ScalarFilter {
  /** @param x measurement, @param tMs timestamp ms, @param conf measurement confidence 0..1 */
  filter(x: number, tMs: number, conf?: number): number;
  reset(): void;
}

export interface OneEuroParams {
  minCutoff: number;
  beta: number;
  dCutoff: number;
}

/** One Euro filter (Casiez et al. 2012): adaptive cutoff driven by speed. */
export class OneEuro implements ScalarFilter {
  private x: number | null = null;
  private dx = 0;
  private t: number | null = null;
  constructor(private p: OneEuroParams) {}
  private static a(cutoff: number, dt: number) {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }
  reset() {
    this.x = null;
    this.t = null;
    this.dx = 0;
  }
  filter(x: number, tMs: number): number {
    if (this.x === null || this.t === null) {
      this.x = x;
      this.t = tMs;
      return x;
    }
    const dt = Math.max((tMs - this.t) / 1000, 1e-3);
    const rawDx = (x - this.x) / dt;
    const ad = OneEuro.a(this.p.dCutoff, dt);
    this.dx = ad * rawDx + (1 - ad) * this.dx;
    const cutoff = this.p.minCutoff + this.p.beta * Math.abs(this.dx);
    const a = OneEuro.a(cutoff, dt);
    this.x = a * x + (1 - a) * this.x;
    this.t = tMs;
    return this.x;
  }
}

export interface KalmanParams {
  /** Process noise: acceleration spectral density (units^2 / s^3). */
  q: number;
  /** Measurement noise std at full confidence (units). */
  r: number;
  /** Adapt R to the innovation (larger unexpected jumps -> trust measurement less briefly). */
  adaptive: boolean;
}

/**
 * Constant-velocity Kalman filter with confidence-weighted measurement noise and an
 * optional innovation-based adaptation of R (adaptive Kalman).
 */
export class Kalman1D implements ScalarFilter {
  private x = 0;
  private v = 0;
  private P = [1, 0, 0, 1];
  private t: number | null = null;
  private rScale = 1;
  constructor(private p: KalmanParams) {}
  reset() {
    this.t = null;
    this.v = 0;
    this.P = [1, 0, 0, 1];
    this.rScale = 1;
  }
  filter(z: number, tMs: number, conf = 1): number {
    if (this.t === null) {
      this.t = tMs;
      this.x = z;
      this.v = 0;
      this.P = [this.p.r ** 2, 0, 0, 1];
      return z;
    }
    const dt = Math.max((tMs - this.t) / 1000, 1e-3);
    this.t = tMs;
    // predict
    this.x += this.v * dt;
    const q = this.p.q;
    const [p00, p01, p10, p11] = this.P;
    const n00 = p00 + dt * (p10 + p01) + dt * dt * p11 + (q * dt ** 3) / 3;
    const n01 = p01 + dt * p11 + (q * dt ** 2) / 2;
    const n10 = p10 + dt * p11 + (q * dt ** 2) / 2;
    const n11 = p11 + q * dt;
    // update with confidence-weighted measurement noise
    const c = Math.max(0.05, Math.min(1, conf));
    let R = (this.p.r ** 2 * this.rScale) / c;
    const innov = z - this.x;
    if (this.p.adaptive) {
      const s = n00 + R;
      const nis = (innov * innov) / s;
      // a large normalised innovation that persists means real motion: lower R quickly;
      // an isolated one means an outlier: raise R for this sample only
      this.rScale = nis > 9 ? Math.max(0.25, this.rScale * 0.6) : Math.min(1, this.rScale * 1.15);
      R = (this.p.r ** 2 * this.rScale) / c;
    }
    const S = n00 + R;
    const K0 = n00 / S;
    const K1 = n10 / S;
    this.x += K0 * innov;
    this.v += K1 * innov;
    this.P = [(1 - K0) * n00, (1 - K0) * n01, n10 - K1 * n00, n11 - K1 * n01];
    return this.x;
  }
}

export class Ema implements ScalarFilter {
  private x: number | null = null;
  constructor(private alpha: number) {}
  reset() {
    this.x = null;
  }
  filter(x: number): number {
    this.x = this.x === null ? x : this.alpha * x + (1 - this.alpha) * this.x;
    return this.x;
  }
}

export class Median implements ScalarFilter {
  private buf: number[] = [];
  constructor(private n: number) {}
  reset() {
    this.buf = [];
  }
  filter(x: number): number {
    this.buf.push(x);
    if (this.buf.length > this.n) this.buf.shift();
    const s = [...this.buf].sort((a, b) => a - b);
    return s[s.length >> 1];
  }
}

export class Passthrough implements ScalarFilter {
  reset() {}
  filter(x: number) {
    return x;
  }
}

export type FilterMethod = 'none' | 'ema' | 'median' | 'oneeuro' | 'kalman';

export interface FilterSettings {
  method: FilterMethod;
  oneEuro: OneEuroParams;
  kalman: KalmanParams;
  emaAlpha: number;
  medianWindow: number;
}

export function makeFilter(s: FilterSettings): ScalarFilter {
  switch (s.method) {
    case 'oneeuro':
      return new OneEuro(s.oneEuro);
    case 'kalman':
      return new Kalman1D(s.kalman);
    case 'ema':
      return new Ema(s.emaAlpha);
    case 'median':
      return new Median(s.medianWindow);
    default:
      return new Passthrough();
  }
}
