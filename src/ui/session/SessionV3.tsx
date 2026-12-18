import { useCallback, useEffect, useRef, useState } from 'react';
import { ExerciseEngine, UNRELIABLE_TEXT, type EngineFrame, type EngineSummary, type UnreliableReason } from '../../core/engine/engine';
import { FORM_MESSAGES, getExercise, viewMatches, type ExerciseId } from '../../core/exercises';
import { VoiceCoach, type CoachUtter } from '../../core/coach';
import type { PoseFrame, SideSetting } from '../../core/types';
import { NOISE_PRESETS, type Compensation } from '../../core/synthetic';
import type { PoseSource } from '../../pose/PoseSource';
import { CameraError, CameraPoseSource } from '../../pose/CameraPoseSource';
import { preloadPose } from '../../pose/mediapipe';
import { SyntheticPoseSource } from '../../pose/SyntheticPoseSource';
import { keepAwake, vibrate } from '../../platform';
import { assistant } from '../../platform/assistant';
import { ReferencePanel } from '../reference/ReferencePanel';
import { PainScale } from '../components/PainScale';
import { LineChart } from '../components/LineChart';
import { RegionLabel } from '../components/BodyMap';
import { VoiceAssistantControl } from '../components/VoiceAssistantControl';
import { drawEngineFrame, landmarkBox, meanLuma } from './drawEngine';
import { PipWindow } from './PipWindow';
import { OverlayPredictor } from './overlayPredictor';
import { AssistantDock, ConcernButton } from '../components/AssistantDock';
import type { DialogAction, DialogContext, DialogReply } from '../../core/dialog/answers';
import { patientDialogBase } from '../dialogContext';
import { reportSymptom } from '../../data/programs';
import { store } from '../appStore';
import { deg, pct, sideLabel } from '../format';

export interface SessionV3Props {
  exerciseId: ExerciseId;
  side: SideSetting;
  targetAngle: number;
  targetReps: number;
  sets?: number;
  patientId?: string;
  assignmentId?: string;
  /** Doctor-prescribed hold at the target (s). */
  holdSec?: number;
  /** Doctor safety limits (independent of the target). */
  maxAngle?: number;
  minAngle?: number;
  week?: number;
  surgeryLabel?: string;
  doctorNote?: string;
  onExit: () => void;
  /** Voice/menu navigation between today's exercises (optional). */
  onNext?: () => void;
  onPrev?: () => void;
}

type Stage = 'setup' | 'calibration' | 'running' | 'done';
/** Hold-still time before the baseline is taken. */
const CALIB_STILL_MS = 1500;
type CheckId = 'person' | 'visible' | 'distance' | 'view' | 'light' | 'start' | 'still';
/** blocking checks first, advisory (view, light) after */
const CHECK_ORDER: CheckId[] = ['person', 'visible', 'distance', 'start', 'view', 'light', 'still'];
const FAR_SIDE_TEXT = 'Ölçülen bacağınız kameraya yakın tarafta olsun: kameraya diğer yanınızı dönün.';
const CHECKS: Record<CheckId, [string, string]> = {
  person: ['👤', 'Kameranın karşısına geçin'],
  visible: ['🦵', 'Tüm bacağınız kadrajda olsun'],
  distance: ['📏', 'Mesafeyi ayarlayın'],
  view: ['📐', 'Kamera açısını düzeltin'],
  light: ['💡', 'Ortam çok karanlık'],
  start: ['🏁', 'Başlangıç pozisyonuna geçin'],
  still: ['⏱', '2 saniye kıpırdamadan durun'],
};

const isDev = () => {
  try {
    return localStorage.getItem('orthorehab.dev') === '1' || location.search.includes('debug');
  } catch {
    return false;
  }
};

interface Hud {
  angle: number | null;
  correct: number;
  faulty: number;
  reliable: boolean;
  feedback: { key: string; text: string; level: string }[];
  dev: string;
  hint?: 'far_side' | null;
  reason?: string | null;
}

