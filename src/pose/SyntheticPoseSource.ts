import { generateSequence, type SequenceOptions } from '../core/synthetic';
import type { PoseCallback, PoseSource } from './PoseSource';

/** Plays a synthetic landmark sequence in real time (no camera required). */
export class SyntheticPoseSource implements PoseSource {
  readonly kind = 'synthetic' as const;
  readonly mirrored = false;
  private timer = 0;
  private running = false;

  constructor(private opts: SequenceOptions, private speed = 1, private loop = true) {}

  async start(onFrame: PoseCallback): Promise<void> {
    this.running = true;
    let seed = this.opts.seed ?? 1;
    let seq = generateSequence({ ...this.opts, seed });
    let i = 0;
    const t0 = performance.now();
    let offset = 0;
    const tick = () => {
      if (!this.running) return;
      const elapsed = (performance.now() - t0) * this.speed;
      while (i < seq.frames.length && seq.frames[i].t - seq.frames[0].t + offset <= elapsed) {
        const f = seq.frames[i];
        onFrame({ ...f, t: t0 + (f.t - seq.frames[0].t + offset) / this.speed });
        i++;
      }
      if (i >= seq.frames.length) {
        if (!this.loop) return;
        offset += seq.frames[seq.frames.length - 1].t - seq.frames[0].t + 33;
        seed++;
        seq = generateSequence({ ...this.opts, seed });
        i = 0;
      }
      this.timer = window.setTimeout(tick, 16);
    };
    tick();
  }

  stop(): void {
    this.running = false;
    clearTimeout(this.timer);
  }
}
