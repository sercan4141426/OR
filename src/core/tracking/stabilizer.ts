/**
 * Pose stabilizer: turns raw per-frame landmarks into temporally consistent, confidence-aware
 * landmarks with per-joint kinematics and still/moving classification.
 *
 * Pipeline per frame:
 *  1. Body scale (torso length) -> all processing in scale-invariant "torso units".
 *  2. Left/right identity check for leg and arm chains (temporal swap correction).
 *  3. Per-landmark gating: low visibility -> unreliable (held, greyed); physiologically
 *     impossible jumps -> rejected (held) for a few frames, then accepted with a filter reset.
 *  4. Independent filter per landmark and axis (One Euro / adaptive Kalman / EMA / median).
 *  5. Kinematics relative to the body root (mid shoulders + mid hips) so camera motion and whole
 *     body shifts are separated from limb motion; global motion is reported separately.
 *  6. Still/moving state per landmark with an adaptive noise-based deadband, separate enter/exit
 *     thresholds (hysteresis) and multi-frame confirmation. While still, the displayed point is
 *     held inside a small deadband; it is released immediately once motion is confirmed.
 *  7. Segment length consistency (femur, tibia, humerus, forearm): sudden single-frame changes
 *     mark the segment as unreliable (perspective-driven gradual changes are allowed).
 */
import type { Point3, Pose, PoseFrame } from '../types';
import { LM } from '../landmarks';
import { makeFilter, type FilterSettings, type ScalarFilter } from './filters';

export type MotionState = 'still' | 'moving' | 'unknown';

export interface LandmarkTrack {
  /** Position in torso units relative to the body root. */
  rel: [number, number];
  /** Position in the (fixed) camera frame, image units (divide by bodyScale for torso units); used for limbs that must stay planted. */
  abs: [number, number];
  /** Velocity (torso units / s) relative to the root. */
  vel: [number, number];
  speed: number;
  acc: number;
  /** Displacement from the calibration baseline (torso units), null before calibration. */
  displacement: number | null;
  /** Direction of motion in degrees (image plane, 0 = right, 90 = down). */
  direction: number;
  reliability: number;
  state: MotionState;
  /** Estimated noise std (torso units) used for the adaptive deadband. */
  noise: number;
}

export type RejectReason = 'low_visibility' | 'jump' | 'segment_length' | 'lr_swap' | 'reacquired';

export interface StabilizedFrame extends PoseFrame {
  raw: Pose;
  /** Per landmark reliability 0..1 (0 = do not use). */
  reliability: number[];
  tracks: LandmarkTrack[];
  /** Body scale: torso length in normalized-height units. */
  bodyScale: number;
  /** Root (mid shoulders/hips) velocity in torso units/s: whole body or camera motion. */
  globalSpeed: number;
  /** True when the whole image moves coherently (camera moved / patient walked). */
  cameraMotion: boolean;
  /** Chains whose left/right identity was corrected in this frame. */
  swapped: ('leg' | 'arm')[];
  /** Diagnostics of the identity check (debug panel). */
  swapInfo?: { chain: string; sep: number; moveL: number; moveR: number; straight: number; cross: number; n: number }[];
  rejections: { index: number; reason: RejectReason }[];
  processingMs: number;
}

export interface StabilizerConfig {
  filter: FilterSettings;
  minVisibility: number;
  /** Max plausible landmark speed (torso units/s); faster single-frame jumps are rejected. */
  maxSpeed: number;
  maxRejectFrames: number;
  /** After a tracking loss longer than this the landmark filter restarts. */
  lostResetMs: number;
  swapCorrection: boolean;
  /** Longest identity flip (ms) that is undone; longer ones are accepted as the model's labelling. */
  swapHoldMs: number;
  /** Still detection */
  stillEnterSpeed: number;
  /** Frames in the window used to decide that a landmark became still. */
  stillWindow: number;
  /** Time span (ms) the still-window must cover (frame-rate independent). */
  stillWindowMs: number;
  /** Time (ms) a displacement must persist to confirm motion (frame-rate independent). */
  moveConfirmMs: number;
  /** Smallest displacement (torso units) that counts as real motion of a still landmark. */
  stillMinMove: number;
  stillExitK: number;
  /** Max ratio of contralateral displacement explained as estimator leakage (0 disables). */
  leakMax: number;
  stillMinNoise: number;
  /** Upper bound of the learned noise std (torso units). */
  stillMaxNoise: number;
  stillConfirmFrames: number;
  /** Deadband (in units of noise std) applied to the displayed position while still. */
  deadbandK: number;
  /** Deadband floor as a fraction of the motion threshold. */
  deadbandFrac: number;
  /** Relative per-frame segment length change considered a glitch. */
  segmentJump: number;
  /** Root speed (torso units/s) above which coherent motion is treated as camera motion. */
  cameraMotionSpeed: number;
}