export function SessionV3(p: SessionV3Props) {
  const def = getExercise(p.exerciseId);
  const side = p.side === 'left' ? 'left' : 'right';
  const sets = Math.max(1, p.sets ?? 1);
  const totalReps = p.targetReps * sets;
  const arm = def.region === 'omuz' || def.region === 'dirsek';
  const [stage, setStage] = useState<Stage>('setup');
  const [sourceKind, setSourceKind] = useState<'camera' | 'synthetic'>(import.meta.env.MODE === 'artifact' ? 'synthetic' : 'camera');
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [faults, setFaults] = useState(false);
  const [paused, setPaused] = useState(false);
  const [safetyStop, setSafetyStop] = useState<false | 'limit' | 'red_flag' | 'emergency'>(false);
  const [demoSignal, setDemoSignal] = useState(0);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [symptomNote, setSymptomNote] = useState('');
  const [painBefore, setPainBefore] = useState<number>();
  const [painAfter, setPainAfter] = useState<number>();
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [hud, setHud] = useState<Hud>({ angle: null, correct: 0, faulty: 0, reliable: false, feedback: [], dev: '' });
  const [checks, setChecks] = useState<Record<CheckId, boolean>>({ person: false, visible: false, distance: false, view: false, light: true, start: false, still: false });
  const [toast, setToast] = useState('');
  const [avoid, setAvoid] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [summary, setSummary] = useState<EngineSummary | null>(null);
  const [saved, setSaved] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const stageEl = useRef<HTMLDivElement>(null);
  const videoHost = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scratch = useRef<HTMLCanvasElement | null>(null);
  const sourceRef = useRef<PoseSource | null>(null);
  const engineRef = useRef<ExerciseEngine | null>(null);
  const coachRef = useRef<VoiceCoach | null>(null);
  const stageRef = useRef<Stage>('setup');
  const pausedRef = useRef(false);
  const lumaRef = useRef(128);
  const calib = useRef<{ okFrames: number; start: number | null; lastSpoken: number; startAngle: number | null }>({ okFrames: 0, start: null, lastSpoken: 0, startAngle: null });
  const startedAt = useRef('');
  const startMs = useRef(0);
  const releaseWake = useRef<() => void>(() => {});
  const lastHud = useRef(0);
  const predictor = useRef(new OverlayPredictor());
  // start downloading + initialising the pose model while the patient reads the instructions
  // (after the reference animation has drawn its first frame, so the two do not compete)
  useEffect(() => {
    if (sourceKind !== 'camera') return;
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      preloadPose('full');
    };
    if (performance.getEntriesByName?.('orthorehab:ref-first-frame').length) go();
    let obs: PerformanceObserver | null = null;
    try {
      obs = new PerformanceObserver((l) => l.getEntries().some((e) => e.name === 'orthorehab:ref-first-frame') && go());
      obs.observe({ type: 'mark', buffered: false });
    } catch {
      /* no PerformanceObserver: timeout below */
    }
    const h = setTimeout(go, 2500);
    return () => {
      clearTimeout(h);
      obs?.disconnect();
    };
  }, [sourceKind]);
  const farSideSpoken = useRef(-1e9);
  const drawState = useRef<{ f: EngineFrame | null; aspect: number; mirrored: boolean; transparent: boolean }>({ f: null, aspect: 4 / 3, mirrored: false, transparent: false });
  const frameCount = useRef(0);
  const lastFrame = useRef<EngineFrame | null>(null);

  const speak = (us: CoachUtter[]) => us.forEach((u) => assistant.say({ text: u.text, clips: u.clips, priority: u.priority, key: u.key }));

  const stop = useCallback(() => {
    sourceRef.current?.stop();
    sourceRef.current = null;
    releaseWake.current();
  }, []);
  useEffect(() => () => stop(), [stop]);

  const resize = useCallback(() => {
    const c = canvasRef.current;
    const h = stageEl.current;
    if (!c || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(h.clientWidth * dpr);
    c.height = Math.round(h.clientHeight * dpr);
  }, []);
  useEffect(() => {
    if (stage !== 'calibration' && stage !== 'running') return;
    resize();
    const ro = new ResizeObserver(resize);
    if (stageEl.current) ro.observe(stageEl.current);
    window.addEventListener('orientationchange', resize);
    return () => {
      ro.disconnect();
      window.removeEventListener('orientationchange', resize);
    };
  }, [stage, resize]);
  useEffect(() => {
    const on = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);

  // screen-rate overlay with latency compensation (camera only; measurements are untouched)
  useEffect(() => {
    if (stage !== 'calibration' && stage !== 'running') return;
    let h = 0;
    const loop = () => {
      h = requestAnimationFrame(loop);
      const d = drawState.current;
      const ctx = canvasRef.current?.getContext('2d');
      if (!ctx || !d.transparent || !d.f?.stab) return;
      const pts = predictor.current.predict(performance.now());
      drawEngineFrame(ctx, null, d.aspect, d.f, { mirrored: d.mirrored, chain: def.chain(side), angle: d.f.reliable ? d.f.angle : null, transparent: true, displayLandmarks: pts });
    };
    h = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(h);
  }, [stage, def, side]);

  const setPause = (v: boolean) => {
    pausedRef.current = v;
    setPaused(v);
  };

  const handleFrame = (frame: PoseFrame | null, image: HTMLVideoElement | null) => {
    const eng = engineRef.current;
    const src = sourceRef.current;
    if (!eng || !src) return;
    frameCount.current++;
    if (image && frameCount.current % 30 === 1) {
      scratch.current ??= document.createElement('canvas');
      lumaRef.current = meanLuma(image, scratch.current);
    }
    const f = pausedRef.current ? null : eng.process(frame);
    lastFrame.current = f;
    const ctx = canvasRef.current?.getContext('2d');
    const aspect = image ? image.videoWidth / Math.max(1, image.videoHeight) || 4 / 3 : frame?.aspect ?? 4 / 3;
    // camera: the live <video> is underneath; the skeleton is redrawn at screen rate by the
    // render loop below, extrapolated to "now" (display only) so it does not trail the limb
    drawState.current = { f, aspect, mirrored: src.mirrored, transparent: !!image };
    if (f?.stab) predictor.current.update({ t: f.t, landmarks: f.stab.landmarks, moving: f.stab.tracks.map((q) => q.state === 'moving') });
    else predictor.current.reset();
    if (ctx) drawEngineFrame(ctx, null, aspect, f, { mirrored: src.mirrored, chain: def.chain(side), angle: f?.reliable ? f.angle : null, transparent: !!image });
    if (!f) return;
    const t = f.t;
    const coach = coachRef.current!;
    if (f.hint === 'far_side' && t - farSideSpoken.current > 15000) {
      farSideSpoken.current = t;
      speak([{ text: FAR_SIDE_TEXT, clips: ['unreliable'], priority: 2, key: 'far_side' }]);
    }

    if (stageRef.current === 'calibration') {
      const c = calib.current;
      const reason = f.reason;
      const stabFrame = f.stab ? { t: f.t, landmarks: f.stab.landmarks, aspect: f.stab.aspect } : null;
      const progress = f.angle === null ? 1 : (f.angle - def.restAngle) / (p.targetAngle - def.restAngle);
      const now: Record<CheckId, boolean> = {
        person: reason !== 'no_person',
        visible: reason !== 'no_person' && reason !== 'body_not_visible',
        distance: reason !== 'too_far' && reason !== 'too_close' && reason !== 'no_person',
        view: !!stabFrame && viewMatches(def, stabFrame),
        light: lumaRef.current >= 45,
        start: f.angle !== null && progress < 0.45, // same rule as the engine (patient-specific resting angle)
        still: false,
      };
      // view and light are advisory: a slightly rotated or dim scene can still be measured, and
      // blocking on them left patients stuck in calibration. Only what the measurement needs blocks.
      const pre = now.person && now.visible && now.distance && now.start;
      c.okFrames = pre ? c.okFrames + 1 : 0;
      if (pre && c.okFrames > 8 && c.start === null) {
        c.start = t;
        c.startAngle = f.angle;
        eng.calibrate(t, CALIB_STILL_MS);
      }
      // "still" = the measured angle stays within a few degrees (robust to landmark jitter,
      // unlike per-landmark motion states, which flicker on noisy low-end phone estimates)
      if (c.start !== null && (!pre || (f.angle !== null && c.startAngle !== null && Math.abs(f.angle - c.startAngle) > 10))) {
        c.start = null;
        c.startAngle = null;
      }
      now.still = c.start !== null && t - c.start >= CALIB_STILL_MS;
      if (frameCount.current % 4 === 0) {
        setChecks(now);
        const st = src instanceof CameraPoseSource ? src.stats : null;
        // show the live angle during calibration too, so the patient sees that measuring works
        setHud((h) => ({ ...h, angle: f.reliable ? f.angle : null, reliable: f.reliable, hint: f.hint ?? null, reason: f.reason, dev: isDev() ? (st ? `${st.inferenceFps} fps · ${st.inferenceMs} ms · ${st.model}/${st.delegate}` : 'sentetik') + (f.reason ? ` · ${f.reason}` : '') : '' }));
      }
      const failing = CHECK_ORDER.find((k) => !now[k]);
      if (failing && failing !== 'still' && t - c.lastSpoken > 7000) {
        c.lastSpoken = t;
        const text = failing === 'view' ? (def.view === 'front' ? 'Kameraya yüzünüzü dönün.' : 'Kameraya yan dönün.') : failing === 'start' ? eng.spec.cues.start : `${CHECKS[failing][1]}.`;
        speak([{ text, clips: [failing === 'start' ? 'start_position' : failing === 'distance' ? 'move_closer' : 'unreliable'], priority: 2, key: `calib_${failing}` }]);
      }
      if (now.still) {
        stageRef.current = 'running';
        setStage('running');
        startMs.current = Date.now();
        setToast('✓ Hazır');
        setTimeout(() => setToast(''), 1500);
        speak(coach.intro());
      }
      return;
    }

    // running: structured cues -> voice coach (doctor programme aware)
    for (const cue of f.cues) {
      if (cue.type === 'rep_ok' || cue.type === 'rep_bad') vibrate(cue.type === 'rep_ok' ? 40 : [40, 60, 40]);
      speak(coach.onCue(cue, t, { angle: f.angle, confidence: f.confidence, reliable: f.reliable }));
      if (cue.type === 'limit_critical') {
        setPause(true);
        setSafetyStop('limit');
      }
    }
    speak(coach.angleCallout(t, { angle: f.angle, confidence: f.confidence, reliable: f.reliable, moving: f.state === 'approaching' || f.state === 'holding' }));
    const nowMs = performance.now();
    if (nowMs - lastHud.current > 120) {
      lastHud.current = nowMs;
      const st = src instanceof CameraPoseSource ? src.stats : null;
      // only movement corrections and safety are shown during the exercise
      const fb = f.feedback.filter((m) => m.level !== 'guidance' && m.level !== 'praise').map((m) => ({ key: m.key, text: m.text, level: m.level }));
      if (f.limitExceeded) fb.unshift({ key: 'limit', text: 'Hareket sınırını aşmayın', level: 'safety' });
      setHud({
        angle: f.reliable ? f.angle : null,
        correct: f.correctReps,
        faulty: f.faultyReps,
        reliable: f.reliable,
        feedback: fb.slice(0, 2),
        hint: f.hint ?? null,
        reason: f.reason,
        dev: isDev() ? (st ? `${st.inferenceFps} fps · ${st.inferenceMs} ms · ${st.model}/${st.delegate}` : 'sentetik') + ` · ${f.stateLabel} · güv %${Math.round(f.confidence * 100)}` : '',
      });
      setElapsed(Math.round((Date.now() - startMs.current) / 1000));
      const host = stageEl.current;
      if (host) setAvoid(landmarkBox(f, [...def.chain(side), ...eng.spec.stableLandmarks(side)], host.clientWidth, host.clientHeight, aspect, src.mirrored));
    }
  };

  const begin = async () => {
    setError(null);
    setLoading(true);
    const eng = new ExerciseEngine({ exerciseId: p.exerciseId, side: p.side, targetAngle: p.targetAngle, targetReps: totalReps, limitMax: p.maxAngle, limitMin: p.minAngle, holdSec: p.holdSec });
    engineRef.current = eng;
    coachRef.current = new VoiceCoach({
      exerciseId: p.exerciseId,
      exerciseName: def.name,
      side,
      bilateral: def.sideMode === 'bilateral',
      week: p.week,
      surgeryLabel: p.surgeryLabel,
      targetAngle: p.targetAngle,
      limitMax: p.maxAngle,
      limitMin: p.minAngle,
      direction: def.direction,
      reps: p.targetReps,
      sets,
      painBefore,
      doctorNote: p.doctorNote,
      stableSide: eng.spec.stableLandmarks(side).length && def.sideMode !== 'bilateral' ? (side === 'left' ? 'right' : 'left') : null,
      armExercise: arm,
    });
    calib.current = { okFrames: 0, start: null, lastSpoken: 0, startAngle: null };
    frameCount.current = 0;
    const comp: Compensation | undefined = faults ? { trunkLateral: 22, shoulderHike: 0.09, elbowBend: 55, upperArmSwing: 55, asymmetry: 25, trunkForward: 60, kneeLag: 25, contraKnee: 45 } : undefined;
    const portrait = window.innerHeight > window.innerWidth;
    const overshoot = p.maxAngle !== undefined && faults ? p.maxAngle + 18 : undefined;
    const src: PoseSource =
      sourceKind === 'camera'
        ? new CameraPoseSource({ facingMode: facing, model: 'auto' })
        : new SyntheticPoseSource({
            exerciseId: p.exerciseId,
            side,
            reps: 3,
            peak: overshoot ?? (def.direction === 'increase' ? p.targetAngle + 3 : p.targetAngle - 3),
            peakJitter: 4,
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
        // the live video is shown directly (iOS Safari needs it in the DOM to deliver frames)
        src.video.className = src.mirrored ? 'mirrored' : '';
        videoHost.current?.replaceChildren(src.video);
        src.onVideoFrame = (video, frame) => handleFrame(frame, video);
        await src.start(() => {});
      } else await src.start((frame) => handleFrame(frame, null));
      releaseWake.current = await keepAwake();
    } catch (e) {
      stop();
      setStage('setup');
      stageRef.current = 'setup';
      setError(e instanceof CameraError ? e.message : `Başlatılamadı: ${(e as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  const finish = () => {
    stop();
    assistant.say({ text: 'Egzersizi bitirdiniz.', clips: ['finished'], priority: 1 });
    if (document.fullscreenElement) void document.exitFullscreen?.();
    setSummary(engineRef.current?.summary() ?? null);
    setStage('done');
    stageRef.current = 'done';
  };

  /** Ask before ending an unfinished session (accidental ✕ / Bitir taps). */
  const requestFinish = () => {
    if (hud.correct + hud.faulty < totalReps && stageRef.current === 'running') {
      setPause(true);
      setConfirmFinish(true);
    } else finish();
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await rootRef.current?.requestFullscreen?.();
    } catch {
      /* not supported (e.g. iPhone): the session already covers the whole screen */
    }
  };

  // ---- conversational assistant (grounded in the approved programme + live measurement) ----
  const dialogContext = (): DialogContext => {
    const f = lastFrame.current;
    const doneReps = hud.correct + hud.faulty;
    const setIdx = Math.min(sets, Math.floor(doneReps / p.targetReps) + 1);
    const spec = engineRef.current?.spec;
    const lastIssue = hud.feedback.find((m) => m.level !== 'safety')?.text ?? null;
    return {
      ...patientDialogBase(p.patientId),
      where: stage === 'running' || stage === 'calibration' ? 'exercise' : stage === 'done' ? 'done' : 'setup',
      surgeryLabel: p.surgeryLabel,
      week: p.week,
      hasNext: p.onNext ? undefined : false,
      hasPrev: p.onPrev ? undefined : false,
      exercise: {
        name: def.name,
        instructions: def.instructions,
        sideText: def.sideMode === 'bilateral' ? 'iki taraf' : sideLabel(p.side).toLocaleLowerCase('tr'),
        targetAngle: p.targetAngle,
        limitMax: p.maxAngle,
        limitMin: p.minAngle,
        reps: p.targetReps,
        sets,
        holdSec: p.holdSec ?? def.holdSec,
        angleNoun: def.angleLabel.toLocaleLowerCase('tr'),
        moveCue: spec ? spec.cues.move(side) : def.instructions[0] ?? '',
        stableCue: spec && spec.stableLandmarks(side).length ? spec.cues.stable(side) : null,
        doctorNote: p.doctorNote,
      },
      progress: {
        repsDone: doneReps - (setIdx - 1) * p.targetReps,
        setNo: setIdx,
        correct: hud.correct,
        faulty: hud.faulty,
        currentAngle: f?.reliable ? f.angle : null,
        reliable: !!f?.reliable,
        unreliableText: f?.reason ? UNRELIABLE_TEXT[f.reason] : null,
        lastIssueText: lastIssue,
        paused,
      },
    };
  };
  const onDialogAction = (a: DialogAction, r: DialogReply) => {
    if (r.alertDoctor && p.patientId) reportSymptom(store, p.patientId, a === 'emergency' ? 'emergency' : a === 'safety_stop' ? 'red_flag' : 'pain', r.alertDoctor.flag, r.alertDoctor.heard);
    if (r.painScore !== undefined) {
      setSymptomNote((n) => `${n}${n ? ' · ' : ''}Egzersiz sırasında ağrı ${r.painScore}/10`);
      if (r.painScore >= 4 && p.patientId && !r.alertDoctor) reportSymptom(store, p.patientId, 'pain', `ağrı ${r.painScore}/10`, '(egzersiz sırasında asistana bildirildi)');
    }
    switch (a) {
      case 'safety_stop':
      case 'emergency':
        setPause(true);
        setSafetyStop(a === 'emergency' ? 'emergency' : 'red_flag');
        setSymptomNote((n) => `${n}${n ? ' · ' : ''}${r.alertDoctor?.flag ?? 'belirti'} bildirildi`);
        break;
      case 'pause':
      case 'rest':
        setPause(true);
        break;
      case 'resume':
        setPause(false);
        break;
      case 'start':
        if (stage === 'setup') void begin();
        else setPause(false);
        break;
      case 'finish':
      case 'show_report':
        if (stage !== 'setup' && stage !== 'done') finish();
        break;
      case 'show_demo':
        setDemoSignal((n) => n + 1);
        break;
      case 'mute':
        assistant.mute(true);
        break;
      case 'unmute':
        assistant.mute(false);
        break;
      case 'next_exercise':
        if (p.onNext) {
          stop();
          p.onNext();
        }
        break;
      case 'prev_exercise':
        if (p.onPrev) {
          stop();
          p.onPrev();
        }
        break;
    }
  };


  const save = () => {
    if (!summary || !p.patientId) return;
    store.addSession({ patientId: p.patientId, assignmentId: p.assignmentId, exerciseId: p.exerciseId, startedAt: startedAt.current, endedAt: new Date().toISOString(), source: sourceKind, painBefore, painAfter, patientNote: [note.trim(), symptomNote].filter(Boolean).join(' · ') || undefined, summary });
    // K4: high pain after the session, or a clear increase, is sent to the treating doctor
    if (painAfter !== undefined && (painAfter >= 7 || (painBefore !== undefined && painAfter - painBefore >= 3)))
      reportSymptom(store, p.patientId, painAfter >= 7 ? 'red_flag' : 'pain', `seans sonrası ağrı ${painAfter}/10${painBefore !== undefined ? ` (önce ${painBefore}/10)` : ''}`, `${def.name} sonrası ağrı bildirimi`);
    setSaved(true);
  };

  // ---------------- setup ----------------
  if (stage === 'setup') {
    return (
      <div className="stack">
        <div className="card">
          <RegionLabel region={def.region} />
          <h1 style={{ marginTop: 6 }}>{def.name}</h1>
          <div className="kpis">
            {p.week && <div className="kpi"><div className="v">{p.week}. hafta</div><div className="l">Doktor programı</div></div>}
            <div className="kpi"><div className="v">{p.targetAngle}°</div><div className="l">Doktor hedefi</div></div>
            {(p.maxAngle !== undefined || p.minAngle !== undefined) && <div className="kpi"><div className="v">{p.maxAngle !== undefined ? `≤ ${p.maxAngle}°` : `≥ ${p.minAngle}°`}</div><div className="l">Güvenlik sınırı</div></div>}
            <div className="kpi"><div className="v">{p.targetReps}{sets > 1 ? ` × ${sets}` : ''}</div><div className="l">Tekrar × set</div></div>
            <div className="kpi"><div className="v">{sideLabel(p.side)}</div><div className="l">Taraf</div></div>
          </div>
          {p.doctorNote && <p className="notice" style={{ marginTop: 10 }}>🩺 Doktorunuzun notu: {p.doctorNote}</p>}
          <div className="setup-grid" style={{ marginTop: 12 }}>
            <ReferencePanel def={def} side={side} target={p.targetAngle} />
            <div>
              <h2>Nasıl yapılır?</h2>
              <ol style={{ paddingLeft: 20, margin: '0 0 10px' }}>
                {def.instructions.map((s) => <li key={s} style={{ marginBottom: 6 }}>{s}</li>)}
              </ol>
              <p className="small muted">Hedefe ulaşamazsanız zorlamayın; ağrı artarsa durun.</p>
            </div>
          </div>
        </div>
        <div className="card">
          <h2>Sesli asistan</h2>
          <VoiceAssistantControl />
        </div>
        <div className="card">
          {p.patientId && <PainScale label="Egzersiz öncesi ağrınız (0-10)" value={painBefore} onChange={setPainBefore} />}
          {painBefore !== undefined && painBefore >= 7 && <p className="notice warn">Ağrınız yüksek. Egzersizi hafif yapın ya da doktorunuza danışın.</p>}
          <div className="field">
            {/* patients only see the camera; synthetic demo / fault simulation are developer tools */}
            {(!p.patientId || isDev()) && (
              <>
                <label>Hareket kaynağı</label>
                <div className="tabs">
                  <button className={sourceKind === 'camera' ? 'active' : ''} onClick={() => setSourceKind('camera')}>📷 Kamera</button>
                  <button className={sourceKind === 'synthetic' ? 'active' : ''} onClick={() => setSourceKind('synthetic')}>🧪 Sentetik demo</button>
                </div>
              </>
            )}
            {sourceKind === 'camera' ? (
              <div className="tabs">
                <button className={facing === 'user' ? 'active' : ''} onClick={() => setFacing('user')}>Ön kamera</button>
                <button className={facing === 'environment' ? 'active' : ''} onClick={() => setFacing('environment')}>Arka kamera</button>
              </div>
            ) : (
              <label className="row" style={{ color: 'var(--text)' }}>
                <input type="checkbox" style={{ width: 24, minHeight: 24 }} checked={faults} onChange={(e) => setFaults(e.target.checked)} />
                Hatalı hareket / sınır aşımı simülasyonu
              </label>
            )}
          </div>
          <p className="small muted">📱 Telefonu sabit bir yere, {def.view === 'front' ? 'karşınıza' : 'yan tarafınıza'} {def.posture === 'supine' ? 'yere yakın' : 'bel hizasında'} 2–3 m uzağa koyun. Başlayınca kadraj, ışık ve başlangıç pozisyonu kısaca kontrol edilir.</p>
          {error && <p className="error" role="alert" data-testid="session-error">{error}</p>}
          <div className="row" style={{ marginTop: 12 }}>
            <button className="ghost" onClick={p.onExit}>Geri</button>
            <button className="primary big" style={{ flex: 1, width: 'auto' }} disabled={loading} onClick={begin} data-testid="start-session">{loading ? 'Yükleniyor…' : 'Başla'}</button>
          </div>
          {sourceKind === 'camera' && <p className="muted small" style={{ marginTop: 8 }}>Görüntüler yalnızca telefonunuzda işlenir; kaydedilmez ve gönderilmez.</p>}
        </div>
        <AssistantDock context={dialogContext} onAction={onDialogAction} />
      </div>
    );
  }

  // ---------------- calibration / running ----------------
  if (stage === 'calibration' || stage === 'running') {
    const running = stage === 'running';
    const done = hud.correct + hud.faulty;
    const setNo = Math.min(sets, Math.floor(done / p.targetReps) + 1);
    const firstFail = CHECK_ORDER.find((k) => !checks[k]);
    return (
      <div className="s3" ref={rootRef} data-testid={running ? 'session-running' : 'session-calibration'}>
        <div className="s3-top">
          <button onClick={() => requestFinish()} aria-label="Çık">✕</button>
          <span className="name">{def.shortName}</span>
          <span className="ang" data-testid="angle-bar">
            <b data-testid="angle">{hud.angle === null ? '–' : `${Math.round(hud.angle)}°`}</b> / {p.targetAngle}°
          </span>
          <ConcernButton compact context={dialogContext} onAction={onDialogAction} />
          {document.fullscreenEnabled && <button onClick={toggleFullscreen} aria-label="Tam ekran" data-testid="fullscreen">{fullscreen ? '⤡' : '⛶'}</button>}
        </div>
        <div className="s3-stage" ref={stageEl} data-testid="camera-stage">
          <div ref={videoHost} style={{ position: 'absolute', inset: 0 }} />
          <canvas ref={canvasRef} data-testid="overlay" />
          <PipWindow showSignal={demoSignal} stage={stageEl} avoid={avoid} bottomInset={running ? 40 : 56} topInset={window.matchMedia?.('(max-height: 500px) and (orientation: landscape)').matches ? 48 : 0}>
            <ReferencePanel def={def} side={side} target={p.targetAngle} pip />
          </PipWindow>
          {loading && <div className="s2-center"><div className="hud-box">Kamera açılıyor…</div></div>}
          {!running && !loading && (
            <div className="s3-checks" data-testid="calibration-panel" aria-live="polite">
              {(Object.keys(CHECKS) as CheckId[]).map((k) =>
                checks[k] ? <span key={k} className="ok" data-testid={`check-${k}`} title={CHECKS[k][1]}>{CHECKS[k][0]}✓</span> : null,
              )}
              {firstFail && <span className="todo" data-testid="check-todo">{CHECKS[firstFail][0]} {firstFail === 'view' ? (def.view === 'front' ? 'Kameraya yüzünüzü dönün' : 'Kameraya yan dönün') : CHECKS[firstFail][1]}</span>}
              <button className="linkish" style={{ color: '#93c5fd', marginLeft: 'auto' }} onClick={() => { stageRef.current = 'running'; setStage('running'); startMs.current = Date.now(); speak(coachRef.current?.intro() ?? []); }}>Atla</button>
            </div>
          )}
          {running && hud.feedback.length > 0 && (
            <div className="s3-feedback" aria-live="polite" data-testid="feedback">
              {hud.feedback.map((m) => <div key={m.key} className={m.level === 'safety' ? 'safety' : m.level === 'reliability' ? '' : 'warn'}>{m.text}</div>)}
            </div>
          )}
          {running && !hud.reliable && hud.feedback.length === 0 && <div className="s3-feedback"><div>{hud.reason ? UNRELIABLE_TEXT[hud.reason as UnreliableReason] : 'Ölçüm güvenilir değil'}</div></div>}
          {hud.hint === 'far_side' && <div className="s3-feedback" data-testid="far-side-hint" style={{ top: running ? undefined : '3.2rem' }}><div className="warn">{FAR_SIDE_TEXT}</div></div>}
          {!safetyStop && <AssistantDock overlay context={dialogContext} onAction={onDialogAction} />}
          {toast && <div className="s3-toast">{toast}</div>}
          {hud.dev && <div className="s3-dev" data-testid="dev-stats">{hud.dev}</div>}
          {paused && !safetyStop && <div className="s2-center"><div className="hud-box" style={{ fontSize: '1.2rem' }}>⏸ Duraklatıldı</div></div>}
          {confirmFinish && (
            <div className="s3-modal" role="alertdialog" data-testid="confirm-finish">
              <div>
                <h2>Egzersiz bitmedi</h2>
                <p>{hud.correct + hud.faulty} / {totalReps} tekrar yaptınız. Şimdi bitirmek istiyor musunuz? Ağrı ya da yorgunluk varsa bitirmeniz doğru olur.</p>
                <div className="row" style={{ justifyContent: 'center' }}>
                  <button onClick={() => { setConfirmFinish(false); setPause(false); }}>Devam et</button>
                  <button className="primary" onClick={() => { setConfirmFinish(false); finish(); }} data-testid="confirm-finish-yes">Bitir</button>
                </div>
              </div>
            </div>
          )}
          {safetyStop && (
            <div className="s3-modal" role="alertdialog" data-testid="safety-stop">
              <div>
                {safetyStop === 'limit' ? (
                  <>
                    <h2>Hareket sınırı aşıldı</h2>
                    <p>Doktorunuzun belirlediği sınırı aştınız. Dinlenin; ağrınız varsa egzersizi bırakıp doktorunuza haber verin.</p>
                  </>
                ) : safetyStop === 'emergency' ? (
                  <>
                    <h2>Acil durum olabilir</h2>
                    <p>Egzersiz durduruldu. <b>Hemen 112’yi arayın</b> ya da yanınızdakinden yardım isteyin. Doktorunuza bildirim gönderildi.</p>
                    <a className="button primary big" href="tel:112" data-testid="call-112">📞 112’yi ara</a>
                  </>
                ) : (
                  <>
                    <h2>Egzersiz durduruldu</h2>
                    <p>Bildirdiğiniz belirti nedeniyle egzersize devam etmeyin. Bugün doktorunuzla ya da kliniğinizle iletişime geçin. Doktorunuza bildirim gönderildi.</p>
                  </>
                )}
                <div className="row" style={{ justifyContent: 'center' }}>
                  {safetyStop === 'limit' && <button onClick={() => { setSafetyStop(false); setPause(false); }}>Dinlendim, devam</button>}
                  <button className="primary" onClick={finish}>Bitir</button>
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="s3-bottom">
          <div className="cnt">
            <b data-testid="rep-count">{done}</b> / {totalReps} tekrar <small>✔ {hud.correct} · ✖ {hud.faulty}{done > 0 && <> · doğruluk <b data-testid="accuracy">%{Math.round((100 * hud.correct) / done)}</b></>}</small>
            <br />
            <small>Set {setNo}/{sets} · kalan {Math.max(0, totalReps - done)} tekrar · ⏱ {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, '0')}{assistant.muted ? ' · 🔇' : ''}</small>
          </div>
          <button onClick={() => (assistant.active ? assistant.disable() : void assistant.activate())} aria-label="Sesli asistan" data-testid="voice-toggle">{assistant.active ? '🔊' : '🔇'}</button>
          <button onClick={() => setPause(!paused)} aria-label={paused ? 'Devam' : 'Duraklat'}>{paused ? '▶' : '⏸'}</button>
          <button className="primary" onClick={() => requestFinish()} data-testid="finish-session">Bitir</button>
        </div>
      </div>
    );
  }

  // ---------------- summary ----------------
  const s = summary;
  const issues = s ? Object.entries(s.formIssueCounts) : [];
  return (
    <div className="stack" data-testid="session-summary">
      <div className="card">
        <h1>Seans özeti</h1>
        <p className="muted">{def.name} · {sideLabel(p.side)} · {sourceKind === 'camera' ? 'Kamera' : 'Sentetik demo'}{p.week ? ` · ${p.week}. hafta` : ''}</p>
        {s && (
          <div className="kpis">
            <div className="kpi"><div className="v" data-testid="summary-reps">{s.repCount}/{s.targetReps}</div><div className="l">Tekrar</div></div>
            <div className="kpi"><div className="v" style={{ color: 'var(--good)' }}>{s.correctReps}</div><div className="l">Doğru</div></div>
            <div className="kpi"><div className="v" style={{ color: 'var(--bad)' }} data-testid="summary-faulty">{s.faultyReps}</div><div className="l">Hatalı</div></div>
            <div className="kpi"><div className="v">{deg(s.bestAngle)}</div><div className="l">En iyi açı (hedef {s.targetAngle}°)</div></div>
            <div className="kpi"><div className="v">{pct(s.targetHitRate)}</div><div className="l">Hedefe ulaşan</div></div>
            <div className="kpi"><div className="v">%{Math.round((1 - s.unreliableRatio) * 100)}</div><div className="l">Güvenilir ölçüm</div></div>
          </div>
        )}
        {issues.length > 0 && (
          <div className="notice warn" style={{ marginTop: 12 }}>
            <strong>Dikkat edilecekler</strong>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{issues.map(([k, v]) => <li key={k}>{FORM_MESSAGES[k as keyof typeof FORM_MESSAGES]} ({v} tekrar)</li>)}</ul>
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
                <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
              <div className="row">
                <button className="ghost" onClick={p.onExit}>Kaydetmeden çık</button>
                <button className="primary" style={{ flex: 1 }} onClick={save} disabled={!s} data-testid="save-session">Kaydet</button>
              </div>
            </>
          ) : (
            <>
              <p data-testid="saved-ok">✅ Seans kaydedildi; doktorunuzun panelinde görünür.</p>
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
