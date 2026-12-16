import { useEffect, useMemo, useRef } from 'react';
import { generateSequence } from '../../core/synthetic';
import { isGuided, type ExerciseDef } from '../../core/exercises';
import { REGIONS } from '../../core/regions';
import type { Side } from '../../core/types';
import { drawMannequin } from './drawPose';

function demoSequence(def: ExerciseDef, side: Side, target?: number) {
  if (isGuided(def)) {
    const hold = Math.min(def.guided!.holdSec, 3);
    return generateSequence({ exerciseId: def.id, side, reps: 1, peak: 1, rest: 0, repSec: 2 + hold, holdSec: hold, restSec: 0.8, leadInSec: 0.5, aspect: 4 / 3, fps: 30 });
  }
  const peak = target ?? def.defaultTarget;
  return generateSequence({ exerciseId: def.id, side, reps: 1, peak, repSec: 3 + (def.holdSec ?? 0), holdSec: def.holdSec ?? 0.4, restSec: 0.8, leadInSec: 0.5, aspect: 4 / 3, fps: 30 });
}

/** Animated (or static thumbnail) demonstration of an exercise on a mannequin. */
export function ExercisePreview({ def, side = 'right', target, height = 200, animate = true }: { def: ExerciseDef; side?: Side; target?: number; height?: number; animate?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const seq = useMemo(() => demoSequence(def, side, target), [def, side, target]);
  const color = REGIONS[def.region].color;

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(c.clientWidth * dpr);
    c.height = Math.round(c.clientHeight * dpr);
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const chain = def.chain(side);
    const draw = (i: number) => drawMannequin(ctx, seq.frames[i], { aspect: 4 / 3, highlight: chain, color });
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!animate || reduce) {
      // static thumbnail at the end of the movement
      let best = 0;
      seq.trueAngles.forEach((a, i) => {
        if (isGuided(def) || def.direction === 'increase' ? a > seq.trueAngles[best] : a < seq.trueAngles[best]) best = i;
      });
      draw(isGuided(def) ? Math.floor(seq.frames.length * 0.55) : best);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const span = seq.frames[seq.frames.length - 1].t + 400;
    const tick = () => {
      const t = (performance.now() - t0) % span;
      const i = Math.min(seq.frames.length - 1, Math.floor((t / 1000) * 30));
      draw(i);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [seq, def, side, color, animate]);

  return <canvas ref={ref} className="preview" style={{ width: '100%', height }} aria-label={`${def.name} hareket gösterimi`} role="img" />;
}
