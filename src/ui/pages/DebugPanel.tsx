import { useEffect, useRef, useState } from 'react';
import { ExerciseEngine, type EngineFrame } from '../../core/engine/engine';
import { TRACKED_EXERCISES, getExercise, type ExerciseId } from '../../core/exercises';
import { DEFAULT_STABILIZER, type StabilizerConfig } from '../../core/tracking/stabilizer';
import type { FilterMethod } from '../../core/tracking/filters';
import { NOISE_PRESETS } from '../../core/synthetic';
import { kneeFlexion, hipFlexion, hipAbduction } from '../../core/metrics';
import type { PoseFrame, Side } from '../../core/types';
import type { PoseSource } from '../../pose/PoseSource';
import { CameraPoseSource } from '../../pose/CameraPoseSource';
import { SyntheticPoseSource } from '../../pose/SyntheticPoseSource';
import { drawEngineFrame } from '../session/drawEngine';
import { shareOrDownload } from '../../platform';

const ROWS: [string, number][] = [
  ['Sağ kalça', 24], ['Sağ diz', 26], ['Sağ ayak bileği', 28], ['Sağ topuk', 30], ['Sağ ayak ucu', 32],
  ['Sol kalça', 23], ['Sol diz', 25], ['Sol ayak bileği', 27], ['Sol topuk', 29], ['Sol ayak ucu', 31],
];

type Scenario = 'static' | 'move' | 'swaps' | 'shake' | 'faulty';

interface Rec {
  t: number;
  raw: [number, number, number][];
  filtered: [number, number][];
  reliability: number[];
  state: string;
  angle: number | null;
  reason: string | null;
}

