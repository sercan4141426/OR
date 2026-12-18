import type { AngleSource, PoseFrame, Side, SideSetting } from './types';
import { getExercise, viewMatches, type ExerciseDef, type ExerciseId, type FormIssueId } from './exercises';
import { OneEuroFilter } from './filters';
import { RepCounter, type RepPhase, type RepRecord } from './repCounter';
import { visibilityOf } from './geometry';

export interface AnalyzerConfig {
  exerciseId: ExerciseId;
  side: SideSetting;
  targetAngle?: number;
  targetReps?: number;
  angleSource?: AngleSource;
  minVisibility?: number;
  /** Consecutive frames an issue must persist before it is reported. */
  issuePersistFrames?: number;
  /** Doctor-prescribed hold time (s) at the target; overrides the exercise default. */
  holdSec?: number;
  /** Disable smoothing (useful for diagnostics). */
  smoothing?: boolean;
}

export type AnalyzerEvent =
  | { type: 'rep'; rep: RepRecord }
  | { type: 'partial'; peakAngle: number }
  | { type: 'issue'; issue: FormIssueId }
  | { type: 'target_reached' }
  | { type: 'hold_start'; holdSec: number }
  | { type: 'hold_tick'; second: number }
  | { type: 'hold_done' }
  | { type: 'visibility_lost' }
  | { type: 'complete' };

export interface FrameAnalysis {
  t: number;
  visible: boolean;
  viewOk: boolean;
  rawAngle: number | null;
  angle: number | null;
  progress: number;
  phase: RepPhase;
  repCount: number;
  activeIssues: FormIssueId[];
  events: AnalyzerEvent[];
}

export interface SessionSummary {
  exerciseId: ExerciseId;
  side: SideSetting;
  angleSource: AngleSource;
  targetAngle: number;
  targetReps: number;
  durationSec: number;
  repCount: number;
  partialReps: number;
  reps: RepRecord[];
  /** Best angle of the whole session (max for increase, min for decrease exercises). */
  bestAngle: number | null;
  meanPeakAngle: number | null;
  targetHitRate: number;
  formIssueCounts: Partial<Record<FormIssueId, number>>;
  meanRepDurationSec: number | null;
  trackedRatio: number;
  qualityScore: number;
  /** Downsampled [seconds, angle] samples for charting. */
  timeline: [number, number][];
  /** Smallest / largest smoothed angle seen in the session (e.g. extension deficit at rest). */
  minAngle?: number | null;
  maxAngle?: number | null;
  /** 'guided' sessions have no angle data. */
  mode?: 'tracked' | 'guided';
}

export class ExerciseAnalyzer {
  readonly def: ExerciseDef;
  readonly side: Side;
  readonly targetAngle: number;
  readonly targetReps: number;
  readonly source: AngleSource;
  private readonly minVis: number;
  private readonly persist: number;
  private readonly filter: OneEuroFilter | null;
  private readonly counter: RepCounter;
  private readonly issueStreak = new Map<FormIssueId, number>();
  private readonly issueTotals = new Map<FormIssueId, number>();
  private readonly announced = new Set<FormIssueId>();
  private firstT: number | null = null;
  private lastT = 0;
  private frames = 0;
  private trackedFrames = 0;
  private wasVisible = true;
  private lastTimelineT = -Infinity;
  private timeline: [number, number][] = [];
  private lastAngle: number | null = null;
  private window: number[] = [];
  private holdStart: number | null = null;
  private holdTicks = 0;
  private holdDone = false;
  private targetAnnounced = false;
  private completeAnnounced = false;

  constructor(private cfg: AnalyzerConfig) {
    this.def = getExercise(cfg.exerciseId);
    this.side = cfg.side === 'bilateral' ? 'left' : cfg.side;
    this.targetAngle = cfg.targetAngle ?? this.def.defaultTarget;
    this.targetReps = cfg.targetReps ?? 10;
    this.source = cfg.angleSource ?? 'image2d';
    this.minVis = cfg.minVisibility ?? 0.5;
    this.persist = cfg.issuePersistFrames ?? 4;
    this.filter = cfg.smoothing === false ? null : new OneEuroFilter(1.2, 0.03);
    this.counter = new RepCounter({
      restAngle: this.def.restAngle,
      targetAngle: this.targetAngle,
      minRepMs: this.def.minRepMs,
    });
  }