/** Defaults chosen by the parameter search in scripts/tune-filters.ts (see FILTER_COMPARISON.md). */
export const DEFAULT_STABILIZER: StabilizerConfig = {
  filter: {
    method: 'kalman',
    oneEuro: { minCutoff: 1.5, beta: 3, dCutoff: 1.0 },
    kalman: { q: 2, r: 0.04, adaptive: true },
    emaAlpha: 0.35,
    medianWindow: 5,
  },
  minVisibility: 0.35,
  maxSpeed: 14,
  maxRejectFrames: 3,
  lostResetMs: 400,
  swapCorrection: true,
  swapHoldMs: 500,
  stillEnterSpeed: 0.25,
  stillWindow: 8,
  stillWindowMs: 250,
  moveConfirmMs: 60,
  stillMinMove: 0.08,
  stillExitK: 4,
  leakMax: 0.25,
  stillMinNoise: 0.006,
  stillMaxNoise: 0.025,
  stillConfirmFrames: 3,
  deadbandK: 2.5,
  deadbandFrac: 0.5,
  segmentJump: 0.35,
  cameraMotionSpeed: 0.6,
};

export const RAW_CONFIG: StabilizerConfig = {
  ...DEFAULT_STABILIZER,
  filter: { ...DEFAULT_STABILIZER.filter, method: 'none' },
  swapCorrection: false,
  maxSpeed: 1e9,
  deadbandK: 0,
};

const LEG_L = [LM.LEFT_HIP, LM.LEFT_KNEE, LM.LEFT_ANKLE, LM.LEFT_HEEL, LM.LEFT_FOOT_INDEX];
const LEG_R = [LM.RIGHT_HIP, LM.RIGHT_KNEE, LM.RIGHT_ANKLE, LM.RIGHT_HEEL, LM.RIGHT_FOOT_INDEX];
const ARM_L = [LM.LEFT_ELBOW, LM.LEFT_WRIST, LM.LEFT_PINKY, LM.LEFT_INDEX, LM.LEFT_THUMB];
const ARM_R = [LM.RIGHT_ELBOW, LM.RIGHT_WRIST, LM.RIGHT_PINKY, LM.RIGHT_INDEX, LM.RIGHT_THUMB];
export const SEGMENTS: [number, number, string][] = [
  [LM.LEFT_HIP, LM.LEFT_KNEE, 'sol femur'],
  [LM.LEFT_KNEE, LM.LEFT_ANKLE, 'sol tibia'],
  [LM.RIGHT_HIP, LM.RIGHT_KNEE, 'sağ femur'],
  [LM.RIGHT_KNEE, LM.RIGHT_ANKLE, 'sağ tibia'],
  [LM.LEFT_SHOULDER, LM.LEFT_ELBOW, 'sol humerus'],
  [LM.LEFT_ELBOW, LM.LEFT_WRIST, 'sol önkol'],
  [LM.RIGHT_SHOULDER, LM.RIGHT_ELBOW, 'sağ humerus'],
  [LM.RIGHT_ELBOW, LM.RIGHT_WRIST, 'sağ önkol'],
];
/** Contralateral partner of each leg landmark (knee, ankle, heel, toe). */
const PARTNER: Record<number, number> = {
  [LM.LEFT_KNEE]: LM.RIGHT_KNEE, [LM.RIGHT_KNEE]: LM.LEFT_KNEE,
  [LM.LEFT_ANKLE]: LM.RIGHT_ANKLE, [LM.RIGHT_ANKLE]: LM.LEFT_ANKLE,
  [LM.LEFT_HEEL]: LM.RIGHT_HEEL, [LM.RIGHT_HEEL]: LM.LEFT_HEEL,
  [LM.LEFT_FOOT_INDEX]: LM.RIGHT_FOOT_INDEX, [LM.RIGHT_FOOT_INDEX]: LM.LEFT_FOOT_INDEX,
};
const ROOT = [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, LM.LEFT_HIP, LM.RIGHT_HIP];