/** Developer screen: raw vs filtered landmarks, kinematics, filter tuning, state machine, export. */
export function DebugPanel() {
  const [exerciseId, setExerciseId] = useState<ExerciseId>('heel_slide');
  const [side, setSide] = useState<Side>('right');
  const [source, setSource] = useState<'synthetic' | 'camera'>('synthetic');
  const [scenario, setScenario] = useState<Scenario>('move');
  const [noise, setNoise] = useState<keyof typeof NOISE_PRESETS>('mediapipe_lite');
  const [view, setView] = useState<'filtered' | 'raw' | 'both'>('both');
  const [cfg, setCfg] = useState<StabilizerConfig>(DEFAULT_STABILIZER);
  const [running, setRunning] = useState(false);
  const [frame, setFrame] = useState<EngineFrame | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [stats, setStats] = useState('');
  const [jitter, setJitter] = useState<Record<number, [number, number]>>({});
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const srcRef = useRef<PoseSource | null>(null);
  const engRef = useRef<ExerciseEngine | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;
  const rec = useRef<Rec[]>([]);
  const hist = useRef<Map<number, { raw: [number, number][]; flt: [number, number][] }>>(new Map());
  const rejCounts = useRef<Record<string, number>>({});
  const def = getExercise(exerciseId);

  const stop = () => {
    srcRef.current?.stop();
    srcRef.current = null;
    setRunning(false);
  };
  useEffect(() => stop, []);
  useEffect(() => engRef.current?.stabilizer?.setConfig(cfg), [cfg]);

  const start = async () => {
    stop();
    rec.current = [];
    hist.current.clear();
    rejCounts.current = {};
    setLog([]);
    const eng = new ExerciseEngine({ exerciseId, side, stabilizer: cfg });
    engRef.current = eng;
    const nm = NOISE_PRESETS[noise];
    const src: PoseSource =
      source === 'camera'
        ? new CameraPoseSource({ facingMode: 'user', model: 'auto' })
        : new SyntheticPoseSource({
            exerciseId,
            side,
            reps: scenario === 'static' ? 0 : 3,
            leadInSec: scenario === 'static' ? 15 : 3,
            noiseModel: scenario === 'swaps' ? { ...nm, swapProb: 0.03, swapFrames: 4 } : nm,
            cameraShake: scenario === 'shake' ? 0.02 : 0,
            compensation: scenario === 'faulty' ? { contraKnee: 45, kneeLag: 25 } : undefined,
            repSec: 3.5 + (getExercise(exerciseId).holdSec ?? 0),
            aspect: 4 / 3,
          });
    srcRef.current = src;
    let n = 0;
    const onFrame = (f: PoseFrame | null, image: CanvasImageSource | null) => {
      const out = eng.process(f);
      n++;
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) drawEngineFrame(ctx, image, f?.aspect ?? 4 / 3, out, { mirrored: src.mirrored, showRaw: viewRef.current === 'raw', overlayRaw: viewRef.current === 'both', chain: def.chain(side), angle: out.angle });
      if (out.stab) {
        for (const r of out.stab.rejections) rejCounts.current[r.reason] = (rejCounts.current[r.reason] ?? 0) + 1;
        const a = out.stab.aspect;
        const S = out.stab.bodyScale || 1;
        for (const [, i] of ROWS) {
          const h = hist.current.get(i) ?? { raw: [], flt: [] };
          h.raw.push([(out.stab.raw[i].x * a) / S, out.stab.raw[i].y / S]);
          h.flt.push([(out.stab.landmarks[i].x * a) / S, out.stab.landmarks[i].y / S]);
          if (h.raw.length > 30) {
            h.raw.shift();
            h.flt.shift();
          }
          hist.current.set(i, h);
        }
        rec.current.push({
          t: Math.round(out.t),
          raw: out.stab.raw.map((p) => [round(p.x), round(p.y), round(p.visibility ?? 1, 3)]),
          filtered: out.stab.landmarks.map((p) => [round(p.x), round(p.y)]),
          reliability: out.stab.reliability.map((r) => round(r, 2)),
          state: out.state,
          angle: out.angle === null ? null : round(out.angle, 1),
          reason: out.reason,
        });
        if (rec.current.length > 9000) rec.current.shift();
      }
      for (const e of out.events) setLog((l) => [`${(out.t / 1000).toFixed(1)}s ${e.type}${e.type === 'rep' ? ` #${e.rep.index} tepe ${Math.round(e.rep.peakAngle)}° ${e.rep.formIssues.join(',')}` : e.type === 'issue' ? ` ${e.issue}` : ''}`, ...l].slice(0, 30));
      if (n % 6 === 0) {
        setFrame(out);
        const j: Record<number, [number, number]> = {};
        for (const [k, h] of hist.current) j[k] = [rms(h.raw), rms(h.flt)];
        setJitter(j);
        if (src instanceof CameraPoseSource) setStats(`${src.stats.cameraFps} kamera fps · ${src.stats.inferenceFps} çıkarım fps · ${src.stats.inferenceMs} ms · gecikme ${src.stats.latencyMs ?? '–'} ms · ${src.stats.model}/${src.stats.delegate} · ${src.stats.videoWidth}×${src.stats.videoHeight} · ${src.stats.frameCallback} · stab ${out.stab?.processingMs.toFixed(2) ?? '–'} ms`);
        else setStats(`sentetik 30 fps · stabilizasyon ${out.stab?.processingMs.toFixed(2) ?? '–'} ms`);
      }
    };
    try {
      const c = canvasRef.current!;
      c.width = c.clientWidth * Math.min(2, devicePixelRatio || 1);
      c.height = c.clientHeight * Math.min(2, devicePixelRatio || 1);
      if (src instanceof CameraPoseSource) {
        src.onVideoFrame = (v, f) => onFrame(f, v);
        await src.start(() => {});
      } else await src.start((f) => onFrame(f, null));
      eng.calibrate(performance.now(), 2000);
      setRunning(true);
    } catch (e) {
      setLog((l) => [`HATA: ${(e as Error).message}`, ...l]);
    }
  };

  const exportJson = () => {
    void shareOrDownload(`orthorehab-debug-${exerciseId}-${Date.now()}.json`, JSON.stringify({ kind: 'orthorehab-landmark-recording', anonymous: true, note: 'Yalnızca anatomik nokta koordinatları; görüntü içermez.', exerciseId, side, source, scenario, stabilizer: cfg, frames: rec.current }));
  };
  const exportCsv = () => {
    const head = ['t', 'state', 'angle', 'reason', ...ROWS.flatMap(([, i]) => [`raw${i}x`, `raw${i}y`, `vis${i}`, `f${i}x`, `f${i}y`, `rel${i}`])];
    const rows = rec.current.map((r) => [r.t, r.state, r.angle ?? '', r.reason ?? '', ...ROWS.flatMap(([, i]) => [r.raw[i][0], r.raw[i][1], r.raw[i][2], r.filtered[i][0], r.filtered[i][1], r.reliability[i]])].join(','));
    void shareOrDownload(`orthorehab-debug-${exerciseId}-${Date.now()}.csv`, [head.join(','), ...rows].join('\n'), 'text/csv');
  };

  const setF = (patch: Partial<StabilizerConfig['filter']>) => setCfg({ ...cfg, filter: { ...cfg.filter, ...patch } });
  const num = (label: string, value: number, on: (v: number) => void, step = 0.01) => (
    <label className="dbg-num">
      {label}
      <input type="number" step={step} value={value} onChange={(e) => on(Number(e.target.value))} />
    </label>
  );
  const st = frame?.stab;
  const fr: PoseFrame | null = st ? { t: st.t, landmarks: st.landmarks, aspect: st.aspect } : null;
  const ang = (fn: (f: PoseFrame, s: Side, src: 'image2d') => number, s: Side) => (fr ? `${Math.round(fn(fr, s, 'image2d'))}°` : '–');

  return (
    <div className="stack" data-testid="debug-panel">
      <div className="card">
        <h1>Geliştirici test ekranı</h1>
        <p className="muted small">Hasta ekranından ayrıdır. Kayıtlar anonimdir: yalnızca nokta koordinatları tutulur, görüntü kaydedilmez.</p>
        <div className="dbg-grid">
          <label>Egzersiz<select value={exerciseId} onChange={(e) => setExerciseId(e.target.value as ExerciseId)}>{TRACKED_EXERCISES.map((d) => <option key={d.id} value={d.id}>{d.shortName}</option>)}</select></label>
          <label>Taraf<select value={side} onChange={(e) => setSide(e.target.value as Side)}><option value="right">Sağ</option><option value="left">Sol</option></select></label>
          <label>Kaynak<select value={source} onChange={(e) => setSource(e.target.value as 'synthetic' | 'camera')}><option value="synthetic">Sentetik</option><option value="camera">Kamera</option></select></label>
          <label>Senaryo<select value={scenario} onChange={(e) => setScenario(e.target.value as Scenario)} disabled={source === 'camera'}><option value="static">Sabit duruş</option><option value="move">Tek bacak hareket</option><option value="swaps">Sağ-sol karışması</option><option value="shake">Kamera sarsıntısı</option><option value="faulty">Hatalı hareket</option></select></label>
          <label>Gürültü<select value={noise} onChange={(e) => setNoise(e.target.value as keyof typeof NOISE_PRESETS)} disabled={source === 'camera'}>{Object.keys(NOISE_PRESETS).map((k) => <option key={k}>{k}</option>)}</select></label>
          <label>Görünüm<select value={view} onChange={(e) => setView(e.target.value as 'filtered' | 'raw' | 'both')} data-testid="dbg-view"><option value="both">Filtreli + ham (kırmızı)</option><option value="filtered">Filtreli</option><option value="raw">Ham</option></select></label>
        </div>
        <div className="row" style={{ marginTop: 8 }}>
          <button className="primary" onClick={start} data-testid="dbg-start">{running ? 'Yeniden başlat' : 'Başlat'}</button>
          <button onClick={stop} disabled={!running}>Durdur</button>
          <button onClick={exportJson} disabled={!rec.current.length && !frame}>JSON dışa aktar</button>
          <button onClick={exportCsv} disabled={!rec.current.length && !frame}>CSV dışa aktar</button>
        </div>
      </div>
      <div className="dbg-main">
        <canvas ref={canvasRef} className="dbg-canvas" />
        <div className="card dbg-side">
          <h3>Durum makinesi</h3>
          <p data-testid="dbg-state"><strong>{frame?.stateLabel ?? '–'}</strong>{frame?.reason ? ` · ${frame.reason}` : ''}</p>
          <p className="small">Açı: {frame?.angle === null || !frame ? '–' : `${frame.angle.toFixed(1)}°`} · güvenilirlik %{Math.round((frame?.confidence ?? 0) * 100)} · doğru {frame?.correctReps ?? 0} / hatalı {frame?.faultyReps ?? 0}</p>
          <p className="small">Diz fleks. S {ang(kneeFlexion, 'right')} / L {ang(kneeFlexion, 'left')} · Kalça fleks. S {ang(hipFlexion, 'right')} / L {ang(hipFlexion, 'left')} · Kalça abd. S {ang(hipAbduction, 'right')} / L {ang(hipAbduction, 'left')}</p>
          <p className="small">{stats}</p>
          <p className="small">Vücut ölçeği {st?.bodyScale.toFixed(3) ?? '–'} · global hız {st?.globalSpeed.toFixed(2) ?? '–'} gövde/sn · kamera hareketi {st?.cameraMotion ? 'EVET' : 'hayır'} · sağ-sol düzeltme {engRef.current?.stabilizer?.swapCount ?? 0}</p>
          <p className="small">Red nedenleri: {Object.entries(rejCounts.current).map(([k, v]) => `${k}:${v}`).join(' ') || '–'}</p>
          <h3>Olaylar</h3>
          <ul className="dbg-log">{log.map((l, i) => <li key={i}>{l}</li>)}</ul>
        </div>
      </div>
      <div className="card table-wrap">
        <table className="dbg-table">
          <thead><tr><th>Nokta</th><th>Ham x,y</th><th>Filtreli x,y</th><th>Vis</th><th>Güv.</th><th>Hız</th><th>İvme</th><th>Yön</th><th>Yer değ.</th><th>Durum</th><th>Gürültü σ</th><th>Jitter ham→filtre</th></tr></thead>
          <tbody>
            {ROWS.map(([name, i]) => {
              const tr = st?.tracks[i];
              const j = jitter[i];
              return (
                <tr key={i} className={tr?.state === 'moving' ? 'mv' : ''}>
                  <td>{name}</td>
                  <td>{st ? `${st.raw[i].x.toFixed(3)}, ${st.raw[i].y.toFixed(3)}` : '–'}</td>
                  <td>{st ? `${st.landmarks[i].x.toFixed(3)}, ${st.landmarks[i].y.toFixed(3)}` : '–'}</td>
                  <td>{st ? (st.raw[i].visibility ?? 1).toFixed(2) : '–'}</td>
                  <td>{st ? st.reliability[i].toFixed(2) : '–'}</td>
                  <td>{tr ? tr.speed.toFixed(2) : '–'}</td>
                  <td>{tr ? tr.acc.toFixed(1) : '–'}</td>
                  <td>{tr && tr.speed > 0.05 ? `${Math.round(tr.direction)}°` : '–'}</td>
                  <td>{tr?.displacement === null || !tr ? '–' : tr.displacement.toFixed(3)}</td>
                  <td>{tr ? (tr.state === 'still' ? '🔒 sabit' : tr.state === 'moving' ? '➜ hareketli' : '?') : '–'}</td>
                  <td>{tr ? tr.noise.toFixed(4) : '–'}</td>
                  <td>{j ? `${(j[0] * 100).toFixed(2)}% → ${(j[1] * 100).toFixed(2)}%` : '–'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="small muted">Birimler: hız gövde uzunluğu/sn, yer değiştirme ve gürültü gövde uzunluğu, jitter son 1 sn RMS (gövde uzunluğunun %'si).</p>
      </div>
      <div className="card">
        <h3>Filtre parametreleri (canlı)</h3>
        <div className="dbg-grid">
          <label>Yöntem<select value={cfg.filter.method} onChange={(e) => setF({ method: e.target.value as FilterMethod })}><option value="kalman">Adaptif Kalman</option><option value="oneeuro">One Euro</option><option value="ema">EMA</option><option value="median">Medyan</option><option value="none">Filtresiz</option></select></label>
          {num('One Euro minCutoff', cfg.filter.oneEuro.minCutoff, (v) => setF({ oneEuro: { ...cfg.filter.oneEuro, minCutoff: v } }), 0.1)}
          {num('One Euro beta', cfg.filter.oneEuro.beta, (v) => setF({ oneEuro: { ...cfg.filter.oneEuro, beta: v } }), 0.1)}
          {num('Kalman q', cfg.filter.kalman.q, (v) => setF({ kalman: { ...cfg.filter.kalman, q: v } }), 1)}
          {num('Kalman r', cfg.filter.kalman.r, (v) => setF({ kalman: { ...cfg.filter.kalman, r: v } }), 0.005)}
          {num('EMA alfa', cfg.filter.emaAlpha, (v) => setF({ emaAlpha: v }), 0.05)}
          {num('Medyan pencere', cfg.filter.medianWindow, (v) => setF({ medianWindow: v }), 1)}
          {num('Ölü bölge K', cfg.deadbandK, (v) => setCfg({ ...cfg, deadbandK: v }), 0.5)}
          {num('Ölü bölge oranı', cfg.deadbandFrac, (v) => setCfg({ ...cfg, deadbandFrac: v }), 0.1)}
          {num('Min. hareket (gövde)', cfg.stillMinMove, (v) => setCfg({ ...cfg, stillMinMove: v }), 0.01)}
          {num('Sızıntı oranı', cfg.leakMax, (v) => setCfg({ ...cfg, leakMax: v }), 0.05)}
          {num('Maks. hız (gövde/sn)', cfg.maxSpeed, (v) => setCfg({ ...cfg, maxSpeed: v }), 1)}
          <label className="dbg-num">Sağ-sol düzeltme<input type="checkbox" checked={cfg.swapCorrection} onChange={(e) => setCfg({ ...cfg, swapCorrection: e.target.checked })} /></label>
        </div>
        <button onClick={() => setCfg(DEFAULT_STABILIZER)}>Varsayılanlara dön</button>
      </div>
    </div>
  );
}

function round(x: number, d = 4) {
  const m = 10 ** d;
  return Math.round(x * m) / m;
}
function rms(pts: [number, number][]) {
  if (pts.length < 3) return 0;
  const mx = pts.reduce((a, p) => a + p[0], 0) / pts.length;
  const my = pts.reduce((a, p) => a + p[1], 0) / pts.length;
  return Math.sqrt(pts.reduce((a, p) => a + (p[0] - mx) ** 2 + (p[1] - my) ** 2, 0) / pts.length);
}
