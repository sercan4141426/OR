/**
 * ExerciseEngine (v2): stabilizer + exercise analyzer + exercise-specific evaluation.
 *
 * - Landmarks are stabilised per joint before any measurement.
 * - Measurements are only taken when the chain is reliable; otherwise the engine reports
 *   "Ölçüm güvenilir değil" with a reason instead of a (possibly wrong) angle.
 * - Repetitions only start after a validated start position.
 * - The limb that should stay still is monitored independently; movement of it marks the
 *   repetition as faulty.
 * - A clinical state machine exposes Turkish states for the UI and voice feedback.
 */
import type { PoseFrame, Side } from '../types';
import { ExerciseAnalyzer, type AnalyzerConfig, type AnalyzerEvent, type FrameAnalysis, type SessionSummary } from '../analyzer';
import { FORM_MESSAGES, getExercise, type ExerciseDef, type FormIssueId } from '../exercises';
import { PoseStabilizer, DEFAULT_STABILIZER, type StabilizedFrame, type StabilizerConfig } from '../tracking/stabilizer';
import { specFor, type EvaluationSpec } from './specs';
import { FeedbackScheduler, type FeedbackMessage } from './feedback';
import { LM, idx } from '../landmarks';

export type EngineState =
  | 'preparing'
  | 'start_ok'
  | 'moving'
  | 'approaching'
  | 'target'
  | 'holding'
  | 'returning'
  | 'rep_ok'
  | 'rep_bad'
  | 'unreliable';

export const STATE_LABELS: Record<EngineState, string> = {
  preparing: 'Hazırlanıyor',
  start_ok: 'Başlangıç pozisyonu doğrulandı',
  moving: 'Hareket başladı',
  approaching: 'Hedef pozisyona yaklaşılıyor',
  target: 'Hedef pozisyon',
  holding: 'Bekleme',
  returning: 'Başlangıca dönüş',
  rep_ok: 'Doğru tekrar',
  rep_bad: 'Hatalı tekrar',
  unreliable: 'Ölçüm güvenilir değil',
};

export type UnreliableReason = 'body_not_visible' | 'camera_motion' | 'segment_glitch' | 'angle_out_of_range' | 'too_far' | 'too_close' | 'no_person';

export const UNRELIABLE_TEXT: Record<UnreliableReason, string> = {
  body_not_visible: 'Ölçüm yapılamıyor: gerekli eklemler görünmüyor. Tüm bacağınız kadrajda olsun.',
  camera_motion: 'Kamera hareket etti. Telefonu sabit bir yere koyun.',
  segment_glitch: 'Ölçüm yapılamıyor, lütfen pozisyonunuzu düzeltin.',
  angle_out_of_range: 'Ölçüm güvenilir değil, lütfen pozisyonunuzu düzeltin.',
  too_far: 'Kameraya biraz daha yaklaşın.',
  too_close: 'Kameraya biraz daha uzaklaşın.',
  no_person: 'Kişi algılanmadı. Kameranın karşısına geçin.',
};

/** Displacement (torso lengths) of a limb that should stay still before it counts as moved. */
export const STABLE_LIMIT = 0.12;
/** Fraction of the active limb's displacement tolerated on the stable limb (pose-model leakage). */
export const LEAK_TOLERANCE = 0.2;

/** Structured coaching events consumed by the voice coach (the engine itself never speaks). */
export type Cue =
  | { type: 'start_ok' }
  | { type: 'moving' }
  | { type: 'approaching' }
  | { type: 'target_reached' }
  | { type: 'limit_near' }
  | { type: 'limit_exceeded' }
  | { type: 'limit_critical' }
  | { type: 'stable_moved' }
  | { type: 'compensation'; issue: FormIssueId }
  | { type: 'rep_ok'; n: number }
  | { type: 'rep_bad'; n: number; issue?: FormIssueId }
  | { type: 'partial' }
  | { type: 'too_fast' }
  | { type: 'hold_start'; sec: number }
  | { type: 'hold_tick'; second: number }
  | { type: 'hold_done' }
  | { type: 'unreliable'; reason: UnreliableReason };