interface LmState {
  fx: ScalarFilter;
  fy: ScalarFilter;
  fz: ScalarFilter;
  /** last accepted (filtered) position in torso units, absolute */
  pos: [number, number] | null;
  shown: [number, number] | null;
  lastT: number;
  lastSeenT: number;
  rejectCount: number;
  vel: [number, number];
  acc: number;
  state: MotionState;
  stillCount: number;
  moveCount: number;
  anchor: [number, number] | null;
  baseline: [number, number] | null;
  noiseVar: number;
  prevRel: [number, number] | null;
  window: [number, number][];
  windowT: number[];
  moveSince: number | null;
  absVel: [number, number];
  leakAB: number;
  leakAA: number;
  leakBB: number;
  rawPrev: [number, number] | null;
  diffs: number[];
  reliability: number;
  reacquireUntil: number;
}

export class PoseStabilizer {
  private st: LmState[] = [];
  private scale: number | null = null;
  private segLen = new Map<number, number>();
  private segBad = new Map<number, number>();
  private rootPrev: [number, number] | null = null;
  private rootT = 0;
  private rootVel = 0;
  private rootVelVec: [number, number] = [0, 0];
  private lastT: number | null = null;
  private calibrating: { until: number; samples: [number, number][][] } | null = null;
  swapCount = 0;
  private parity: Record<'leg' | 'arm', boolean> = { leg: false, arm: false };
  private paritySince: Record<'leg' | 'arm', number> = { leg: 0, arm: 0 };
  private prevRaw: [number, number][] | null = null;
  /** recent identity-corrected measurements, used to vote on a detected label flip */
  private idHist: { t: number; pts: [number, number][] }[] = [];

  constructor(public cfg: StabilizerConfig = DEFAULT_STABILIZER) {
    this.reset();
  }

  private flipVote(meas: [number, number][], visArr: number[], L: readonly number[], R: readonly number[], t: number): boolean {
    const hist = this.idHist.slice(0, -1).filter((h) => t - h.t <= 1000);
    if (hist.length < 2) return true;
    let toggle = 0;
    let keep = 0;
    for (const h of hist) {
      let sKeep = 0;
      let sTog = 0;
      for (let k = 1; k < L.length; k++) {
        if (visArr[L[k]] < this.cfg.minVisibility || visArr[R[k]] < this.cfg.minVisibility) continue;
        sKeep += dist(meas[L[k]], h.pts[L[k]]) + dist(meas[R[k]], h.pts[R[k]]);
        sTog += dist(meas[L[k]], h.pts[R[k]]) + dist(meas[R[k]], h.pts[L[k]]);
      }
      if (sTog < sKeep) toggle++;
      else keep++;
    }
    // true when the RAW labelling is inconsistent with recent history (i.e. parity should be on)
    return toggle > keep;
  }

  reset() {
    this.st = Array.from({ length: 33 }, () => this.newState());
    this.scale = null;
    this.segLen.clear();
    this.segBad.clear();
    this.rootPrev = null;
    this.rootVelVec = [0, 0];
    this.lastT = null;
    this.swapCount = 0;
    this.parity = { leg: false, arm: false };
    this.prevRaw = null;
    this.idHist = [];
  }

  setConfig(cfg: StabilizerConfig) {
    this.cfg = cfg;
    this.reset();
  }

