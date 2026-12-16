import { useCallback, useEffect, useRef, useState } from 'react';
import { ExerciseEngine, type EngineSummary } from '../../core/engine/engine';
import { FORM_MESSAGES, getExercise, viewMatches, type ExerciseId } from '../../core/exercises';
import type { PoseFrame, SideSetting } from '../../core/types';
import { NOISE_PRESETS, type Compensation } from '../../core/synthetic';
import type { PoseSource } from '../../pose/PoseSource';
import { CameraError, CameraPoseSource } from '../../pose/CameraPoseSource';
import { SyntheticPoseSource } from '../../pose/SyntheticPoseSource';
import { keepAwake, vibrate } from '../../platform';
import { COMMAND_HELP, setVoiceEnabled, speak, stopSpeaking, type VoiceCommand } from '../../platform/voice';
import { ReferencePanel } from '../reference/ReferencePanel';
import { PainScale } from '../components/PainScale';
import { LineChart } from '../components/LineChart';
import { useVoiceCommands } from '../components/useVoiceCommands';
import { RegionLabel } from '../components/BodyMap';
import { drawEngineFrame, MARK_COLORS, meanLuma } from './drawEngine';
import { store } from '../appStore';
import { deg, pct, sideLabel } from '../format';

export interface SessionProps {
  exerciseId: ExerciseId;
  side: SideSetting;
  targetAngle: number;
  targetReps: number;
  sets?: number;
  patientId?: string;
  assignmentId?: string;
  onExit: () => void;
}

type Stage = 'setup' | 'calibration' | 'running' | 'done';
type CheckId = 'person' | 'visible' | 'distance' | 'view' | 'light' | 'start' | 'still';
const CHECK_TEXT: Record<CheckId, [string, string]> = {
  person: ['Kişi algılandı', 'Kameranın karşısına geçin.'],
  visible: ['Gerekli eklemler kadrajda', 'Tüm bacağınız kadrajda görünsün.'],
  distance: ['Mesafe uygun', 'Kameraya olan mesafenizi ayarlayın.'],
  view: ['Kamera açısı doğru', ''],
  light: ['Işık yeterli', 'Ortam çok karanlık; ışığı açın veya ışığa dönün.'],
  start: ['Başlangıç pozisyonu', 'Başlangıç pozisyonuna geçin.'],
  still: ['Sabit duruş kalibrasyonu', 'Kalibrasyon için 2 saniye kıpırdamadan durun.'],
};

interface Hud {
  state: string;
  stateKey: string;
  angle: number | null;
  correct: number;
  faulty: number;
  confidence: number;
  reliable: boolean;
  feedback: { key: string; text: string; level: string }[];
  fps: number;
  inferMs: number;
  model: string;
  stable: boolean | null;
  repMs: number | null;
}
const HUD0: Hud = { state: '', stateKey: 'preparing', angle: null, correct: 0, faulty: 0, confidence: 0, reliable: false, feedback: [], fps: 0, inferMs: 0, model: '', stable: null, repMs: null };