export type LimbMark = 'ok' | 'warn' | 'error' | 'unreliable' | 'stable' | 'neutral';

export interface EngineFrame {
  t: number;
  stab: StabilizedFrame | null;
  analysis: FrameAnalysis | null;
  state: EngineState;
  stateLabel: string;
  reliable: boolean;
  reason: UnreliableReason | null;
  /**
   * Set-up hint: 'far_side' = side view with the measured leg on the far side of the camera
   * (model visibility of that leg is clearly lower than of the other leg).
   */
  hint?: 'far_side' | null;
  /** 0..1 confidence of the current measurement (chain reliability). */
  confidence: number;
  angle: number | null;
  correctReps: number;
  faultyReps: number;
  marks: LimbMark[];
  stableLimbStill: boolean | null;
  feedback: FeedbackMessage[];
  speak: FeedbackMessage | null;
  events: AnalyzerEvent[];
  repElapsedMs: number | null;
  cues: Cue[];
  /** Measured angle is beyond the doctor's safety limit (confirmed). */
  limitExceeded: boolean;
}

export interface EngineConfig extends AnalyzerConfig {
  /** null = raw landmarks (v1 behaviour, for comparisons). */
  stabilizer?: StabilizerConfig | null;
  requireStartPosition?: boolean;
  /** Doctor-set safety limits for the measured angle (independent from the target). */
  limitMax?: number;
  limitMin?: number;
}

export interface EngineSummary extends SessionSummary {
  correctReps: number;
  faultyReps: number;
  unreliableRatio: number;
  stableLimbViolations: number;
}

export class ExerciseEngine {
  readonly def: ExerciseDef;
  readonly spec: EvaluationSpec;
  readonly side: Side;
  readonly analyzer: ExerciseAnalyzer;
  readonly stabilizer: PoseStabilizer | null;
  private readonly fb = new FeedbackScheduler();
  private ready: boolean;
  private readyCount = 0;
  private restSamples: number[] = [];
  private unreliableCount = 0;
  private frames = 0;
  private unreliableFrames = 0;
  private correct = 0;
  private faulty = 0;
  private stableViolations = 0;
  private stableMoveCount = 0;
  private stableFlagged = false;
  private transient: { state: EngineState; until: number } | null = null;
  private holding = false;
  private lastAspect: number | null = null;
  private restSince: number | null = null;
  private repStart: number | null = null;
  private mirrorSuspect = 0;
  private stableRef: Map<number, [number, number]> | null = null;
  private cues: Cue[] = [];
  private repFlags = { approaching: false, near: false, exceeded: false, critical: false };
  private beyondCount = 0;
  private criticalCount = 0;
  private wasMoving = false;

  constructor(private cfg: EngineConfig) {
    this.def = getExercise(cfg.exerciseId);
    this.spec = specFor(cfg.exerciseId);
    this.side = cfg.side === 'bilateral' ? 'left' : cfg.side;
    this.stabilizer = cfg.stabilizer === null ? null : new PoseStabilizer(cfg.stabilizer ?? DEFAULT_STABILIZER);
    // The engine already gates reliability on the stabiliser's visibility threshold; the analyzer
    // must not use a stricter one, or the angle is shown while repetitions are never counted.
    this.analyzer = new ExerciseAnalyzer({ ...cfg, minVisibility: cfg.minVisibility ?? (this.stabilizer ? this.stabilizer.cfg.minVisibility : 0.5) });
    this.ready = cfg.requireStartPosition === false;
  }

  calibrate(t: number, ms = 2000) {
    this.stabilizer?.startCalibration(t, ms);
  }