  private newState(): LmState {
    return {
      fx: makeFilter(this.cfg.filter),
      fy: makeFilter(this.cfg.filter),
      fz: makeFilter(this.cfg.filter),
      pos: null,
      shown: null,
      lastT: 0,
      lastSeenT: -1e9,
      rejectCount: 0,
      vel: [0, 0],
      acc: 0,
      state: 'unknown',
      stillCount: 0,
      moveCount: 0,
      anchor: null,
      baseline: null,
      noiseVar: this.cfg.stillMinNoise ** 2,
      prevRel: null,
      window: [],
      windowT: [],
      moveSince: null,
      absVel: [0, 0],
      leakAB: 0,
      leakAA: 0,
      leakBB: 0,
      rawPrev: null,
      diffs: [],
      reliability: 0,
      reacquireUntil: 0,
    };
  }

  /**
   * Start a calibration window: the patient holds still; noise per landmark and the
   * baseline positions are estimated from the samples.
   */
  startCalibration(tMs: number, durationMs = 2000) {
    this.calibrating = { until: tMs + durationMs, samples: Array.from({ length: 33 }, () => []) };
  }

  get isCalibrating() {
    return this.calibrating !== null;
  }

  /** Returns the noise std per landmark (torso units) measured during calibration. */
  noiseStd(): number[] {
    return this.st.map((s) => Math.sqrt(s.noiseVar));
  }

