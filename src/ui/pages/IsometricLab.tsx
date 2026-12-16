import { useEffect, useRef, useState } from 'react';
import { CameraError, CameraPoseSource } from '../../pose/CameraPoseSource';
import { blockShift, diffEnergy, toGray, type IsoSample, type Patch } from '../../core/isometric';
import { LM } from '../../core/landmarks';
import type { PoseFrame, Side } from '../../core/types';
import { LineChart } from '../components/LineChart';
import { shareOrDownload } from '../../platform';

const PATCH = 40;

/**
 * EXPERIMENTAL: camera-based micro-motion around the patella during quadriceps/hamstring setting.
 * Shows a proxy signal only; it does not claim to detect or quantify muscle contraction.
 */
export function IsometricLab() {
  const [side, setSide] = useState<Side>('right');
  const [running, setRunning] = useState(false);
  const [err, setErr] = useState('');
  const [samples, setSamples] = useState<IsoSample[]>([]);
  const [status, setStatus] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const srcRef = useRef<CameraPoseSource | null>(null);
  const work = useRef<HTMLCanvasElement | null>(null);
  const ref = useRef<Patch | null>(null);
  const prev = useRef<Patch | null>(null);
  const buf = useRef<IsoSample[]>([]);

  const stop = () => {
    srcRef.current?.stop();
    srcRef.current = null;
    setRunning(false);
  };
  useEffect(() => stop, []);

  const start = async () => {
    setErr('');
    buf.current = [];
    ref.current = null;
    prev.current = null;
    const src = new CameraPoseSource({ facingMode: 'environment', model: 'auto' });
    srcRef.current = src;
    src.onVideoFrame = (video, f) => onFrame(video, f);
    try {
      await src.start(() => {});
      setRunning(true);
    } catch (e) {
      setErr(e instanceof CameraError ? e.message : String(e));
    }
  };

  const onFrame = (video: HTMLVideoElement, f: PoseFrame | null) => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    c.width = video.videoWidth;
    c.height = video.videoHeight;
    ctx.drawImage(video, 0, 0);
    if (!f) return setStatus('Kişi algılanmadı');
    const knee = f.landmarks[side === 'right' ? LM.RIGHT_KNEE : LM.LEFT_KNEE];
    const hip = f.landmarks[side === 'right' ? LM.RIGHT_HIP : LM.LEFT_HIP];
    if ((knee.visibility ?? 1) < 0.6 || (hip.visibility ?? 1) < 0.6) return setStatus('Diz ve kalça net görünmüyor');
    // patella sits just proximal to the knee landmark along the femur
    const kx = (knee.x + (hip.x - knee.x) * 0.12) * c.width;
    const ky = (knee.y + (hip.y - knee.y) * 0.12) * c.height;
    const femurPx = Math.hypot((hip.x - knee.x) * c.width, (hip.y - knee.y) * c.height);
    const size = Math.max(PATCH, Math.round(femurPx * 0.35));
    work.current ??= document.createElement('canvas');
    const w = work.current;
    w.width = PATCH;
    w.height = PATCH;
    const wctx = w.getContext('2d', { willReadFrequently: true })!;
    wctx.drawImage(c, kx - size / 2, ky - size / 2, size, size, 0, 0, PATCH, PATCH);
    const cur = toGray(wctx.getImageData(0, 0, PATCH, PATCH).data, PATCH, PATCH);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.strokeRect(kx - size / 2, ky - size / 2, size, size);
    if (!ref.current) {
      ref.current = cur;
      prev.current = cur;
      return setStatus('Referans alındı (gevşek pozisyon)');
    }
    const sh = blockShift(ref.current, cur, 4);
    const energy = diffEnergy(prev.current!, cur);
    prev.current = cur;
    const scale = size / PATCH;
    const s: IsoSample = { t: f.t, dyPx: sh.dy * scale, dxPx: sh.dx * scale, energy, dyPctFemur: ((-sh.dy * scale) / Math.max(1, femurPx)) * 100 };
    buf.current.push(s);
    if (buf.current.length > 1800) buf.current.shift();
    if (buf.current.length % 5 === 0) {
      setSamples(buf.current.slice(-300));
      setStatus(`Patella bölgesi dikey kayma: ${s.dyPctFemur.toFixed(2)}% femur · mikro-hareket ${energy.toFixed(1)}`);
    }
  };

  const exportData = () => {
    void shareOrDownload(
      `orthorehab-izometrik-${Date.now()}.json`,
      JSON.stringify({ kind: 'orthorehab-isometric-experimental', timeOrigin: performance.timeOrigin, note: 'Deneysel sinyal; kas kasılması ölçümü değildir. EMG senkronizasyonu için zaman damgaları = timeOrigin + t (ms).', side, samples: buf.current }),
    );
  };

  const t0 = samples[0]?.t ?? 0;
  return (
    <div className="stack">
      <div className="card">
        <span className="badge bad">DENEYSEL · klinik olarak doğrulanmamıştır</span>
        <h1 style={{ marginTop: 8 }}>İzometrik egzersiz analizi (araştırma)</h1>
        <p className="muted">
          Quadriceps/hamstring setting sırasında diz kapağı bölgesindeki küçük görüntü hareketini izler. Pencere her karede anatomik noktalara göre yeniden konumlandığından bacak ve kamera hareketi kompanze edilir.
          Bu sinyal kasın kasıldığını ya da kasılma kuvvetini <strong>ölçmez</strong>; yüzeyel EMG ile doğrulanana kadar yalnızca araştırma amaçlıdır.
        </p>
        <div className="row">
          <select value={side} onChange={(e) => setSide(e.target.value as Side)} style={{ width: 140 }}>
            <option value="right">Sağ diz</option>
            <option value="left">Sol diz</option>
          </select>
          <button className="primary" onClick={running ? stop : start}>{running ? 'Durdur' : 'Kamerayı başlat'}</button>
          <button onClick={() => { ref.current = null; }} disabled={!running}>Referansı yenile (gevşekken)</button>
          <button onClick={exportData} disabled={!samples.length}>Veriyi dışa aktar (EMG senk.)</button>
        </div>
        {err && <p className="error">{err}</p>}
        <p className="small">{status}</p>
      </div>
      <canvas ref={canvasRef} style={{ width: '100%', maxHeight: 360, objectFit: 'contain', background: '#0b0e12', borderRadius: 14 }} />
      <div className="card">
        <LineChart title="Patella bölgesi dikey kayma (femur uzunluğunun %'si)" unit="%" points={samples.map((s) => ({ x: (s.t - t0) / 1000, y: s.dyPctFemur, label: `${((s.t - t0) / 1000).toFixed(1)} sn` }))} xTickFormat={(x) => `${Math.round(x)}s`} emptyText="Kamera başlatıldığında sinyal burada görünür." />
      </div>
    </div>
  );
}