  /** Process a frame; pass null when no person was detected. */
  private farSideFrames = 0;
  /** Detects a side view where the measured limb is turned away from the camera (debounced). */
  private sideHint(stab: StabilizedFrame): 'far_side' | null {
    if (this.def.view !== 'side' || this.def.sideMode === 'bilateral') return null;
    const vis = (i: number) => stab.raw[i]?.visibility ?? 0;
    const mine = this.def.chain(this.side).filter((i) => i !== LM.LEFT_HIP && i !== LM.RIGHT_HIP);
    const other = mine.map((i) => (i % 2 === 1 ? i + 1 : i - 1));
    const a = mine.reduce((q, i) => q + vis(i), 0) / mine.length;
    const b = other.reduce((q, i) => q + vis(i), 0) / other.length;
    this.farSideFrames = b > 0.75 && a < b - 0.2 ? Math.min(60, this.farSideFrames + 1) : Math.max(0, this.farSideFrames - 2);
    return this.farSideFrames >= 30 ? 'far_side' : null;
  }

  process(input: PoseFrame | null): EngineFrame {
    const t = input?.t ?? 0;
    this.frames++;
    this.cues = [];
    if (!input) return this.unreliable(t, null, 'no_person', []);

    // orientation / resolution change (e.g. phone rotated): restart tracking cleanly
    if (this.lastAspect !== null && Math.abs(input.aspect - this.lastAspect) / this.lastAspect > 0.05) this.stabilizer?.reset();
    this.lastAspect = input.aspect;

    const stab: StabilizedFrame = this.stabilizer ? this.stabilizer.process(input) : rawAsStabilized(input);
    const frame: PoseFrame = { t: stab.t, landmarks: stab.landmarks, world: stab.world, aspect: stab.aspect };

    // --- reliability gates ---
    const chain = this.def.chain(this.side);
    const required = this.def.required(this.side);
    const rel = (i: number) => stab.reliability[i] ?? 0;
    const confidence = Math.min(...chain.map(rel));
    let reason: UnreliableReason | null = null;
    if (required.some((i) => rel(i) === 0)) reason = 'body_not_visible';
    else if (stab.cameraMotion) reason = 'camera_motion';
    else if (chain.some((i) => rel(i) < 0.25)) reason = 'segment_glitch';
    const size = bodyHeight(stab);
    if (!reason && size !== null && size < 0.2) reason = 'too_far';
    if (!reason && nearEdge(stab, required)) reason = 'too_close';

    let measured: number | null = null;
    if (!reason) {
      measured = this.def.measure(frame, this.side, this.cfg.angleSource ?? 'image2d');
      if (!Number.isFinite(measured) || measured < this.spec.limits[0] || measured > this.spec.limits[1]) reason = 'angle_out_of_range';
    }
    if (reason) {
      this.unreliableCount++;
      return this.unreliable(t, stab, reason, [], confidence);
    }
    this.unreliableCount = 0;

    // mirrored-input heuristic for front views (face visible but left/right order inverted)
    if (this.def.view === 'front' && rel(LM.NOSE) > 0 && rel(LM.LEFT_SHOULDER) > 0 && rel(LM.RIGHT_SHOULDER) > 0) {
      this.mirrorSuspect = stab.landmarks[LM.LEFT_SHOULDER].x < stab.landmarks[LM.RIGHT_SHOULDER].x ? this.mirrorSuspect + 1 : 0;
      if (this.mirrorSuspect > 30) this.fb.offer('mirror', 'Görüntü aynalanmış ya da kameraya sırtınız dönük görünüyor; sağ ve sol karışabilir.', 'reliability', t);
    }

    // --- start position validation ---
    const progressNow = (measured! - this.def.restAngle) / (this.analyzer.targetAngle - this.def.restAngle);
    if (!this.ready) {
      const chainStill = chain.every((i) => stab.tracks[i]?.state !== 'moving' || !this.stabilizer);
      // Textbook start (progress < 0.25) is confirmed after 10 still frames. A patient whose own
      // resting angle is further away (e.g. extension deficit after TKA, 2D perspective) is accepted
      // after ~1 s of stillness up to 45 % of the range, and that angle becomes the baseline.
      this.readyCount = progressNow < 0.45 && chainStill ? this.readyCount + 1 : 0;
      this.restSamples = this.readyCount ? [...this.restSamples.slice(-29), measured!] : [];
      const spread = this.restSamples.length ? Math.max(...this.restSamples) - Math.min(...this.restSamples) : Infinity;
      const okTextbook = progressNow < 0.25 && this.readyCount >= 10;
      const okPersonal = this.readyCount >= 30 && spread < 6;
      if (okTextbook || okPersonal) {
        const sorted = [...this.restSamples].sort((a, b) => a - b);
        const personal = sorted[sorted.length >> 1];
        const personalProgress = (personal - this.def.restAngle) / (this.analyzer.targetAngle - this.def.restAngle);
        if (personalProgress > 0.1) this.analyzer.setRestAngle(personal);
        this.ready = true;
        this.cues.push({ type: 'start_ok' });
        this.fb.offer('start_ok', `Başlangıç pozisyonu doğru. ${this.spec.cues.move(this.side)}`, 'guidance', t);
      } else {
        this.fb.offer('start', this.spec.cues.start, 'guidance', t);
        return this.output(t, stab, null, 'preparing', confidence, measured, []);
      }
    }

    // --- analysis ---
    const analysis = this.analyzer.process(frame);
    const events = analysis.events;
    const moving = analysis.phase !== 'rest';
    if (moving && !this.wasMoving) {
      this.cues.push({ type: 'moving' });
      this.repFlags = { approaching: false, near: false, exceeded: false, critical: false };
    }
    this.wasMoving = moving;
    if (moving && analysis.progress >= 0.75 && analysis.progress < 0.95 && !this.repFlags.approaching) {
      this.repFlags.approaching = true;
      this.cues.push({ type: 'approaching' });
    }
    // doctor-defined safety limit (only on reliable measurements)
    const ang = analysis.angle;
    if (ang !== null && (this.cfg.limitMax !== undefined || this.cfg.limitMin !== undefined)) {
      const beyond = Math.max(this.cfg.limitMax !== undefined ? ang - this.cfg.limitMax : -Infinity, this.cfg.limitMin !== undefined ? this.cfg.limitMin - ang : -Infinity);
      if (beyond > -5 && !this.repFlags.near && beyond <= 0) {
        this.repFlags.near = true;
        this.cues.push({ type: 'limit_near' });
      }
      this.beyondCount = beyond > 0 ? this.beyondCount + 1 : 0;
      this.criticalCount = beyond > 10 ? this.criticalCount + 1 : 0;
      if (this.beyondCount >= 3 && !this.repFlags.exceeded) {
        this.repFlags.exceeded = true;
        this.cues.push({ type: 'limit_exceeded' });
        this.analyzer.flagIssue('limit_exceeded');
      }
      if (this.criticalCount >= 8 && !this.repFlags.critical) {
        this.repFlags.critical = true;
        this.cues.push({ type: 'limit_critical' });
      }
    }

    // stable limb monitoring (independent tracks): displacement since the repetition started,
    // normalised by body size, confirmed over several frames
    const stablePts = this.spec.stableLandmarks(this.side).filter((i) => rel(i) > 0);
    let stableStill: boolean | null = null;
    if (this.stabilizer && stablePts.length) {
      // the moving leg's ankle: pose models leak part of its motion into the other leg's estimate
      const act = idx(this.side, 'ankle');
      const actTracked = !stablePts.includes(act) && rel(act) > 0;
      if (analysis.phase === 'rest' || !this.stableRef) {
        this.stableRef = new Map([...stablePts, ...(actTracked ? [act] : [])].map((i) => [i, [...stab.tracks[i].abs] as [number, number]]));
      }
      const sc = stab.bodyScale || 1;
      const disp = (i: number) => {
        const ref = this.stableRef!.get(i);
        if (!ref) return 0;
        const tr = stab.tracks[i];
        return Math.hypot(tr.abs[0] - ref[0], tr.abs[1] - ref[1]) / sc;
      };
      // camera frame (camera is fixed; camera motion makes the frame unreliable anyway): a planted
      // foot must not move in the image, even when the pelvis moves (squat, sit-to-stand).
      // Tolerance grows with the active limb's travel to absorb model leakage (not real motion).
      const allowed = STABLE_LIMIT + (actTracked ? LEAK_TOLERANCE * disp(act) : 0);
      const moved = stablePts.filter((i) => disp(i) > allowed);
      stableStill = moved.length === 0;
      this.stableMoveCount = moved.length ? this.stableMoveCount + 1 : 0;
      if (this.stableMoveCount >= 4 && analysis.phase !== 'rest') {
        this.analyzer.flagIssue('stable_limb_moved');
        if (!this.stableFlagged) {
          this.stableFlagged = true;
          this.stableViolations++;
          this.cues.push({ type: 'stable_moved' });
        }
        this.fb.offer('stable', this.spec.cues.stable(this.side), 'correction', t);
      }
    }

    // events -> correct / faulty reps + feedback
    for (const e of events) {
      if (e.type === 'rep') {
        const bad = e.rep.formIssues.some((i) => i === 'stable_limb_moved' || this.spec.critical.includes(i as FormIssueId));
        if (bad) {
          this.faulty++;
          this.transient = { state: 'rep_bad', until: t + 900 };
          const first = e.rep.formIssues[0] as FormIssueId;
          this.fb.offer('rep_bad', `Hatalı tekrar: ${FORM_MESSAGES[first] ?? ''}`, 'error', t);
          this.cues.push({ type: 'rep_bad', n: e.rep.index, issue: first });
        } else {
          this.correct++;
          this.transient = { state: 'rep_ok', until: t + 900 };
          this.cues.push({ type: 'rep_ok', n: e.rep.index });
        }
        if (e.rep.tooFast) {
          this.fb.offer('fast', 'Hareketi biraz daha yavaş yapın.', 'correction', t);
          this.cues.push({ type: 'too_fast' });
        }
        this.stableFlagged = false;
        this.repStart = null;
      } else if (e.type === 'issue' && e.issue !== 'too_fast') {
        this.fb.offer(`issue_${e.issue}`, FORM_MESSAGES[e.issue], 'correction', t);
        this.cues.push({ type: 'compensation', issue: e.issue });
      } else if (e.type === 'partial') {
        this.fb.offer('partial', 'Hareket yarıda kaldı.', 'correction', t);
        this.cues.push({ type: 'partial' });
      } else if (e.type === 'target_reached') this.cues.push({ type: 'target_reached' });
      else if (e.type === 'hold_tick') this.cues.push({ type: 'hold_tick', second: e.second });
      else if (e.type === 'hold_start') {
        this.holding = true;
        this.cues.push({ type: 'hold_start', sec: e.holdSec });
      } else if (e.type === 'hold_done') {
        this.cues.push({ type: 'hold_done' });
        this.holding = false;
        this.fb.offer('back', this.spec.cues.back, 'guidance', t);
      }
    }
    for (const id of analysis.activeIssues) this.fb.offer(`issue_${id}`, FORM_MESSAGES[id], 'correction', t);

    // state machine
    let state: EngineState;
    if (this.transient && t < this.transient.until) state = this.transient.state;
    else if (analysis.phase === 'rest') state = 'start_ok';
    else if (analysis.phase === 'returning') state = 'returning';
    else if (this.holding) state = 'holding';
    else if (analysis.progress >= 0.9) state = 'target';
    else if (analysis.progress >= 0.6) state = 'approaching';
    else state = 'moving';
    if (analysis.phase !== 'rest') {
      this.holding = this.holding && analysis.progress >= 0.85;
      if (this.repStart === null) this.repStart = t;
      this.restSince = null;
    } else {
      this.holding = false;
      if (this.restSince === null) this.restSince = t;
      if (t - this.restSince > 6000) this.fb.offer('move', this.spec.cues.move(this.side), 'guidance', t);
    }
    return this.output(t, stab, analysis, state, confidence, analysis.angle, events, stableStill);
  }