  process(frame: PoseFrame): StabilizedFrame {
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
    const cfg = this.cfg;
    const raw = frame.landmarks;
    const a = frame.aspect;
    const vis = (i: number) => raw[i]?.visibility ?? 1;
    const P = (i: number): [number, number] => [raw[i].x * a, raw[i].y];

    // 1. body scale from torso (mid-shoulder to mid-hip), robust slow update
    const torso = () => {
      const ms = [(P(11)[0] + P(12)[0]) / 2, (P(11)[1] + P(12)[1]) / 2];
      const mh = [(P(23)[0] + P(24)[0]) / 2, (P(23)[1] + P(24)[1]) / 2];
      return Math.hypot(ms[0] - mh[0], ms[1] - mh[1]);
    };
    if (ROOT.every((i) => vis(i) >= cfg.minVisibility)) {
      const tl = torso();
      if (tl > 0.02) this.scale = this.scale === null ? tl : this.scale + 0.02 * (tl - this.scale);
    }
    const S = this.scale ?? 0.3;
    const U = (i: number): [number, number] => [P(i)[0] / S, P(i)[1] / S];

    const dtFrame = this.lastT === null ? 1 / 30 : Math.max(1e-3, (frame.t - this.lastT) / 1000);
    this.lastT = frame.t;

    // 2. left/right identity correction (legs, arms) by temporal consistency
    const swapped: ('leg' | 'arm')[] = [];
    const swapInfo: NonNullable<StabilizedFrame['swapInfo']> = [];
    const meas: [number, number][] = raw.map((_, i) => U(i));
    const visArr = raw.map((_, i) => vis(i));
    if (cfg.swapCorrection) {
      for (const [L, R, name] of [[LEG_L, LEG_R, 'leg'], [ARM_L, ARM_R, 'arm']] as const) {
        // Identity parity from RAW-to-RAW consistency: the model flips labels when both distal
        // limbs jump to each other's previous positions between two consecutive raw frames.
        // Single-limb motion never looks like that. Short flips are undone; if the model keeps
        // the new labelling longer than swapHoldMs it is trusted again (bounded error).
        const prev = this.prevRaw;
        let straight = 0;
        let cross = 0;
        let n = 0;
        let moveL = 0;
        let moveR = 0;
        let sepSum = 0;
        if (prev) {
          for (let k = 1; k < L.length; k++) {
            if (visArr[L[k]] < cfg.minVisibility || visArr[R[k]] < cfg.minVisibility) continue;
            const pl = prev[L[k]];
            const pr = prev[R[k]];
            const dl = dist(meas[L[k]], pl);
            const dr = dist(meas[R[k]], pr);
            straight += dl + dr;
            moveL += dl;
            moveR += dr;
            cross += dist(meas[L[k]], pr) + dist(meas[R[k]], pl);
            sepSum += dist(pl, pr);
            n++;
          }
        }
        // mean L/R separation over the chain: knees can touch while ankles are far apart
        const sep = n > 0 ? sepSum / n : Infinity;
        const bothJumped = n > 0 && Math.min(moveL, moveR) / n > 0.6 * Math.max(sep, 0.05) && Math.min(moveL, moveR) > 0.5 * Math.max(moveL, moveR);
        const flip = n >= 2 && sep > 0.08 && bothJumped && straight / n > 0.08 && cross < 0.5 * straight;
        swapInfo.push({ chain: name, sep, moveL, moveR, straight, cross, n });
        // A detected flip may be the END of a swap whose start was missed (limbs were close).
        // Vote against the last ~1 s of identity-corrected history: toggle only if the toggled
        // labelling is more consistent with it than the current one.
        if (flip && this.flipVote(meas, visArr, L, R, frame.t) !== this.parity[name]) {
          this.parity[name] = !this.parity[name];
          this.paritySince[name] = frame.t;
        }
        if (this.parity[name] && frame.t - this.paritySince[name] > cfg.swapHoldMs) this.parity[name] = false;
        if (this.parity[name]) {
          for (let k = 1; k < L.length; k++) {
            [meas[L[k]], meas[R[k]]] = [meas[R[k]], meas[L[k]]];
            [visArr[L[k]], visArr[R[k]]] = [visArr[R[k]], visArr[L[k]]];
          }
          swapped.push(name);
          this.swapCount++;
        }
      }
    }
    this.prevRaw = raw.map((_, i) => U(i));
    this.idHist.push({ t: frame.t, pts: meas.map((p) => [p[0], p[1]] as [number, number]) });
    while (this.idHist.length > 45 || (this.idHist.length && frame.t - this.idHist[0].t > 1000)) this.idHist.shift();

    // 3-4. gating + filtering
    const rejections: { index: number; reason: RejectReason }[] = [];
    const reliability: number[] = new Array(33).fill(0);
    const out: Point3[] = new Array(33);
    for (let i = 0; i < 33; i++) {
      const s = this.st[i];
      const m = meas[i];
      const v = visArr[i];
      const lostFor = frame.t - s.lastSeenT;
      if (v < cfg.minVisibility) {
        rejections.push({ index: i, reason: 'low_visibility' });
        const held = s.shown ?? m;
        out[i] = this.toNorm(held, S, a, raw[i].z, v);
        reliability[i] = 0;
        s.state = 'unknown';
        continue;
      }
      if (lostFor > cfg.lostResetMs && s.pos) {
        // controlled restart after a tracking loss
        s.fx.reset();
        s.fy.reset();
        s.fz.reset();
        s.pos = null;
        s.shown = null;
        s.prevRel = null;
        s.state = 'unknown';
        s.reacquireUntil = frame.t + 300;
        rejections.push({ index: i, reason: 'reacquired' });
      }
      s.lastSeenT = frame.t;
      if (s.pos) {
        const jump = dist(m, s.pos) / Math.max(dtFrame, 1 / 60);
        if (jump > cfg.maxSpeed && s.rejectCount < cfg.maxRejectFrames) {
          s.rejectCount++;
          rejections.push({ index: i, reason: 'jump' });
          out[i] = this.toNorm(s.shown ?? s.pos, S, a, raw[i].z, v);
          reliability[i] = 0.3;
          continue;
        }
        if (s.rejectCount >= cfg.maxRejectFrames) {
          // persistent new position: accept it as real and restart the filter there
          s.fx.reset();
          s.fy.reset();
        }
      }
      s.rejectCount = 0;
      const fx = s.fx.filter(m[0], frame.t, v);
      const fy = s.fy.filter(m[1], frame.t, v);
      const fz = s.fz.filter(raw[i].z, frame.t, v);
      if (s.pos && frame.t > s.lastT) {
        const dts = (frame.t - s.lastT) / 1000;
        s.absVel = [0.5 * ((fx - s.pos[0]) / dts) + 0.5 * s.absVel[0], 0.5 * ((fy - s.pos[1]) / dts) + 0.5 * s.absVel[1]];
      } else s.absVel = [0, 0];
      s.pos = [fx, fy];
      s.lastT = frame.t;
      reliability[i] = Math.min(1, (v - cfg.minVisibility) / (0.9 - cfg.minVisibility) * 0.5 + 0.5) * (frame.t < s.reacquireUntil ? 0.6 : 1);
      out[i] = { x: 0, y: 0, z: fz, visibility: v };
    }

    // 5. root motion (camera / whole body)
    const rootPts = ROOT.filter((i) => reliability[i] > 0 && this.st[i].pos);
    let root: [number, number] | null = null;
    if (rootPts.length >= 3) {
      root = [0, 0];
      for (const i of rootPts) {
        root[0] += this.st[i].pos![0] / rootPts.length;
        root[1] += this.st[i].pos![1] / rootPts.length;
      }
      if (this.rootPrev) {
        const dtr = Math.max(1e-3, (frame.t - this.rootT) / 1000);
        const sp = dist(root, this.rootPrev) / dtr;
        this.rootVel = 0.6 * sp + 0.4 * this.rootVel;
        this.rootVelVec = [0.6 * ((root[0] - this.rootPrev[0]) / dtr) + 0.4 * this.rootVelVec[0], 0.6 * ((root[1] - this.rootPrev[1]) / dtr) + 0.4 * this.rootVelVec[1]];
      }
      this.rootPrev = root;
      this.rootT = frame.t;
    }
    // camera motion = the whole picture moves coherently. Body movements (sit-to-stand, squat,
    // sway) move the trunk but not the feet, so they must not be mistaken for camera motion.
    let cameraMotion = false;
    if (this.rootVel > cfg.cameraMotionSpeed) {
      const feet = [LM.LEFT_ANKLE, LM.RIGHT_ANKLE, LM.LEFT_HEEL, LM.RIGHT_HEEL, LM.LEFT_FOOT_INDEX, LM.RIGHT_FOOT_INDEX].filter((i) => reliability[i] > 0 && this.st[i].pos);
      const rv = this.rootVelVec;
      const rn = Math.hypot(rv[0], rv[1]);
      if (feet.length >= 2 && rn > 1e-6) {
        const coherent = feet.filter((i) => {
          const v = this.st[i].absVel;
          const n = Math.hypot(v[0], v[1]);
          const cos = (v[0] * rv[0] + v[1] * rv[1]) / Math.max(1e-6, n * rn);
          return n > 0.6 * rn && n < 1.6 * rn && cos > 0.8;
        });
        cameraMotion = coherent.length >= Math.ceil(feet.length * 0.7);
      }
    }

    // 6. kinematics + still state + deadband display
    const tracks: LandmarkTrack[] = new Array(33);
    for (let i = 0; i < 33; i++) {
      const s = this.st[i];
      if (reliability[i] === 0 || !s.pos || !root) {
        tracks[i] = { rel: [0, 0], abs: [0, 0], vel: [0, 0], speed: 0, acc: 0, displacement: null, direction: 0, reliability: reliability[i], state: 'unknown', noise: Math.sqrt(s.noiseVar) };
        if (out[i] && out[i].x === 0 && out[i].y === 0 && s.pos) out[i] = this.toNorm(s.pos, S, a, out[i].z, out[i].visibility ?? 1);
        else if (out[i] && out[i].x === 0 && out[i].y === 0) out[i] = this.toNorm(meas[i], S, a, raw[i].z, visArr[i]);
        continue;
      }
      const rel: [number, number] = [s.pos[0] - root[0], s.pos[1] - root[1]];
      let speed = 0;
      if (s.prevRel) {
        const vx = (rel[0] - s.prevRel[0]) / dtFrame;
        const vy = (rel[1] - s.prevRel[1]) / dtFrame;
        const nv: [number, number] = [0.5 * vx + 0.5 * s.vel[0], 0.5 * vy + 0.5 * s.vel[1]];
        const acc = Math.hypot(nv[0] - s.vel[0], nv[1] - s.vel[1]) / dtFrame;
        s.acc = 0.5 * acc + 0.5 * s.acc;
        s.vel = nv;
        speed = Math.hypot(nv[0], nv[1]);
      }
      s.prevRel = rel;

      // calibration samples
      if (this.calibrating) this.calibrating.samples[i].push(rel);

      // robust per-landmark noise estimate from raw frame-to-frame differences (median based),
      // updated only while the landmark is not confirmed moving
      const rawRel: [number, number] = [meas[i][0] - root[0], meas[i][1] - root[1]];
      if (s.rawPrev && s.state !== 'moving') {
        s.diffs.push(dist(rawRel, s.rawPrev));
        if (s.diffs.length > 15) s.diffs.shift();
        if (s.diffs.length >= 5) {
          const med = [...s.diffs].sort((x, y) => x - y)[s.diffs.length >> 1];
          // median |d| of a 2D gaussian difference ~ 1.18 * sqrt(2) * sigma
          const sigma = med / 1.67;
          s.noiseVar = Math.min(Math.max(0.9 * s.noiseVar + 0.1 * sigma * sigma, cfg.stillMinNoise ** 2), cfg.stillMaxNoise ** 2);
        }
      }
      s.rawPrev = rawRel;
      s.window.push(rel);
      s.windowT.push(frame.t);
      while (s.window.length > 3 && frame.t - s.windowT[1] >= cfg.stillWindowMs && s.window.length > Math.min(cfg.stillWindow, 3)) {
        s.window.shift();
        s.windowT.shift();
      }

      // still/moving state machine with hysteresis (body-size normalised thresholds)
      const noise = Math.max(Math.sqrt(s.noiseVar), cfg.stillMinNoise);
      const exitThr = Math.max(cfg.stillExitK * noise, cfg.stillMinMove);
      if (s.state !== 'still') {
        let spread = Infinity;
        if (s.window.length >= 3 && frame.t - s.windowT[0] >= cfg.stillWindowMs) {
          const mx = s.window.reduce((q, p) => q + p[0], 0) / s.window.length;
          const my = s.window.reduce((q, p) => q + p[1], 0) / s.window.length;
          spread = Math.max(...s.window.map((p) => Math.hypot(p[0] - mx, p[1] - my)));
        }
        if (spread < 0.5 * exitThr) {
          s.state = 'still';
          const mx = s.window.reduce((q, p) => q + p[0], 0) / s.window.length;
          const my = s.window.reduce((q, p) => q + p[1], 0) / s.window.length;
          s.anchor = [mx, my];
          s.moveCount = 0;
        } else if (s.state === 'unknown') s.state = 'moving';
      } else {
        let d = dist(rel, s.anchor!);
        // cross-limb leakage compensation: while the contralateral partner moves, a small
        // displacement of this (still) landmark that is proportional and strongly correlated
        // to the partner's displacement is treated as estimator leakage, not real motion
        const pi = PARTNER[i];
        const ps = pi !== undefined ? this.st[pi] : null;
        if (cfg.leakMax > 0 && ps && ps.state === 'moving' && ps.anchor && ps.prevRel) {
          const dA: [number, number] = [ps.prevRel[0] - ps.anchor[0], ps.prevRel[1] - ps.anchor[1]];
          const dB: [number, number] = [rel[0] - s.anchor![0], rel[1] - s.anchor![1]];
          s.leakAB += dA[0] * dB[0] + dA[1] * dB[1];
          s.leakAA += dA[0] * dA[0] + dA[1] * dA[1];
          s.leakBB += dB[0] * dB[0] + dB[1] * dB[1];
          const c = s.leakAA > 1e-9 ? s.leakAB / s.leakAA : 0;
          const corr = s.leakAB / Math.sqrt(Math.max(1e-12, s.leakAA * s.leakBB));
          if (c > 0 && c <= cfg.leakMax && corr > 0.7) d = dist(dB, [c * dA[0], c * dA[1]]);
        } else {
          s.leakAB = s.leakAA = s.leakBB = 0;
        }
        s.moveCount = d > exitThr ? s.moveCount + 1 : 0;
        if (d > exitThr) s.moveSince ??= frame.t;
        else s.moveSince = null;
        // confirmed by time (frame-rate independent); a very large displacement confirms at once
        if (s.moveSince !== null && (frame.t - s.moveSince >= cfg.moveConfirmMs || d > 2.5 * exitThr || s.moveCount >= cfg.stillConfirmFrames)) {
          s.state = 'moving';
          s.moveSince = null;
          s.window = [];
          s.windowT = [];
        } else if (d < 0.5 * exitThr) {
          // very slow anchor follow (posture settling), never across the motion threshold
          s.anchor = [s.anchor![0] + 0.01 * (rel[0] - s.anchor![0]), s.anchor![1] + 0.01 * (rel[1] - s.anchor![1])];
        }
      }

      // displayed position: while still, a soft deadband around the stillness anchor hides the
      // estimator's slow wander; anything beyond the deadband is shown immediately, and once
      // motion is confirmed the point follows the filtered estimate directly
      const target = s.pos;
      if (s.state !== 'still' || cfg.deadbandK <= 0 || !s.anchor) s.shown = target;
      else {
        const db = Math.max(cfg.deadbandK * noise, cfg.deadbandFrac * exitThr);
        const anchorAbs: [number, number] = [s.anchor[0] + root[0], s.anchor[1] + root[1]];
        const dx = target[0] - anchorAbs[0];
        const dy = target[1] - anchorAbs[1];
        const dd = Math.hypot(dx, dy);
        const k = dd > db ? (dd - db) / dd : 0;
        s.shown = [anchorAbs[0] + dx * k, anchorAbs[1] + dy * k];
      }
      out[i] = this.toNorm(s.shown, S, a, out[i].z, out[i].visibility ?? 1);
      tracks[i] = {
        rel,
        abs: [s.pos[0] * S, s.pos[1] * S],
        vel: s.vel,
        speed,
        acc: s.acc,
        displacement: s.baseline ? dist(rel, s.baseline) : null,
        direction: (Math.atan2(s.vel[1], s.vel[0]) * 180) / Math.PI,
        reliability: reliability[i],
        state: s.state,
        noise,
      };
    }

    // finish calibration
    if (this.calibrating && frame.t >= this.calibrating.until) {
      this.calibrating.samples.forEach((smp, i) => {
        if (smp.length < 8) return;
        const mx = smp.reduce((q, p) => q + p[0], 0) / smp.length;
        const my = smp.reduce((q, p) => q + p[1], 0) / smp.length;
        const v = smp.reduce((q, p) => q + (p[0] - mx) ** 2 + (p[1] - my) ** 2, 0) / smp.length;
        this.st[i].noiseVar = Math.min(Math.max(v, cfg.stillMinNoise ** 2), cfg.stillMaxNoise ** 2);
        this.st[i].baseline = [mx, my];
      });
      this.calibrating = null;
    }

    // 7. segment length consistency
    for (const [p, q] of SEGMENTS) {
      if (reliability[p] === 0 || reliability[q] === 0) continue;
      const L = Math.hypot(out[p].x * a - out[q].x * a, out[p].y - out[q].y) / S;
      const key = p * 100 + q;
      const exp = this.segLen.get(key);
      if (exp !== undefined && Math.abs(L - exp) / exp > cfg.segmentJump && (this.segBad.get(key) ?? 0) < 4) {
        this.segBad.set(key, (this.segBad.get(key) ?? 0) + 1);
        reliability[p] = Math.min(reliability[p], 0.2);
        reliability[q] = Math.min(reliability[q], 0.2);
        rejections.push({ index: q, reason: 'segment_length' });
        tracks[q].reliability = 0.2;
      } else {
        // a length that persists for several frames is real (pose/perspective change): accept it
        this.segLen.set(key, exp === undefined || (this.segBad.get(key) ?? 0) >= 4 ? L : exp + 0.08 * (L - exp));
        this.segBad.set(key, 0);
      }
    }
    for (const sw of swapped) for (const i of sw === 'leg' ? LEG_L : ARM_L) rejections.push({ index: i, reason: 'lr_swap' });

    // expose reliability through visibility so downstream gating stays uniform
    const landmarks = out.map((p, i) => ({ ...p, visibility: Math.min(p.visibility ?? 1, reliability[i] === 0 ? 0 : Math.max(reliability[i], cfg.minVisibility)) }));
    const processingMs = (typeof performance !== 'undefined' ? performance.now() : 0) - t0;
    return { ...frame, landmarks, raw, reliability, tracks, bodyScale: S, globalSpeed: this.rootVel, cameraMotion, swapped, swapInfo, rejections, processingMs };
  }

  private toNorm(p: [number, number], S: number, a: number, z: number, v: number): Point3 {
    return { x: (p[0] * S) / a, y: p[1] * S, z, visibility: v };
  }
}

function dist(a: [number, number], b: [number, number]) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}
