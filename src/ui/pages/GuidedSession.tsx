import { useEffect, useMemo, useRef, useState } from 'react';
import { getExercise, type ExerciseId } from '../../core/exercises';
import { buildGuidedPlan, guidedSummary } from '../../core/guided';
import type { SessionSummary } from '../../core/analyzer';
import type { SideSetting } from '../../core/types';
import { COMMAND_HELP, setVoiceEnabled, speak, stopSpeaking, type VoiceCommand } from '../../platform/voice';
import { keepAwake, vibrate } from '../../platform';
import { ExerciseIntro, narrationFor } from '../components/ExerciseIntro';
import { PainScale } from '../components/PainScale';
import { useVoiceCommands } from '../components/useVoiceCommands';
import { store } from '../appStore';
import { narrate } from '../../platform/voice';
import { VoiceAssistantControl } from '../components/VoiceAssistantControl';

interface Props {
  exerciseId: ExerciseId;
  side: SideSetting;
  targetReps: number;
  sets?: number;
  patientId?: string;
  assignmentId?: string;
  /** Doctor-prescribed hold per repetition (or total duration for a single hold), seconds. */
  holdSec?: number;
  onExit: () => void;
}

type Stage = 'setup' | 'running' | 'done';

/** Voice-led timer session for exercises that are not angle-tracked (quad sets, balance, ...). */
export function GuidedSession(p: Props) {
  const def = getExercise(p.exerciseId);
  const side = p.side === 'left' ? 'left' : 'right';
  const sets = Math.max(1, p.sets ?? 1);
  const hold = p.holdSec && p.holdSec > 0 ? p.holdSec : def.guided!.holdSec;
  const plan = useMemo(() => buildGuidedPlan(def, p.targetReps, sets, 30, hold), [def, p.targetReps, sets, hold]);
  const [stage, setStage] = useState<Stage>('setup');
  const [voice] = useState(true);
  const [mic, setMic] = useState(false);
  const [painBefore, setPainBefore] = useState<number>();
  const [painAfter, setPainAfter] = useState<number>();
  const [note, setNote] = useState('');
  const [step, setStep] = useState(0);
  const [remaining, setRemaining] = useState(plan[0].durationSec);
  const [paused, setPaused] = useState(false);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [saved, setSaved] = useState(false);
  const startedAt = useRef('');
  const startMs = useRef(0);
  const completedReps = useRef(0);
  const release = useRef<() => void>(() => {});

  useEffect(() => setVoiceEnabled(voice), [voice]);

  const finish = () => {
    stopSpeaking();
    release.current();
    const s = guidedSummary(def, p.side, completedReps.current, p.targetReps * sets, (Date.now() - startMs.current) / 1000);
    setSummary(s);
    setStage('done');
  };

  const start = async () => {
    completedReps.current = 0;
    startedAt.current = new Date().toISOString();
    startMs.current = Date.now();
    setPaused(false);
    setStage('running');
    goTo(0);
    release.current = await keepAwake();
  };

  // countdown engine (refs hold the live state; React state only mirrors it for display)
  const stepRef = useRef(0);
  const remRef = useRef(plan[0].durationSec);
  const finishRef = useRef(finish);
  finishRef.current = finish;
  useEffect(() => {
    if (stage !== 'running' || paused) return;
    const id = setInterval(() => {
      const cur = plan[stepRef.current];
      if (cur.kind === 'done') {
        clearInterval(id);
        finishRef.current();
        return;
      }
      remRef.current = Math.round((remRef.current - 0.1) * 10) / 10;
      const r = remRef.current;
      if (cur.countdown && Number.isInteger(r) && r > 0 && r <= 3) speak(String(r), { dedupeMs: 0 });
      if (r <= 0) {
        if (cur.kind === 'hold') {
          completedReps.current++;
          vibrate(40);
        }
        goTo(stepRef.current + 1);
        return;
      }
      setRemaining(r);
    }, 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, paused]);

  function goTo(n: number) {
    const idx = Math.min(plan.length - 1, n);
    stepRef.current = idx;
    remRef.current = plan[idx].durationSec;
    setStep(idx);
    setRemaining(plan[idx].durationSec);
    speak(plan[idx].say, { interrupt: true, dedupeMs: 0 });
  }

  const skip = () => goTo(stepRef.current + 1);

  const onCommand = (cmd: VoiceCommand) => {
    if (stage === 'setup') {
      if (cmd === 'start') void start();
      if (cmd === 'repeat') narrate(narrationFor(def));
      if (cmd === 'help') speak(COMMAND_HELP, { interrupt: true, dedupeMs: 0 });
      return;
    }
    if (stage !== 'running') return;
    if (cmd === 'pause') {
      setPaused(true);
      speak('Duraklatıldı. Devam demeniz yeterli.', { interrupt: true, dedupeMs: 0 });
    } else if (cmd === 'resume' || cmd === 'start') {
      setPaused(false);
      speak('Devam ediyoruz.', { interrupt: true, dedupeMs: 0 });
    } else if (cmd === 'finish') finish();
    else if (cmd === 'next') skip();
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
      source: 'synthetic',
      painBefore,
      painAfter,
      patientNote: note.trim() || undefined,
      summary: { ...summary },
    });
    setSaved(true);
  };

  const micButton = vc.supported && (
    <button className={`mic ${mic ? 'on' : ''}`} onClick={() => setMic(!mic)} data-testid="mic">
      {mic ? '🎙️ Dinliyor' : '🎙️ Sesli komut'}
    </button>
  );

  if (stage === 'setup') {
    return (
      <div className="stack">
        <ExerciseIntro def={def} side={side} />
        <div className="card">
          <div className="kpis">
            <div className="kpi"><div className="v">{p.targetReps}{sets > 1 ? ` × ${sets}` : ''}</div><div className="l">Tekrar × set</div></div>
            <div className="kpi"><div className="v">{hold} sn</div><div className="l">Her tekrar</div></div>
            <div className="kpi"><div className="v">⏱ 🔊</div><div className="l">Sesli zamanlayıcı</div></div>
          </div>
          {p.patientId && <div style={{ marginTop: 12 }}><PainScale label="Egzersiz öncesi ağrınız (0-10)" value={painBefore} onChange={setPainBefore} /></div>}
          <VoiceAssistantControl />
          {(def.id === 'quad_set' || def.id === 'hamstring_set') && <p className="small"><a href="#/isometric">Deneysel kamera analizi (araştırma)</a> – kasılmayı ölçtüğü doğrulanmamıştır.</p>}
          <div className="row" style={{ marginTop: 12 }}>
            <button className="ghost" onClick={p.onExit}>Geri</button>
            {micButton}
            <button className="primary big" style={{ flex: 1, width: 'auto' }} onClick={start} data-testid="start-guided">Başla</button>
          </div>
          {mic && <p className="small muted">{COMMAND_HELP}{vc.lastHeard ? ` · Duyulan: “${vc.lastHeard}”` : ''}{vc.state === 'denied' ? ' · Mikrofon izni verilmedi.' : ''}</p>}
        </div>
      </div>
    );
  }

  if (stage === 'running') {
    const cur = plan[step];
    const frac = cur.durationSec ? remaining / cur.durationSec : 0;
    const R = 54;
    const C = 2 * Math.PI * R;
    const label = cur.kind === 'hold' ? def.guided!.cue : cur.kind === 'prepare' ? 'Hazırlanın' : cur.kind === 'set_rest' ? 'Set arası mola' : def.guided!.release;
    const color = cur.kind === 'hold' ? 'var(--primary)' : 'var(--accent)';
    return (
      <div className="stack" data-testid="guided-running">
        <div className="card" style={{ textAlign: 'center' }}>
          <p className="muted small" style={{ margin: 0 }}>{def.name}</p>
          <p style={{ margin: '4px 0' }}><strong>Set {cur.set}/{sets}</strong> · Tekrar {Math.min(cur.rep, p.targetReps)}/{p.targetReps}</p>
          <div className="timer-ring">
            <svg viewBox="0 0 120 120">
              <circle cx={60} cy={60} r={R} fill="none" stroke="var(--surface-2)" strokeWidth={10} />
              <circle cx={60} cy={60} r={R} fill="none" stroke={color} strokeWidth={10} strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} />
            </svg>
            <div className="center">
              <div>
                <div className="sec" data-testid="guided-seconds">{Math.ceil(remaining)}</div>
                <div style={{ fontWeight: 700, color }} data-testid="guided-label">{paused ? 'Duraklatıldı' : label}</div>
              </div>
            </div>
          </div>
          <p className="small muted" data-testid="guided-done-reps">Tamamlanan: {completedReps.current}/{p.targetReps * sets}</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <button onClick={() => setPaused(!paused)}>{paused ? '▶ Devam' : '⏸ Duraklat'}</button>
            <button onClick={skip}>⏭ Atla</button>
            {micButton}
            <button className="primary" onClick={finish} data-testid="finish-guided">Bitir</button>
          </div>
          {mic && <p className="small muted" style={{ marginTop: 8 }}>{COMMAND_HELP}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="stack" data-testid="session-summary">
      <div className="card">
        <h1>Seans özeti</h1>
        <p className="muted">{def.name}</p>
        {summary && (
          <div className="kpis">
            <div className="kpi"><div className="v" data-testid="summary-reps">{summary.repCount}/{summary.targetReps}</div><div className="l">Tamamlanan tekrar</div></div>
            <div className="kpi"><div className="v">{Math.round(summary.durationSec / 60)} dk {summary.durationSec % 60} sn</div><div className="l">Süre</div></div>
            <div className="kpi"><div className="v">%{summary.qualityScore}</div><div className="l">Tamamlama</div></div>
          </div>
        )}
      </div>
      {p.patientId ? (
        <div className="card">
          {!saved ? (
            <>
              <PainScale label="Egzersiz sonrası ağrınız (0-10)" value={painAfter} onChange={setPainAfter} />
              <div className="field">
                <label>Doktorunuza not (isteğe bağlı)</label>
                <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
              <div className="row">
                <button className="ghost" onClick={p.onExit}>Kaydetmeden çık</button>
                <button className="primary" style={{ flex: 1 }} onClick={save} data-testid="save-session">Kaydet</button>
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
          <button onClick={() => setStage('setup')}>Tekrar dene</button>
          <button className="primary" style={{ flex: 1 }} onClick={p.onExit}>Kapat</button>
        </div>
      )}
    </div>
  );
}