  get repCount(): number {
    return this.counter.count;
  }

  /** Patient-specific resting angle (from the start-position check). */
  setRestAngle(angle: number): boolean {
    return this.counter.setRestAngle(angle);
  }

  get restAngle(): number {
    return this.counter.restAngle;
  }

  /** Flag an externally detected issue (e.g. stable limb moved) on the current repetition. */
  flagIssue(id: FormIssueId): void {
    this.counter.flag(id);
  }

  get phase(): RepPhase {
    return this.counter.currentPhase;
  }

  isVisible(frame: PoseFrame): boolean {
    return this.def.required(this.side).every((i) => visibilityOf(frame.landmarks[i]) >= this.minVis);
  }

  process(frame: PoseFrame): FrameAnalysis {
    if (this.firstT === null) this.firstT = frame.t;
    this.lastT = frame.t;
    this.frames++;
    const events: AnalyzerEvent[] = [];
    const visible = frame.landmarks.length >= 33 && this.isVisible(frame);

    if (!visible) {
      if (this.wasVisible) events.push({ type: 'visibility_lost' });
      this.wasVisible = false;
      return {
        t: frame.t,
        visible: false,
        viewOk: false,
        rawAngle: null,
        angle: this.lastAngle,
        progress: this.lastAngle === null ? 0 : this.counter.progressOf(this.lastAngle),
        phase: this.counter.currentPhase,
        repCount: this.counter.count,
        activeIssues: [],
        events,
      };
    }
    this.wasVisible = true;
    this.trackedFrames++;

    const raw = this.def.measure(frame, this.side, this.source);
    if (!Number.isFinite(raw)) {
      return {
        t: frame.t, visible: true, viewOk: false, rawAngle: null, angle: this.lastAngle,
        progress: 0, phase: this.counter.currentPhase, repCount: this.counter.count, activeIssues: [], events,
      };
    }
    const angle = this.filter ? this.filter.filter(raw, frame.t) : raw;
    this.lastAngle = angle;
    const viewOk = viewMatches(this.def, frame);

    const progress = this.counter.progressOf(angle);
    const activeIssues: FormIssueId[] = [];
    for (const check of this.def.formChecks) {
      const on = progress >= check.minProgress && check.test({ frame, side: this.side, source: this.source, progress });
      const streak = on ? (this.issueStreak.get(check.id) ?? 0) + 1 : 0;
      this.issueStreak.set(check.id, streak);
      if (streak >= this.persist) {
        activeIssues.push(check.id);
        this.counter.flag(check.id);
        if (!this.announced.has(check.id)) {
          this.announced.add(check.id);
          events.push({ type: 'issue', issue: check.id });
        }
      }
    }

    this.window.push(angle);
    if (this.window.length > 9) this.window.shift();
    const sorted = [...this.window].sort((x, y) => x - y);
    const median = sorted[sorted.length >> 1];
    const upd = this.counter.update(angle, frame.t, median);
    if (upd.phase === 'rest') this.announced.clear();
    if (!this.targetAnnounced && upd.phase !== 'rest' && upd.progress >= 0.95) {
      this.targetAnnounced = true;
      events.push({ type: 'target_reached' });
    }
    if (upd.phase === 'rest') this.targetAnnounced = false;
    // End-range hold counting (e.g. "hold for 3 seconds")
    const holdSec = this.cfg.holdSec ?? this.def.holdSec ?? 0;
    if (holdSec > 0) {
      const inHold = upd.phase !== 'rest' && upd.progress >= 0.85;
      if (inHold && this.holdStart === null && !this.holdDone) {
        this.holdStart = frame.t;
        this.holdTicks = 0;
        events.push({ type: 'hold_start', holdSec });
      } else if (inHold && this.holdStart !== null) {
        const sec = Math.floor((frame.t - this.holdStart) / 1000);
        if (sec > this.holdTicks && sec < holdSec) {
          this.holdTicks = sec;
          events.push({ type: 'hold_tick', second: sec });
        } else if (sec >= holdSec) {
          this.holdDone = true;
          this.holdStart = null;
          events.push({ type: 'hold_done' });
        }
      } else if (!inHold) {
        this.holdStart = null;
      }
      if (upd.phase === 'rest') this.holdDone = false;
    }
    if (upd.completed) {
      for (const issue of upd.completed.formIssues) {
        const id = issue as FormIssueId;
        this.issueTotals.set(id, (this.issueTotals.get(id) ?? 0) + 1);
      }
      if (upd.completed.tooFast) {
        this.issueTotals.set('too_fast', (this.issueTotals.get('too_fast') ?? 0) + 1);
        events.push({ type: 'issue', issue: 'too_fast' });
      }
      events.push({ type: 'rep', rep: upd.completed });
      if (!this.completeAnnounced && this.counter.count >= this.targetReps) {
        this.completeAnnounced = true;
        events.push({ type: 'complete' });
      }
    }
    if (upd.partial) events.push({ type: 'partial', peakAngle: upd.partial.peakAngle });

    const tSec = (frame.t - this.firstT) / 1000;
    if (tSec - this.lastTimelineT >= 0.2) {
      this.timeline.push([Math.round(tSec * 10) / 10, Math.round(angle * 10) / 10]);
      this.lastTimelineT = tSec;
    }

    return {
      t: frame.t,
      visible: true,
      viewOk,
      rawAngle: raw,
      angle,
      progress: upd.progress,
      phase: upd.phase,
      repCount: this.counter.count,
      activeIssues,
      events,
    };
  }

