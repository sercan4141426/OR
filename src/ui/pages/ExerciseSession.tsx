import { useCallback, useEffect, useRef, useState } from 'react';
import { ExerciseAnalyzer, type AnalyzerEvent, type FrameAnalysis, type SessionSummary } from '../../core/analyzer';
import { FORM_MESSAGES, getExercise, type ExerciseId } from '../../core/exercises';
import type { PoseFrame, SideSetting } from '../../core/types';
import type { Compensation } from '../../core/synthetic';
import type { PoseSource } from '../../pose/PoseSource';
import { CameraError, CameraPoseSource } from '../../pose/CameraPoseSource';
import { SyntheticPoseSource } from '../../pose/SyntheticPoseSource';
import { activeDelegate } from '../../pose/mediapipe';
import { drawPose } from '../components/drawPose';
import { PainScale } from '../components/PainScale';
import { LineChart } from '../components/LineChart';
import { keepAwake, setVoiceEnabled, speak, vibrate } from '../../platform';
import { COMMAND_HELP, narrate, type VoiceCommand } from '../../platform/voice';
import { ExerciseIntro, narrationFor } from '../components/ExerciseIntro';
import { useVoiceCommands } from '../components/useVoiceCommands';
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

type Stage = 'setup' | 'running' | 'done';
type SourceKind = 'camera' | 'synthetic';

interface Hud {
  angle: number | null;
  reps: number;
  progress: number;
  visible: boolean;
  viewOk: boolean;
  issues: string[];
  fps: number;
  status: string;
}

const initialHud: Hud = { angle: null, reps: 0, progress: 0, visible: true, viewOk: true, issues: [], fps: 0, status: '' };

