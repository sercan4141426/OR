/**
 * Feedback scheduler: prioritises messages, avoids repeating the same message every frame,
 * enforces a minimum interval per message and a global gap between spoken messages.
 */
export type FeedbackLevel = 'safety' | 'reliability' | 'error' | 'correction' | 'guidance' | 'praise';

export const LEVEL_PRIORITY: Record<FeedbackLevel, number> = { safety: 0, reliability: 1, error: 2, correction: 3, guidance: 4, praise: 5 };

export interface FeedbackMessage {
  key: string;
  text: string;
  level: FeedbackLevel;
  t: number;
}

export interface FeedbackOptions {
  /** Minimum time before the same message can be spoken again. */
  repeatMs: number;
  /** Minimum gap between any two spoken messages (praise/counts excluded). */
  gapMs: number;
  /** How long a message stays on screen after it was last offered. */
  visibleMs: number;
}

export class FeedbackScheduler {
  private lastSpoken = new Map<string, number>();
  private lastAnySpoken = -1e9;
  private pending = new Map<string, FeedbackMessage>();
  private visible = new Map<string, FeedbackMessage>();

  constructor(private o: FeedbackOptions = { repeatMs: 7000, gapMs: 1800, visibleMs: 2500 }) {}

  /** Offer a message this frame (call every frame while the condition holds). */
  offer(key: string, text: string, level: FeedbackLevel, t: number) {
    const m = { key, text, level, t };
    this.visible.set(key, m);
    const last = this.lastSpoken.get(key) ?? -1e9;
    if (t - last >= this.o.repeatMs) this.pending.set(key, m);
  }

  /** Message to speak now (highest priority), or null. */
  next(t: number): FeedbackMessage | null {
    if (t - this.lastAnySpoken < this.o.gapMs) return null;
    let best: FeedbackMessage | null = null;
    for (const m of this.pending.values()) {
      if (t - m.t > 1000) continue; // stale: condition no longer offered
      if (!best || LEVEL_PRIORITY[m.level] < LEVEL_PRIORITY[best.level]) best = m;
    }
    if (!best) return null;
    this.pending.delete(best.key);
    this.lastSpoken.set(best.key, t);
    this.lastAnySpoken = t;
    return best;
  }

  /** Messages to display now, most important first (max n). */
  current(t: number, n = 2): FeedbackMessage[] {
    for (const [k, m] of this.visible) if (t - m.t > this.o.visibleMs) this.visible.delete(k);
    return [...this.visible.values()].sort((a, b) => LEVEL_PRIORITY[a.level] - LEVEL_PRIORITY[b.level] || b.t - a.t).slice(0, n);
  }

  /** Mark something as spoken out of band (e.g. rep counts) so the global gap is respected. */
  noteSpoken(t: number) {
    this.lastAnySpoken = t;
  }
}