  private unreliable(t: number, stab: StabilizedFrame | null, reason: UnreliableReason, events: AnalyzerEvent[], confidence = 0): EngineFrame {
    this.unreliableFrames++;
    if (this.unreliableCount >= 8 || reason === 'no_person') {
      this.fb.offer(`unrel_${reason}`, UNRELIABLE_TEXT[reason], 'reliability', t);
      if (this.unreliableCount === 8 || this.unreliableCount % 150 === 0) this.cues.push({ type: 'unreliable', reason });
    }
    return this.output(t, stab, null, 'unreliable', confidence, null, events, null, reason);
  }

  private output(t: number, stab: StabilizedFrame | null, analysis: FrameAnalysis | null, state: EngineState, confidence: number, angle: number | null, events: AnalyzerEvent[], stableStill: boolean | null = null, reason: UnreliableReason | null = null): EngineFrame {
    const marks: LimbMark[] = new Array(33).fill('neutral');
    if (stab) {
      const chain = this.def.chain(this.side);
      const stablePts = this.spec.stableLandmarks(this.side);
      for (let i = 0; i < 33; i++) if ((stab.reliability[i] ?? 0) === 0) marks[i] = 'unreliable';
      for (const i of stablePts) if (marks[i] !== 'unreliable') marks[i] = stableStill === false ? 'error' : 'stable';
      const issues = analysis?.activeIssues ?? [];
      const critical = issues.some((i) => this.spec.critical.includes(i));
      for (const i of chain) {
        if (marks[i] === 'unreliable' || state === 'unreliable') marks[i] = 'unreliable';
        else marks[i] = critical ? 'error' : issues.length ? 'warn' : 'ok';
      }
    }
    const speak = this.fb.next(t);
    return {
      t,
      stab,
      analysis,
      state,
      stateLabel: STATE_LABELS[state],
      reliable: state !== 'unreliable',
      reason,
      hint: stab ? this.sideHint(stab) : null,
      confidence,
      angle,
      correctReps: this.correct,
      faultyReps: this.faulty,
      marks,
      stableLimbStill: stableStill,
      feedback: this.fb.current(t),
      speak,
      events,
      repElapsedMs: this.repStart === null ? null : t - this.repStart,
      cues: this.cues,
      limitExceeded: this.beyondCount >= 3,
    };
  }