export function SessionV2(p: SessionProps) {
  const def = getExercise(p.exerciseId);
  const side = p.side === 'left' ? 'left' : 'right';
  const sets = Math.max(1, p.sets ?? 1);
  const totalReps = p.targetReps * sets;
  const [stage, setStage] = useState<Stage>('setup');
  const [sourceKind, setSourceKind] = useState<'camera' | 'synthetic'>(import.meta.env.MODE === 'artifact' ? 'synthetic' : 'camera');
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [voice, setVoice] = useState(true);
  const [mic, setMic] = useState(false);
  const [faults, setFaults] = useState(false);
  const [showRef, setShowRef] = useState(true);
  const [paused, setPaused] = useState(false);
  const [painBefore, setPainBefore] = useState<number>();
  const [painAfter, setPainAfter] = useState<number>();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [hud, setHud] = useState<Hud>(HUD0);
  const [checks, setChecks] = useState<Record<CheckId, boolean>>({ person: false, visible: false, distance: false, view: false, light: true, start: false, still: false });
  const [calibPct, setCalibPct] = useState(0);
  const [summary, setSummary] = useState<EngineSummary | null>(null);
  const [saved, setSaved] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const scratch = useRef<HTMLCanvasElement | null>(null);
  const sourceRef = useRef<PoseSource | null>(null);
  const engineRef = useRef<ExerciseEngine | null>(null);
  const stageRef = useRef<Stage>('setup');
  const pausedRef = useRef(false);
  const lumaRef = useRef(128);
  const calib = useRef<{ okFrames: number; start: number | null; lastSpoken: number }>({ okFrames: 0, start: null, lastSpoken: 0 });
  const startedAt = useRef('');
  const startMs = useRef(0);
  const releaseWake = useRef<() => void>(() => {});
  const lastHud = useRef(0);
  const frameCount = useRef(0);

  useEffect(() => setVoiceEnabled(voice), [voice]);
  useEffect(() => {
    stageRef.current = stage;
  }, [stage]);

  const stop = useCallback(() => {
    sourceRef.current?.stop();
    sourceRef.current = null;
    releaseWake.current();
  }, []);
  useEffect(() => () => {
    stop();
    stopSpeaking();
  }, [stop]);

  const resize = useCallback(() => {
    const c = canvasRef.current;
    const h = hostRef.current;
    if (!c || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(h.clientWidth * dpr);
    c.height = Math.round(h.clientHeight * dpr);
  }, []);
  useEffect(() => {
    if (stage !== 'calibration' && stage !== 'running') return;
    resize();
    const ro = new ResizeObserver(resize);
    if (hostRef.current) ro.observe(hostRef.current);
    return () => ro.disconnect();
  }, [stage, showRef, resize]);

  const handleFrame = (frame: PoseFrame | null, image: CanvasImageSource | null) => {
    const eng = engineRef.current;
    const src = sourceRef.current;
    if (!eng || !src) return;
    frameCount.current++;
    if (image && frameCount.current % 30 === 1) {
      scratch.current ??= document.createElement('canvas');
      lumaRef.current = meanLuma(image, scratch.current);
    }
    const f = pausedRef.current ? null : eng.process(frame);
    const ctx = canvasRef.current?.getContext('2d');
    const aspect = frame?.aspect ?? (src.video ? src.video.videoWidth / Math.max(1, src.video.videoHeight) : 4 / 3);
    if (ctx) drawEngineFrame(ctx, image, aspect || 4 / 3, f, { mirrored: src.mirrored, chain: def.chain(side), angle: f?.angle ?? null });
    if (!f) return;
    const t = f.t;

    if (stageRef.current === 'calibration') {
      const c = calib.current;
      const reason = f.reason;
      const stabFrame = f.stab ? { t: f.t, landmarks: f.stab.landmarks, aspect: f.stab.aspect } : null;
      const progress = f.angle === null ? 1 : (f.angle - def.restAngle) / (p.targetAngle - def.restAngle);
      const chainMoving = f.stab ? def.chain(side).some((i) => f.stab!.tracks[i]?.state === 'moving') : true;
      const now: Record<CheckId, boolean> = {
        person: reason !== 'no_person',
        visible: reason !== 'no_person' && reason !== 'body_not_visible',
        distance: reason !== 'too_far' && reason !== 'too_close' && reason !== 'no_person',
        view: !!stabFrame && viewMatches(def, stabFrame),
        light: lumaRef.current >= 45,
        start: f.angle !== null && progress < 0.25,
        still: false,
      };
      const allButStill = (Object.keys(now) as CheckId[]).filter((k) => k !== 'still').every((k) => now[k]);
      c.okFrames = allButStill ? c.okFrames + 1 : 0;
      if (allButStill && c.okFrames > 15 && c.start === null) {
        c.start = t;
        eng.calibrate(t, 2000);
      }
      if (c.start !== null && (!allButStill || chainMoving)) c.start = null; // moved: restart calibration
      const pctDone = c.start === null ? 0 : Math.min(1, (t - c.start) / 2000);
      now.still = pctDone >= 1;
      if (frameCount.current % 3 === 0) {
        setChecks(now);
        setCalibPct(pctDone);
        const st = src instanceof CameraPoseSource ? src.stats : null;
        setHud((h) => ({ ...h, fps: st?.inferenceFps ?? 30, inferMs: st?.inferenceMs ?? 0, model: st ? `${st.model}/${st.delegate ?? ''}` : 'sentetik', feedback: f.feedback.map((m) => ({ key: m.key, text: m.text, level: m.level })) }));
      }
      const failing = (Object.keys(now) as CheckId[]).find((k) => !now[k]);
      if (failing && t - c.lastSpoken > 6000) {
        c.lastSpoken = t;
        speak(failing === 'view' ? (def.view === 'front' ? 'Kameraya yüzünüzü dönün.' : 'Kameraya yan dönün.') : failing === 'start' ? specText() : CHECK_TEXT[failing][1], { dedupeMs: 0 });
      }
      if (now.still) {
        stageRef.current = 'running';
        setStage('running');
        startMs.current = Date.now();
        speak(`Kalibrasyon tamam. ${sets > 1 ? `${sets} set, her sette ` : ''}${p.targetReps} tekrar. Başlayabilirsiniz.`, { interrupt: true, dedupeMs: 0 });
      }
      return;
    }

    // running: events -> voice
    for (const e of f.events) {
      if (e.type === 'rep') {
        vibrate(50);
        const n = e.rep.index;
        const setDone = sets > 1 && n % p.targetReps === 0 && n < totalReps;
        speak(setDone ? `${((n - 1) % p.targetReps) + 1}. Set tamamlandı, 30 saniye dinlenin.` : String(((n - 1) % p.targetReps) + 1), { interrupt: true, dedupeMs: 0 });
        eng.noteSpoken(t);
      } else if (e.type === 'hold_start') speak(`Tutun`, { interrupt: true, dedupeMs: 0 });
      else if (e.type === 'hold_tick') speak(String(e.second), { interrupt: true, dedupeMs: 0 });
      else if (e.type === 'complete') speak(`Tebrikler, ${totalReps} tekrarı tamamladınız. Bitir'e dokunabilirsiniz.`, { interrupt: true, dedupeMs: 0 });
    }
    if (f.speak) speak(f.speak.text, { dedupeMs: 0 });
    const nowMs = performance.now();
    if (nowMs - lastHud.current > 100) {
      lastHud.current = nowMs;
      const st = src instanceof CameraPoseSource ? src.stats : null;
      setHud({
        state: f.stateLabel,
        stateKey: f.state,
        angle: f.angle,
        correct: f.correctReps,
        faulty: f.faultyReps,
        confidence: f.confidence,
        reliable: f.reliable,
        feedback: f.feedback.map((m) => ({ key: m.key, text: m.text, level: m.level })),
        fps: st?.inferenceFps ?? 30,
        inferMs: st?.inferenceMs ?? 0,
        model: st ? `${st.model}/${st.delegate ?? ''}` : 'sentetik',
        stable: f.stableLimbStill,
        repMs: f.repElapsedMs,
      });
      setElapsed(Math.round((Date.now() - startMs.current) / 1000));
    }
  };

  const specText = () => engineRef.current?.spec.cues.start ?? 'Başlangıç pozisyonuna geçin.';

  const begin = async () => {
    setError(null);
    setLoading(true);
    const eng = new ExerciseEngine({ exerciseId: p.exerciseId, side: p.side, targetAngle: p.targetAngle, targetReps: totalReps });
    engineRef.current = eng;
    calib.current = { okFrames: 0, start: null, lastSpoken: 0 };
    frameCount.current = 0;
    const comp: Compensation | undefined = faults ? { trunkLateral: 22, shoulderHike: 0.09, elbowBend: 55, upperArmSwing: 55, asymmetry: 25, trunkForward: 60, kneeLag: 25, contraKnee: 45 } : undefined;
    const portrait = window.innerHeight > window.innerWidth;
    const src: PoseSource =
      sourceKind === 'camera'
        ? new CameraPoseSource({ facingMode: facing, model: 'auto' })
        : new SyntheticPoseSource({
            exerciseId: p.exerciseId,
            side,
            reps: 3,
            peak: def.direction === 'increase' ? p.targetAngle + 3 : p.targetAngle - 3,
            peakJitter: 6,
            noiseModel: NOISE_PRESETS.mediapipe_full,
            repSec: 3.4 + (def.holdSec ?? 0),
            holdSec: def.holdSec ?? 0.5,
            leadInSec: 3.5,
            compensation: comp,
            ...(portrait ? { aspect: 3 / 4, pxPerMeter: def.posture === 'supine' ? 0.4 : 0.32 } : { aspect: 4 / 3, pxPerMeter: 0.42 }),
          });
    sourceRef.current = src;
    stageRef.current = 'calibration';
    setStage('calibration');
    startedAt.current = new Date().toISOString();
    startMs.current = Date.now();
    try {
      for (let i = 0; i < 60 && !canvasRef.current; i++) await new Promise((r) => setTimeout(r, 16));
      resize();
      if (src instanceof CameraPoseSource) {
        src.onVideoFrame = (video, frame) => handleFrame(frame, video);
        await src.start(() => {});
      } else await src.start((frame) => handleFrame(frame, null));
      releaseWake.current = await keepAwake();
      speak(`${def.shortName}. Telefonu ${def.view === 'front' ? 'karşınıza' : 'yan tarafınıza'} yerleştirin ve ${engineRef.current?.spec.cues.start ?? ''}`, { interrupt: true, dedupeMs: 0 });
    } catch (e) {
      stop();
      setStage('setup');
      stageRef.current = 'setup';
      setError(e instanceof CameraError ? e.message : `Başlatılamadı: ${(e as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  const skipCalibration = () => {
    stageRef.current = 'running';
    setStage('running');
    startMs.current = Date.now();
  };

  const finish = () => {
    stop();
    stopSpeaking();
    setSummary(engineRef.current?.summary() ?? null);
    setStage('done');
    stageRef.current = 'done';
  };

  const setPause = (v: boolean) => {
    pausedRef.current = v;
    setPaused(v);
  };

  const onCommand = (cmd: VoiceCommand) => {
    if (stage === 'setup' && cmd === 'start') void begin();
    else if (cmd === 'pause') {
      setPause(true);
      speak('Duraklatıldı. Devam demeniz yeterli.', { interrupt: true, dedupeMs: 0 });
    } else if (cmd === 'resume' || (cmd === 'start' && paused)) {
      setPause(false);
      speak('Devam ediyoruz.', { interrupt: true, dedupeMs: 0 });
    } else if (cmd === 'finish' && stage !== 'setup') finish();
    else if (cmd === 'repeat') speak(def.instructions.slice(1).join(' '), { interrupt: true, dedupeMs: 0 });
    else if (cmd === 'help') speak(COMMAND_HELP, { interrupt: true, dedupeMs: 0 });
  };
  const vc = useVoiceCommands(mic, onCommand);

  const save = () => {
    if (!summary || !p.patientId) return;
    store.addSession({
      patientId: p.patientId,
      assignmentId: p.assignmentId,
      exerciseId: p.exerciseId,
      startedAt: startedAt.current,
      endedAt: new Date().toISOString(),
      source: sourceKind,
      painBefore,
      painAfter,
      patientNote: note.trim() || undefined,
      summary,
    });
    setSaved(true);
  };

  // ---------- render ----------
  if (stage === 'setup') {
    return (
      <div className="stack">
        <div className="card">
          <RegionLabel region={def.region} />
          <h1 style={{ marginTop: 6 }}>{def.name}</h1>
          <p className="muted">{def.description}</p>
          <div className="setup-grid">
            <ReferencePanel def={def} side={side} target={p.targetAngle} />
            <div>
              <h2>Nasıl yapılır?</h2>
              <ol style={{ paddingLeft: 20, margin: '0 0 10px' }}>
                {def.instructions.map((s) => <li key={s} style={{ marginBottom: 6 }}>{s}</li>)}
              </ol>
              <div className="kpis">
                <div className="kpi"><div className="v">{p.targetReps}{sets > 1 ? ` × ${sets}` : ''}</div><div className="l">Tekrar × set</div></div>
                <div className="kpi"><div className="v">{p.targetAngle}°</div><div className="l">Hedef açı</div></div>
                <div className="kpi"><div className="v">{def.view === 'front' ? 'Önden' : 'Yandan'}</div><div className="l">Kamera{def.posture === 'supine' ? ' (yer hizası)' : ''}</div></div>
                <div className="kpi"><div className="v">{sideLabel(p.side)}</div><div className="l">Çalışılacak taraf</div></div>
              </div>
            </div>
          </div>
        </div>
        <div className="card">
          <h2>Hazırlık</h2>
          <ul className="checklist">
            <li>📱 Telefonu sabit bir yere, {def.view === 'front' ? 'karşınıza' : 'yan tarafınıza'} {def.posture === 'supine' ? 'yere yakın' : 'bel hizasında'} yerleştirin (2–3 metre).</li>
            <li>💡 Odanın aydınlık olduğundan, arkanızda güçlü ışık olmadığından emin olun.</li>
            <li>👖 Dizlerinizin göründüğü, vücudu saran olmayan kıyafetler tercih edin.</li>
            <li>🧍 Başlayınca sistem önce kadrajı, mesafeyi, ışığı ve başlangıç pozisyonunuzu kontrol eder; sonra 2 saniye kıpırdamadan durmanızı ister.</li>
          </ul>
          {p.patientId && <PainScale label="Egzersiz öncesi ağrınız (0-10)" value={painBefore} onChange={setPainBefore} />}
          <div className="field">
            <label>Hareket kaynağı</label>
            <div className="tabs">
              <button className={sourceKind === 'camera' ? 'active' : ''} onClick={() => setSourceKind('camera')}>📷 Kamera</button>
              <button className={sourceKind === 'synthetic' ? 'active' : ''} onClick={() => setSourceKind('synthetic')}>🧪 Sentetik demo</button>
            </div>
            {sourceKind === 'camera' ? (
              <div className="tabs">
                <button className={facing === 'user' ? 'active' : ''} onClick={() => setFacing('user')}>Ön kamera</button>
                <button className={facing === 'environment' ? 'active' : ''} onClick={() => setFacing('environment')}>Arka kamera</button>
              </div>
            ) : (
              <label className="row" style={{ color: 'var(--text)' }}>
                <input type="checkbox" style={{ width: 24, minHeight: 24 }} checked={faults} onChange={(e) => setFaults(e.target.checked)} />
                Hatalı hareket simülasyonu
              </label>
            )}
          </div>
          <label className="row" style={{ color: 'var(--text)' }}>
            <input type="checkbox" style={{ width: 24, minHeight: 24 }} checked={voice} onChange={(e) => setVoice(e.target.checked)} />
            Sesli asistan
          </label>
          {error && <p className="error" role="alert" data-testid="session-error">{error}</p>}
          <div className="row" style={{ marginTop: 12 }}>
            <button className="ghost" onClick={p.onExit}>Geri</button>
            {vc.supported && <button className={`mic ${mic ? 'on' : ''}`} onClick={() => setMic(!mic)}>{mic ? '🎙️ Dinliyor' : '🎙️ Sesli komut'}</button>}
            <button className="primary big" style={{ flex: 1, width: 'auto' }} disabled={loading} onClick={begin} data-testid="start-session">
              {loading ? 'Yükleniyor…' : 'Başla'}
            </button>
          </div>
          {sourceKind === 'camera' && <p className="muted small" style={{ marginTop: 8 }}>Görüntüler yalnızca telefonunuzda işlenir; kaydedilmez ve gönderilmez.</p>}
        </div>
      </div>
    );
  }

  if (stage === 'calibration' || stage === 'running') {
    const running = stage === 'running';
    const statusColor = hud.stateKey === 'rep_bad' ? MARK_COLORS.error : hud.stateKey === 'unreliable' ? MARK_COLORS.unreliable : hud.stateKey === 'rep_ok' ? MARK_COLORS.ok : '#7fe3c4';
    const setNo = Math.min(sets, Math.floor(hud.correct + hud.faulty) / p.targetReps + 1);
    return (
      <div className={`session2 ${showRef ? '' : 'noref'}`} data-testid={running ? 'session-running' : 'session-calibration'}>
        {showRef && (
          <div className="s2-ref">
            <ReferencePanel def={def} side={side} target={p.targetAngle} compact />
          </div>
        )}
        <div className="s2-cam" ref={hostRef}>
          <canvas ref={canvasRef} />
          {loading && <div className="s2-center"><div className="hud-box">Kamera ve model yükleniyor…</div></div>}
          {!running && !loading && (
            <div className="s2-calib" data-testid="calibration-panel">
              <strong>Hazırlık kontrolü · {sideLabel(p.side)} {def.region === 'omuz' || def.region === 'dirsek' ? 'kol' : 'bacak'}</strong>
              <ul>
                {(Object.keys(CHECK_TEXT) as CheckId[]).map((k) => (
                  <li key={k} className={checks[k] ? 'ok' : ''} data-testid={`check-${k}`}>
                    <span aria-hidden>{checks[k] ? '✅' : k === 'still' && calibPct > 0 ? '⏳' : '⬜'}</span> {CHECK_TEXT[k][0]}
                    {k === 'still' && calibPct > 0 && calibPct < 1 && <span> %{Math.round(calibPct * 100)}</span>}
                    {k === 'view' && !checks.view && <span className="muted"> – {def.view === 'front' ? 'kameraya yüzünüzü dönün' : 'kameraya yan dönün'}</span>}
                  </li>
                ))}
              </ul>
              <div className="row between">
                <span className="small" style={{ color: '#cbd5e1' }} data-testid="calib-stats">{hud.fps} fps · {hud.inferMs} ms · {hud.model}</span>
                <button className="linkish" onClick={skipCalibration}>Kalibrasyonu atla</button>
              </div>
            </div>
          )}
          {running && (
            <>
              <div className="hud-top">
                <div className="hud-box" style={{ minWidth: 120 }}>
                  <div className="lbl">Doğru / Hatalı{sets > 1 ? ` · Set ${Math.floor(setNo)}/${sets}` : ''}</div>
                  <div className="big" data-testid="rep-count">{hud.correct + hud.faulty}<span style={{ fontSize: '1rem', opacity: 0.7 }}> / {totalReps}</span></div>
                  <div className="lbl"><span style={{ color: MARK_COLORS.ok }}>✔ {hud.correct}</span> · <span style={{ color: MARK_COLORS.error }}>✖ {hud.faulty}</span></div>
                </div>
                <div className="hud-box" style={{ minWidth: 140, textAlign: 'right' }}>
                  <div className="lbl">{def.angleLabel}</div>
                  <div className="big" data-testid="angle">{hud.angle === null ? '–' : `${Math.round(hud.angle)}°`}</div>
                  <div className="lbl">Hedef {p.targetAngle}°</div>
                  <div className="gauge"><div style={{ width: `${Math.max(0, Math.min(1, hud.angle === null ? 0 : (hud.angle - def.restAngle) / (p.targetAngle - def.restAngle))) * 100}%` }} /></div>
                </div>
              </div>
              <div className="s2-status">
                <span className="state-chip" style={{ borderColor: statusColor, color: statusColor }} data-testid="engine-state">{hud.state}</span>
                <span className="state-chip">Güvenilirlik %{Math.round(hud.confidence * 100)}</span>
                <span className="state-chip">⏱ {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}</span>
                <span className="state-chip">{hud.fps} fps · {hud.inferMs} ms · {hud.model}</span>
              </div>
            </>
          )}
          <div className="feedback" aria-live="polite">
            {!hud.reliable && running && hud.feedback.length === 0 && <div className="msg warn">Ölçüm güvenilir değil – pozisyonunuzu kontrol edin</div>}
            {hud.feedback.map((m) => (
              <div key={m.key} className={`msg ${m.level === 'praise' ? 'good' : m.level === 'guidance' ? '' : 'warn'}`}>{m.text}</div>
            ))}
          </div>
          {paused && <div className="s2-center"><div className="hud-box" style={{ fontSize: '1.2rem' }}>⏸ Duraklatıldı</div></div>}
        </div>
        <div className="controls s2-controls">
          <button onClick={() => setShowRef(!showRef)}>{showRef ? '🎬 Gizle' : '🎬 Video'}</button>
          <button onClick={() => setVoice(!voice)}>{voice ? '🔊' : '🔇'}</button>
          <button onClick={() => setPause(!paused)}>{paused ? '▶' : '⏸'}</button>
          {vc.supported && <button className={mic ? 'mic on' : ''} onClick={() => setMic(!mic)}>🎙️</button>}
          <button className="primary" onClick={finish} data-testid="finish-session">Bitir</button>
        </div>
        <div className="s2-legend" aria-label="Renk açıklaması">
          <span><i style={{ background: MARK_COLORS.ok }} /> doğru</span>
          <span><i style={{ background: MARK_COLORS.warn }} /> düzeltme</span>
          <span><i style={{ background: MARK_COLORS.error }} /> hata</span>
          <span><i style={{ background: MARK_COLORS.unreliable }} /> güvenilmez</span>
          <span><i style={{ background: MARK_COLORS.stable }} /> 🔒 sabit</span>
        </div>
      </div>
    );
  }

  const s = summary;
  const issues = s ? Object.entries(s.formIssueCounts) : [];
  return (
    <div className="stack" data-testid="session-summary">
      <div className="card">
        <h1>Seans özeti</h1>
        <p className="muted">{def.name} · {sideLabel(p.side)} · {sourceKind === 'camera' ? 'Kamera' : 'Sentetik demo'}</p>
        {s && (
          <div className="kpis">
            <div className="kpi"><div className="v" data-testid="summary-reps">{s.repCount}/{s.targetReps}</div><div className="l">Tekrar</div></div>
            <div className="kpi"><div className="v" style={{ color: 'var(--good)' }}>{s.correctReps}</div><div className="l">Doğru tekrar</div></div>
            <div className="kpi"><div className="v" style={{ color: 'var(--bad)' }} data-testid="summary-faulty">{s.faultyReps}</div><div className="l">Hatalı tekrar</div></div>
            <div className="kpi"><div className="v">{deg(s.bestAngle)}</div><div className="l">En iyi açı (hedef {s.targetAngle}°)</div></div>
            <div className="kpi"><div className="v">{pct(s.targetHitRate)}</div><div className="l">Hedefe ulaşan</div></div>
            <div className="kpi"><div className="v">{s.qualityScore}</div><div className="l">Kalite /100</div></div>
            <div className="kpi"><div className="v">%{Math.round((1 - s.unreliableRatio) * 100)}</div><div className="l">Güvenilir ölçüm süresi</div></div>
            <div className="kpi"><div className="v">{s.durationSec}s</div><div className="l">Süre</div></div>
          </div>
        )}
        {s && s.unreliableRatio > 0.3 && <div className="notice warn" style={{ marginTop: 10 }}>Seansın %{Math.round(s.unreliableRatio * 100)}'ünde ölçüm güvenilir değildi; sonuçları dikkatle yorumlayın.</div>}
        {issues.length > 0 && (
          <div className="notice warn" style={{ marginTop: 12 }}>
            <strong>Dikkat edilecekler</strong>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
              {issues.map(([k, v]) => <li key={k}>{FORM_MESSAGES[k as keyof typeof FORM_MESSAGES]} ({v} tekrar)</li>)}
            </ul>
          </div>
        )}
      </div>
      {s && s.timeline.length > 1 && (
        <div className="card">
          <LineChart title="Eklem açısı – zaman" unit="°" points={s.timeline.map(([t, a]) => ({ x: t, y: a, label: `${t.toFixed(1)} sn` }))} reference={{ value: s.targetAngle, label: `Hedef ${s.targetAngle}°` }} xTickFormat={(x) => `${Math.round(x)}s`} />
        </div>
      )}
      {p.patientId ? (
        <div className="card">
          {!saved ? (
            <>
              <PainScale label="Egzersiz sonrası ağrınız (0-10)" value={painAfter} onChange={setPainAfter} />
              <div className="field">
                <label>Doktorunuza not (isteğe bağlı)</label>
                <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Örn. dizimde hafif zorlanma hissettim" />
              </div>
              <div className="row">
                <button className="ghost" onClick={p.onExit}>Kaydetmeden çık</button>
                <button className="primary" style={{ flex: 1 }} onClick={save} disabled={!s} data-testid="save-session">Kaydet</button>
              </div>
            </>
          ) : (
            <>
              <p data-testid="saved-ok">✅ Seans kaydedildi.</p>
              <button className="primary big" onClick={p.onExit}>Egzersiz listesine dön</button>
            </>
          )}
        </div>
      ) : (
        <div className="card row">
          <button onClick={() => { setSummary(null); setStage('setup'); }}>Tekrar dene</button>
          <button className="primary" style={{ flex: 1 }} onClick={p.onExit}>Kapat</button>
        </div>
      )}
    </div>
  );
}