  summary(): SessionSummary {
    const reps = this.counter.reps;
    const inc = this.def.direction === 'increase';
    const peaks = reps.map((r) => r.peakAngle);
    const best = peaks.length ? (inc ? Math.max(...peaks) : Math.min(...peaks)) : null;
    const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
    const hit = reps.length ? reps.filter((r) => r.reachedTarget).length / reps.length : 0;
    const clean = reps.length ? reps.filter((r) => r.formIssues.length === 0).length / reps.length : 0;
    const tempo = reps.length ? reps.filter((r) => !r.tooFast).length / reps.length : 0;
    const romAchievement = reps.length ? Math.min(1, mean(reps.map((r) => Math.min(1, r.peakProgress)))!) : 0;
    const completion = Math.min(1, reps.length / Math.max(1, this.targetReps));
    const quality = reps.length
      ? Math.round(100 * (0.4 * romAchievement + 0.25 * clean + 0.15 * tempo + 0.2 * completion))
      : 0;
    const counts: Partial<Record<FormIssueId, number>> = {};
    for (const [k, v] of this.issueTotals) counts[k] = v;
    const r1 = (x: number | null) => (x === null ? null : Math.round(x * 10) / 10);
    return {
      exerciseId: this.def.id,
      side: this.cfg.side,
      angleSource: this.source,
      targetAngle: this.targetAngle,
      targetReps: this.targetReps,
      durationSec: this.firstT === null ? 0 : Math.round((this.lastT - this.firstT) / 100) / 10,
      repCount: reps.length,
      partialReps: this.counter.partialCount,
      reps: reps.map((r) => ({ ...r, peakAngle: r1(r.peakAngle)!, peakProgress: Math.round(r.peakProgress * 100) / 100 })),
      bestAngle: r1(best),
      meanPeakAngle: r1(mean(peaks)),
      targetHitRate: Math.round(hit * 100) / 100,
      formIssueCounts: counts,
      meanRepDurationSec: r1(mean(reps.map((r) => r.durationMs / 1000))),
      trackedRatio: this.frames ? Math.round((this.trackedFrames / this.frames) * 100) / 100 : 0,
      qualityScore: quality,
      timeline: this.timeline,
      minAngle: this.timeline.length ? Math.min(...this.timeline.map((x) => x[1])) : null,
      maxAngle: this.timeline.length ? Math.max(...this.timeline.map((x) => x[1])) : null,
      mode: 'tracked',
    };
  }
}
