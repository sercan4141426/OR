import { useEffect, useMemo, useRef, useState } from 'react';
import { generateSequence } from '../../core/synthetic';
import { isGuided, type ExerciseDef } from '../../core/exercises';
import { specFor } from '../../core/engine/specs';
import { REGIONS } from '../../core/regions';
import type { Side } from '../../core/types';
import type { Avatar3D, AvatarStyle, ViewName } from './Avatar3D';
import { narrate } from '../../platform/voice';
import { narrationFor } from '../components/ExerciseIntro';

function demo(def: ExerciseDef, side: Side, target?: number) {
  const guided = isGuided(def);
  const hold = guided ? Math.min(def.guided!.holdSec, 3) : def.holdSec ?? 0.6;
  return generateSequence({
    exerciseId: def.id,
    side,
    reps: 1,
    peak: guided ? 1 : target ?? def.defaultTarget,
    rest: guided ? 0 : undefined,
    repSec: 2.6 + hold,
    holdSec: hold,
    restSec: 1,
    leadInSec: 0.8,
    fps: 30,
  });
}

function styleFor(def: ExerciseDef, side: Side): AvatarStyle {
  const spec = specFor(def.id);
  const legs = def.region !== 'omuz' && def.region !== 'dirsek';
  const bilateral = def.sideMode === 'bilateral';
  return {
    activeColor: REGIONS[def.region].color,
    activeGroup: legs ? (bilateral ? 'both_legs' : `${side}_leg`) : `${side}_arm`,
    stableGroup: legs && !bilateral && spec.stableLandmarks(side).length ? (side === 'left' ? 'right_leg' : 'left_leg') : 'none',
  };
}

/**
 * Reference demonstration panel: 3D avatar playing the correct movement in a loop, independent
 * of the camera analysis (the patient is never judged against the video's timing).
 */