export function ExerciseSession(p: SessionProps) {
  const def = getExercise(p.exerciseId);
  const sets = Math.max(1, p.sets ?? 1);
  const totalReps = p.targetReps * sets;
  const side = p.side === 'bilateral' ? 'left' : p.side;
  const [stage, setStage] = useState<Stage>('setup');
  const [sourceKind, setSourceKind] = useState<SourceKind>(import.meta.env.MODE === 'artifact' ? 'synthetic' : 'camera');
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [voice, setVoice] = useState(true);
  const [mic, setMic] = useState(false);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const [simulateFaults, setSimulateFaults] = useState(false);
  const [painBefore, setPainBefore] = useState<number>();
  const [painAfter, setPainAfter] = useState<number>();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [hud, setHud] = useState<Hud>(initialHud);
  const [messages, setMessages] = useState<{ id: number; text: string; kind: 'info' | 'warn' | 'good' }[]>([]);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [saved, setSaved] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoHost = useRef<HTMLDivElement>(null);
  const sourceRef = useRef<PoseSource | null>(null);
  const analyzerRef = useRef<ExerciseAnalyzer | null>(null);
  const lastFrame = useRef<{ frame: PoseFrame | null; res: FrameAnalysis | null }>({ frame: null, res: null });
  const startedAt = useRef<string>('');
  const releaseWake = useRef<() => void>(() => {});
  const msgId = useRef(0);

  useEffect(() => setVoiceEnabled(voice), [voice]);

  const pushMsg = useCallback((text: string, kind: 'info' | 'warn' | 'good') => {
    const id = ++msgId.current;
    setMessages((m) => [...m.slice(-1), { id, text, kind }]);
    setTimeout(() => setMessages((m) => m.filter((x) => x.id !== id)), 3500);
  }, []);

  const handleEvents = useCallback(
    (events: AnalyzerEvent[], an: ExerciseAnalyzer) => {
      for (const e of events) {
        switch (e.type) {
          case 'rep': {
            const n = e.rep.index;
            vibrate(60);
            const extra = e.rep.reachedTarget ? '' : ' Biraz daha ileri gitmeyi deneyin.';
            const setDone = sets > 1 && n % p.targetReps === 0 && n < totalReps;
            const inSet = ((n - 1) % p.targetReps) + 1;
            speak(setDone ? `${inSet}. Set ${n / p.targetReps} tamamlandı. 30 saniye dinlenin.` : `${inSet}${extra}`, { interrupt: true, dedupeMs: 0 });
            if (setDone) pushMsg(`Set ${n / p.targetReps}/${sets} tamamlandı – 30 sn dinlenin`, 'good');
            pushMsg(`${n}. tekrar · ${Math.round(e.rep.peakAngle)}°${e.rep.reachedTarget ? ' ✓ hedef' : ''}`, e.rep.reachedTarget ? 'good' : 'info');
            break;
          }
          case 'partial':
            speak('Hareketi tamamlayın.');
            pushMsg(`Yarım tekrar (${Math.round(e.peakAngle)}°) sayılmadı`, 'warn');
            break;
          case 'issue':
            speak(FORM_MESSAGES[e.issue]);
            pushMsg(FORM_MESSAGES[e.issue], 'warn');
            break;
          case 'target_reached':
            vibrate([30, 40, 30]);
            break;
          case 'hold_start':
            speak(`Tutun, ${e.holdSec} saniye`, { interrupt: true, dedupeMs: 0 });
            break;
          case 'hold_tick':
            speak(String(e.second), { interrupt: true, dedupeMs: 0 });
            break;
          case 'hold_done':
            speak('Yavaşça bırakın', { interrupt: true, dedupeMs: 0 });
            break;
          case 'visibility_lost':
            pushMsg('Vücudunuz kamerada tam görünmüyor', 'warn');
            break;
          case 'complete':
            vibrate([100, 60, 100]);
            speak(`Tebrikler! ${an.targetReps} tekrarı tamamladınız.`, { interrupt: true, dedupeMs: 0 });
            pushMsg('Hedef tekrar sayısı tamamlandı! 🎉', 'good');
            break;
        }
      }
    },
    [pushMsg],
  );

  const resizeCanvas = useCallback(() => {
    const c = canvasRef.current;
    const host = stageRef.current;
    if (!c || !host) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(host.clientWidth * dpr);
    c.height = Math.round(host.clientHeight * dpr);
  }, []);

  const stopSource = useCallback(() => {
    sourceRef.current?.stop();
    sourceRef.current = null;
    releaseWake.current();
  }, []);

  useEffect(() => stopSource, [stopSource]);

  const start = async () => {
    setError(null);
    setLoading(true);
    const analyzer = new ExerciseAnalyzer({ exerciseId: p.exerciseId, side: p.side, targetAngle: p.targetAngle, targetReps: totalReps });
    analyzerRef.current = analyzer;
    const comp: Compensation | undefined = simulateFaults
      ? { trunkLateral: 22, shoulderHike: 0.09, elbowBend: 55, upperArmSwing: 55, asymmetry: 25, trunkForward: 60 }
      : undefined;
    const source: PoseSource =
      sourceKind === 'camera'
        ? new CameraPoseSource({ facingMode: facing })
        : new SyntheticPoseSource({
            exerciseId: p.exerciseId,
            side,
            reps: 3,
            peak: def.direction === 'increase' ? p.targetAngle + 3 : p.targetAngle - 3,
            peakJitter: 8,
            noise: 0.003,
            repSec: 3.2 + (def.holdSec ?? 0),
            holdSec: def.holdSec ?? 0.5,
            compensation: comp,
            // match the screen orientation so the synthetic subject fills the view
            ...(window.innerHeight > window.innerWidth ? { aspect: 3 / 4, pxPerMeter: def.posture === 'supine' ? 0.4 : 0.32 } : { aspect: 4 / 3, pxPerMeter: 0.42 }),
          });
    sourceRef.current = source;
    setStage('running');
    setHud(initialHud);
    setMessages([]);
    startedAt.current = new Date().toISOString();
    let lastHud = 0;
    const onFrame = (frame: PoseFrame | null) => {
      const res = frame && !pausedRef.current ? analyzer.process(frame) : null;
      lastFrame.current = { frame, res };
      if (res) handleEvents(res.events, analyzer);
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) {
        const aspect = source.video ? source.video.videoWidth / Math.max(1, source.video.videoHeight) || 4 / 3 : frame?.aspect ?? 4 / 3;
        drawPose(ctx, frame, {
          mirrored: source.mirrored,
          joint: def.chain(side),
          angle: res?.angle ?? null,
          ok: res ? res.activeIssues.length === 0 : true,
          aspect,
        });
      }
      const now = performance.now();
      if (now - lastHud > 90) {
        lastHud = now;
        setHud({
          angle: res?.angle ?? null,
          reps: analyzer.repCount,
          progress: res ? Math.max(0, Math.min(1.1, res.progress)) : 0,
          visible: !!res?.visible,
          viewOk: res?.viewOk ?? true,
          issues: res?.activeIssues ?? [],
          fps: source instanceof CameraPoseSource ? source.stats.inferenceFps : 30,
          status: frame ? '' : 'Kişi algılanmadı – kameranın karşısına geçin',
        });
      }
    };
    try {
      // wait until the running stage (canvas + video host) is mounted
      for (let i = 0; i < 60 && !canvasRef.current; i++) await new Promise((r) => setTimeout(r, 16));
      resizeCanvas();
      if (source.video && videoHost.current) {
        videoHost.current.replaceChildren(source.video);
        source.video.className = source.mirrored ? 'mirrored' : '';
      }
      await source.start(onFrame);
      releaseWake.current = await keepAwake();
      speak(`${def.shortName} başlıyor. ${sets > 1 ? `${sets} set, her sette ` : ''}${p.targetReps} tekrar.`, { interrupt: true });
    } catch (e) {
      stopSource();
      setStage('setup');
      setError(e instanceof CameraError ? e.message : `Başlatılamadı: ${(e as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (stage !== 'running') return;
    window.addEventListener('resize', resizeCanvas);
    return () => window.removeEventListener('resize', resizeCanvas);
  }, [stage, resizeCanvas]);

  const setPause = (v: boolean) => {
    pausedRef.current = v;
    setPaused(v);
  };

  const onCommand = (cmd: VoiceCommand) => {
    if (stage === 'setup') {
      if (cmd === 'start') void start();
      if (cmd === 'repeat') narrate(narrationFor(def, p.targetAngle));
      if (cmd === 'help') speak(COMMAND_HELP, { interrupt: true, dedupeMs: 0 });
      return;
    }
    if (stage !== 'running') return;
    if (cmd === 'pause') {
      setPause(true);
      speak('Duraklatıldı. Devam demeniz yeterli.', { interrupt: true, dedupeMs: 0 });
    } else if (cmd === 'resume' || cmd === 'start') {
      setPause(false);
      speak('Devam ediyoruz.', { interrupt: true, dedupeMs: 0 });
    } else if (cmd === 'finish') finish();
    else if (cmd === 'repeat') speak(def.instructions.slice(1).join(' '), { interrupt: true, dedupeMs: 0 });
    else if (cmd === 'help') speak(COMMAND_HELP, { interrupt: true, dedupeMs: 0 });
  };
  const vc = useVoiceCommands(mic, onCommand);
  const micButton = vc.supported && (
    <button className={`mic ${mic ? 'on' : ''}`} onClick={() => setMic(!mic)} data-testid="mic">
      {mic ? '🎙️ Dinliyor' : '🎙️ Sesli komut'}
    </button>
  );

  const finish = () => {
    setPause(false);
    stopSource();
    window.speechSynthesis?.cancel();
    const s = analyzerRef.current?.summary() ?? null;
    setSummary(s);
    setStage('done');
  };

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

  if (stage === 'setup') {
    return (
      <div className="stack">
        <ExerciseIntro def={def} side={side} targetAngle={p.targetAngle} />
        <div className="card">
          <div className="kpis">
            <div className="kpi"><div className="v">{p.targetReps}{p.sets && p.sets > 1 ? ` × ${p.sets}` : ''}</div><div className="l">Tekrar × set</div></div>
            <div className="kpi"><div className="v">{p.targetAngle}°</div><div className="l">Hedef açı</div></div>
            <div className="kpi"><div className="v">{def.view === 'front' ? 'Önden' : 'Yandan'}</div><div className="l">Kamera açısı{def.posture === 'supine' ? ' (yer hizası)' : ''}</div></div>
            {def.holdSec ? <div className="kpi"><div className="v">{def.holdSec} sn</div><div className="l">Son noktada tutma</div></div> : null}
          </div>
        </div>
        <div className="card">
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
                <input type="checkbox" style={{ width: 22, minHeight: 22 }} checked={simulateFaults} onChange={(e) => setSimulateFaults(e.target.checked)} />
                Hatalı form simülasyonu (kompansasyonlar)
              </label>
            )}
          </div>
          <label className="row" style={{ color: 'var(--text)' }}>
            <input type="checkbox" style={{ width: 22, minHeight: 22 }} checked={voice} onChange={(e) => setVoice(e.target.checked)} />
            Sesli asistan
          </label>
          {mic && <p className="small muted">{COMMAND_HELP}{vc.lastHeard ? ` · Duyulan: “${vc.lastHeard}”` : ''}{vc.state === 'denied' ? ' · Mikrofon izni verilmedi.' : ''}</p>}
          {error && <p className="error" role="alert">{error}</p>}
          <div className="row" style={{ marginTop: 12 }}>
            <button className="ghost" onClick={p.onExit}>Geri</button>
            {micButton}
            <button className="primary big" style={{ flex: 1, width: 'auto' }} disabled={loading} onClick={start} data-testid="start-session">
              {loading ? 'Yükleniyor…' : 'Egzersize başla'}
            </button>
          </div>
          {sourceKind === 'camera' && <p className="muted small" style={{ marginTop: 8 }}>Görüntüler cihazınızda işlenir, hiçbir yere gönderilmez.</p>}
        </div>
      </div>
    );
  }

  if (stage === 'running') {
    const pr = Math.max(0, Math.min(1, hud.progress));
    return (
      <div className="session" data-testid="session-running">
        <div className="stage" ref={stageRef}>
          <div ref={videoHost} style={{ position: 'absolute', inset: 0 }} />
          <canvas ref={canvasRef} />
          {loading && <div className="hud-top" style={{ justifyContent: 'center', top: '45%' }}><div className="hud-box">Model yükleniyor…</div></div>}
          <div className="hud-top">
            <div className="hud-box" style={{ minWidth: 110 }}>
              <div className="lbl">Tekrar{sets > 1 ? ` · Set ${Math.min(sets, Math.floor(hud.reps / p.targetReps) + 1)}/${sets}` : ''}</div>
              <div className="big" data-testid="rep-count">{hud.reps}<span style={{ fontSize: '1rem', opacity: 0.7 }}> / {totalReps}</span></div>
            </div>
            <div className="hud-box" style={{ minWidth: 130, textAlign: 'right' }}>
              <div className="lbl">{def.shortName}</div>
              <div className="big" data-testid="angle">{hud.angle === null ? '–' : `${Math.round(hud.angle)}°`}</div>
              <div className="gauge"><div style={{ width: `${pr * 100}%` }} /></div>
              <div className="lbl">Hedef {p.targetAngle}°{sourceKind === 'camera' ? ` · ${hud.fps} fps${activeDelegate ? ' ' + activeDelegate : ''}` : ' · sentetik'}</div>
            </div>
          </div>
          {paused && <div className="hud-top" style={{ justifyContent: 'center', top: '40%' }}><div className="hud-box" style={{ fontSize: '1.2rem' }}>⏸ Duraklatıldı – “devam” deyin</div></div>}
          <div className="feedback" aria-live="polite">
            {hud.status && <div className="msg warn">{hud.status}</div>}
            {!hud.status && !hud.visible && <div className="msg warn">Gerekli eklemler görünmüyor – tüm vücudunuz kadrajda olsun</div>}
            {!hud.status && hud.visible && !hud.viewOk && (
              <div className="msg warn">{def.view === 'front' ? 'Kameraya yüzünüzü dönün' : 'Kameraya yan dönün'}</div>
            )}
            {hud.issues.map((i) => <div key={i} className="msg warn">{FORM_MESSAGES[i as keyof typeof FORM_MESSAGES]}</div>)}
            {messages.map((m) => <div key={m.id} className={`msg ${m.kind}`}>{m.text}</div>)}
          </div>
        </div>
        <div className="controls">
          <button onClick={() => setVoice(!voice)}>{voice ? '🔊 Ses' : '🔇 Sessiz'}</button>
          <button onClick={() => setPause(!paused)}>{paused ? '▶' : '⏸'}</button>
          {vc.supported && <button className={mic ? 'mic on' : ''} onClick={() => setMic(!mic)}>🎙️</button>}
          <button className="primary" onClick={finish} data-testid="finish-session">Bitir</button>
        </div>
      </div>
    );
  }

  // done
  const s = summary;
  return (
    <div className="stack" data-testid="session-summary">
      <div className="card">
        <h1>Seans özeti</h1>
        <p className="muted">{def.name} · {sideLabel(p.side)} · {sourceKind === 'camera' ? 'Kamera' : 'Sentetik demo'}</p>
        {s && (
          <div className="kpis">
            <div className="kpi"><div className="v" data-testid="summary-reps">{s.repCount}/{s.targetReps}</div><div className="l">Tekrar</div></div>
            <div className="kpi"><div className="v">{deg(s.bestAngle)}</div><div className="l">En iyi açı (hedef {s.targetAngle}°)</div></div>
            <div className="kpi"><div className="v">{pct(s.targetHitRate)}</div><div className="l">Hedefe ulaşan tekrar</div></div>
            <div className="kpi"><div className="v">{s.qualityScore}</div><div className="l">Kalite skoru /100</div></div>
            <div className="kpi"><div className="v">{s.durationSec}s</div><div className="l">Süre</div></div>
            <div className="kpi"><div className="v">{s.meanRepDurationSec ?? '–'}s</div><div className="l">Ort. tekrar süresi</div></div>
          </div>
        )}
        {s && Object.keys(s.formIssueCounts).length > 0 && (
          <div className="notice warn" style={{ marginTop: 12 }}>
            <strong>Dikkat edilecekler</strong>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
              {Object.entries(s.formIssueCounts).map(([k, v]) => (
                <li key={k}>{FORM_MESSAGES[k as keyof typeof FORM_MESSAGES]} ({v} tekrar)</li>
              ))}
            </ul>
          </div>
        )}
      </div>
      {s && s.timeline.length > 1 && (
        <div className="card">
          <LineChart
            title="Eklem açısı – zaman"
            unit="°"
            points={s.timeline.map(([t, a]) => ({ x: t, y: a, label: `${t.toFixed(1)} sn` }))}
            reference={{ value: s.targetAngle, label: `Hedef ${s.targetAngle}°` }}
            xTickFormat={(x) => `${Math.round(x)}s`}
          />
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
              <p data-testid="saved-ok">✅ Seans kaydedildi. Sonuçlarınızı "Doktoruma gönder" ile paylaşabilirsiniz.</p>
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
