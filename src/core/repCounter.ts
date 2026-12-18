/**
 * Hysteresis state machine that turns a joint-angle signal into repetitions.
 * Works in "progress" space: 0 = rest angle, 1 = target angle, so the same logic
 * handles increasing and decreasing movements and patient-specific targets.
 */
export type RepPhase = 'rest' | 'moving' | 'returning';

export interface RepRecord {
  index: number;
  startMs: number;
  peakMs: number;
  endMs: number;
  durationMs: number;
  /** Best angle reached during the repetition (max for increase, min for decrease). */
  peakAngle: number;
  peakProgress: number;
  reachedTarget: boolean;
  formIssues: string[];
  tooFast: boolean;
}

export interface RepCounterConfig {
  restAngle: number;
  targetAngle: number;
  /** Progress needed to start a repetition. */
  startThreshold?: number;
  /** Progress below which the repetition is considered finished. */
  endThreshold?: number;
  /** Minimum peak progress for a repetition to be counted (smaller ones are "partial"). */
  minCountProgress?: number;
  /** Progress counted as reaching the target (allows small tolerance). */
  targetTolerance?: number;
  minRepMs: number;
  /** Ignore movements shorter than this (noise spikes). */
  debounceMs?: number;
}

export interface RepUpdate {
  phase: RepPhase;
  progress: number;
  completed?: RepRecord;
  partial?: { peakAngle: number; peakProgress: number };
}

export class RepCounter {
  private phase: RepPhase = 'rest';
  private startMs = 0;
  private peakMs = 0;
  private peakAngle = 0;
  private peakProgress = 0;
  private issues = new Set<string>();
  readonly reps: RepRecord[] = [];
  partialCount = 0;

  private readonly start: number;
  private readonly end: number;
  private readonly minCount: number;
  private readonly tol: number;
  private readonly debounce: number;

  constructor(private cfg: RepCounterConfig) {
    this.start = cfg.startThreshold ?? 0.3;
    this.end = cfg.endThreshold ?? 0.15;
    this.minCount = cfg.minCountProgress ?? 0.5;
    this.tol = cfg.targetTolerance ?? 0.95;
    this.debounce = cfg.debounceMs ?? 300;
    if (Math.abs(cfg.targetAngle - cfg.restAngle) < 5) {
      throw new Error('Hedef açı ile başlangıç açısı arasında en az 5° fark olmalı.');
    }
  }

  /**
   * Use the patient's own resting angle (measured while still) instead of the textbook one.
   * Only while at rest; must stay ≥ 5° away from the target.
   */
  setRestAngle(angle: number): boolean {
    if (this.phase !== 'rest' || Math.abs(this.cfg.targetAngle - angle) < 5) return false;
    this.cfg = { ...this.cfg, restAngle: angle };
    return true;
  }

  get restAngle(): number {
    return this.cfg.restAngle;
  }

  get count(): number {
    return this.reps.length;
  }

  get currentPhase(): RepPhase {
    return this.phase;
  }

  progressOf(angle: number): number {
    return (angle - this.cfg.restAngle) / (this.cfg.targetAngle - this.cfg.restAngle);
  }

  /** Mark a form issue observed during the current repetition. */
  flag(issue: string): void {
    if (this.phase !== 'rest') this.issues.add(issue);
  }

  /**
   * @param angle smoothed angle used for state transitions
   * @param peakAngle optional robust estimate (e.g. moving median) used to record the peak;
   *   avoids the upward bias of taking the maximum of a noisy signal.
   */
  update(angle: number, tMs: number, peakAngle: number = angle): RepUpdate {
    const p = this.progressOf(angle);
    const pp = this.progressOf(peakAngle);
    const out: RepUpdate = { phase: this.phase, progress: p };

    switch (this.phase) {
      case 'rest':
        if (p >= this.start) {
          this.phase = 'moving';
          this.startMs = tMs;
          this.peakMs = tMs;
          this.peakAngle = peakAngle;
          this.peakProgress = pp;
          this.issues.clear();
        }
        break;
      case 'moving':
      case 'returning':
        if (pp > this.peakProgress) {
          this.peakProgress = pp;
          this.peakAngle = peakAngle;
          this.peakMs = tMs;
          this.phase = 'moving';
        } else if (p < this.peakProgress - 0.1) {
          this.phase = 'returning';
        }
        if (p <= this.end) {
          const duration = tMs - this.startMs;
          if (duration >= this.debounce && this.peakProgress >= this.minCount) {
            const rec: RepRecord = {
              index: this.reps.length + 1,
              startMs: this.startMs,
              peakMs: this.peakMs,
              endMs: tMs,
              durationMs: duration,
              peakAngle: this.peakAngle,
              peakProgress: this.peakProgress,
              reachedTarget: this.peakProgress >= this.tol,
              formIssues: [...this.issues],
              tooFast: duration < this.cfg.minRepMs,
            };
            this.reps.push(rec);
            out.completed = rec;
          } else if (duration >= this.debounce) {
            this.partialCount++;
            out.partial = { peakAngle: this.peakAngle, peakProgress: this.peakProgress };
          }
          this.phase = 'rest';
          this.issues.clear();
        }
        break;
    }
    out.phase = this.phase;
    return out;
  }
}