export function ReferencePanel({ def, side, target, compact = false, pip = false }: { def: ExerciseDef; side: Side; target?: number; compact?: boolean; pip?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const avatarRef = useRef<Avatar3D | null>(null);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [view, setView] = useState<ViewName>(def.view === 'front' ? 'front' : 'side');
  const [freeze, setFreeze] = useState<'start' | 'end' | null>(null);
  const [ghost, setGhost] = useState(true);
  const [failed, setFailed] = useState(false);
  const [narr, setNarr] = useState(-1);
  const stopNarr = useRef<(() => void) | null>(null);
  const seq = useMemo(() => demo(def, side, target), [def, side, target]);
  const frames = useMemo(() => seq.frames.map((f) => f.world!), [seq]);
  const endIdx = useMemo(() => {
    let best = 0;
    seq.trueAngles.forEach((a, i) => {
      const better = isGuided(def) || def.direction === 'increase' ? a > seq.trueAngles[best] : a < seq.trueAngles[best];
      if (better) best = i;
    });
    return isGuided(def) ? Math.floor(frames.length * 0.5) : best;
  }, [seq, def, frames.length]);
  const spec = specFor(def.id);
  const [ready, setReady] = useState(false);
  const state = useRef({ t: 0, last: performance.now(), playing, speed, freeze });
  state.current.playing = playing;
  state.current.speed = speed;
  state.current.freeze = freeze;

  useEffect(() => {
    let raf = 0;
    let disposed = false;
    import('./Avatar3D')
      .then(({ Avatar3D }) => {
        if (disposed || !canvasRef.current) return;
        try {
          const av = new Avatar3D(canvasRef.current);
          const chain = def.chain(side);
          av.load(frames, styleFor(def, side), endIdx, isGuided(def) ? null : chain[2]);
          av.setView(view, side);
          avatarRef.current = av;
          let first = true;
          const loop = () => {
            if (disposed) return;
            raf = requestAnimationFrame(loop);
            const s = state.current;
            const now = performance.now();
            if (s.playing && !s.freeze) s.t += ((now - s.last) / 1000) * s.speed;
            s.last = now;
            const dur = frames.length / 30;
            const i = s.freeze === 'start' ? 0 : s.freeze === 'end' ? endIdx : Math.floor(((s.t % dur) / dur) * frames.length);
            av.render(frames[Math.min(frames.length - 1, i)]);
            if (first) {
              first = false;
              performance.mark?.('orthorehab:ref-first-frame');
              canvasRef.current?.setAttribute('data-ready', '1');
              setReady(true);
            }
          };
          loop();
        } catch {
          setFailed(true);
        }
      })
      .catch(() => setFailed(true));
    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      avatarRef.current?.dispose();
      avatarRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frames, endIdx]);

  useEffect(() => avatarRef.current?.setView(view, side), [view, side]);
  useEffect(() => avatarRef.current?.showGhost(ghost), [ghost]);
  useEffect(() => () => stopNarr.current?.(), []);

  // drag to rotate
  const drag = useRef<number | null>(null);
  const sideTr = side === 'left' ? 'Sol' : 'Sağ';
  const stableLimb = spec.stableLimb(side);

  return (
    <div className={`ref-panel ${compact ? 'compact' : ''} ${pip ? 'ref-pip' : ''}`} data-testid="reference-panel">
      {!pip && <div className="ref-head">
        <span className="ref-title">Doğru hareket</span>
        <span className="badge warn" title="Animasyonlar klinik uzman onayı bekleyen taslaktır">Taslak · uzman onayı bekliyor</span>
      </div>}
      {!failed && !ready && <div className="ref-loading" aria-hidden>Örnek hareket hazırlanıyor…</div>}
      {failed ? (
        <div className="ref-fallback">3D gösterim bu cihazda açılamadı (WebGL yok). Talimatları sesli dinleyebilirsiniz.</div>
      ) : (
        <canvas
          ref={canvasRef}
          className="ref-canvas"
          aria-label={`${def.name} 3D gösterimi`}
          onPointerDown={(e) => (drag.current = e.clientX)}
          onPointerMove={(e) => {
            if (drag.current === null) return;
            avatarRef.current?.rotate((e.clientX - drag.current) * 0.01);
            drag.current = e.clientX;
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerLeave={() => (drag.current = null)}
        />
      )}
      {!pip && <div className="ref-legend">
        <span className="leg-chip" style={{ ['--c' as string]: REGIONS[def.region].color }}>
          <span className="dot" /> Hareket eden: {def.sideMode === 'bilateral' ? spec.activeLimb(side) : `${sideTr} ${def.region === 'omuz' || def.region === 'dirsek' ? 'kol' : 'bacak'}`}
        </span>
        {stableLimb && (
          <span className="leg-chip" style={{ ['--c' as string]: '#8b98aa' }}>
            🔒 Sabit kalacak: {stableLimb}
          </span>
        )}
      </div>}
      {pip ? (
        <div className="ref-controls pip-controls" role="toolbar" aria-label="Video kontrolleri">
          <button onClick={() => { setFreeze(null); setPlaying(!playing); }} aria-label={playing ? 'Duraklat' : 'Oynat'} data-testid="ref-play">{playing && !freeze ? '⏸' : '▶'}</button>
          <button className={speed === 0.5 ? 'on' : ''} onClick={() => setSpeed(speed === 0.5 ? 1 : 0.5)} aria-label="Yavaş oynat">{speed === 0.5 ? '½×' : '1×'}</button>
          <button onClick={() => setView(view === 'front' ? 'side' : 'front')} aria-label="Görünüm">{view === 'front' ? 'Ön' : 'Yan'}</button>
        </div>
      ) : (
      <div className="ref-controls" role="toolbar" aria-label="Video kontrolleri">
        <button onClick={() => { setFreeze(null); setPlaying(!playing); }} aria-label={playing ? 'Duraklat' : 'Oynat'} data-testid="ref-play">{playing && !freeze ? '⏸' : '▶'}</button>
        <button onClick={() => { state.current.t = 0; setFreeze(null); setPlaying(true); }} aria-label="Baştan oynat">⟲</button>
        <button className={speed === 0.5 ? 'on' : ''} onClick={() => setSpeed(speed === 0.5 ? 1 : 0.5)} aria-label="Yavaş oynat">{speed === 0.5 ? '0.5×' : '1×'}</button>
        <button className={view === 'front' ? 'on' : ''} onClick={() => setView('front')}>Önden</button>
        <button className={view === 'side' ? 'on' : ''} onClick={() => setView('side')}>Yandan</button>
        <button className={freeze === 'start' ? 'on' : ''} onClick={() => setFreeze(freeze === 'start' ? null : 'start')}>Başlangıç</button>
        <button className={freeze === 'end' ? 'on' : ''} onClick={() => setFreeze(freeze === 'end' ? null : 'end')}>Bitiş</button>
        <button className={ghost ? 'on' : ''} onClick={() => setGhost(!ghost)} aria-label="Hedef pozisyon gölgesi">Hedef</button>
        <button onClick={() => (narr >= 0 ? stopNarr.current?.() : (stopNarr.current = narrate(narrationFor(def, target), setNarr)))} aria-label="Sesli anlatım">{narr >= 0 ? '⏹' : '🔊'}</button>
      </div>
      )}
    </div>
  );
}