  /** Tell the scheduler something was spoken outside it (rep counts), to keep gaps. */
  noteSpoken(t: number) {
    this.fb.noteSpoken(t);
  }

  summary(): EngineSummary {
    return {
      ...this.analyzer.summary(),
      correctReps: this.correct,
      faultyReps: this.faulty,
      unreliableRatio: this.frames ? Math.round((this.unreliableFrames / this.frames) * 100) / 100 : 0,
      stableLimbViolations: this.stableViolations,
    };
  }
}

function rawAsStabilized(f: PoseFrame): StabilizedFrame {
  const reliability = f.landmarks.map((p) => ((p.visibility ?? 1) >= 0.5 ? 1 : 0));
  return {
    ...f,
    raw: f.landmarks,
    reliability,
    tracks: f.landmarks.map(() => ({ rel: [0, 0], abs: [0, 0], vel: [0, 0], speed: 0, acc: 0, displacement: null, direction: 0, reliability: 1, state: 'unknown', noise: 0 })),
    bodyScale: 0,
    globalSpeed: 0,
    cameraMotion: false,
    swapped: [],
    rejections: [],
    processingMs: 0,
  };
}

/** Vertical extent of the reliable landmarks (normalized), or null. */
function bodyHeight(s: StabilizedFrame): number | null {
  const ys = s.landmarks.filter((_, i) => i >= 11 && s.reliability[i] > 0).map((p) => p.y);
  const xs = s.landmarks.filter((_, i) => i >= 11 && s.reliability[i] > 0).map((p) => p.x);
  if (ys.length < 6) return null;
  return Math.max(Math.max(...ys) - Math.min(...ys), (Math.max(...xs) - Math.min(...xs)) * s.aspect * 0.75);
}

function nearEdge(s: StabilizedFrame, idxs: number[]): boolean {
  return idxs.some((i) => {
    const p = s.landmarks[i];
    return p.x < 0.01 || p.x > 0.99 || p.y < 0.01 || p.y > 0.99;
  });
}
