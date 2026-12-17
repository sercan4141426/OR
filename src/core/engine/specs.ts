/**
 * Exercise-specific evaluation definitions: which limb moves, which must stay still, plane,
 * camera direction, physiological limits, which issues make a repetition faulty, and the
 * spoken cues used by the feedback system.
 */
import type { Side } from '../types';
import { getExercise, type ExerciseId, type FormIssueId } from '../exercises';
import { idx, otherSide } from '../landmarks';

export interface EvaluationSpec {
  exerciseId: ExerciseId;
  activeLimb: (s: Side) => string;
  /** Landmarks that should not move during the exercise (e.g. contralateral leg). */
  stableLandmarks: (s: Side) => number[];
  stableLimb: (s: Side) => string | null;
  plane: 'sagittal' | 'frontal';
  cameraDirection: string;
  /** Plausible measured angle range; outside -> measurement rejected as unreliable. */
  limits: [number, number];
  /** Form issues that make a repetition faulty (others are only coaching hints). */
  critical: FormIssueId[];
  cues: { start: string; move: (s: Side) => string; stable: (s: Side) => string; back: string; done: string };
}

const sideTr = (s: Side) => (s === 'left' ? 'sol' : 'sağ');
const cap = (t: string) => t.charAt(0).toLocaleUpperCase('tr') + t.slice(1);
const legPts = (s: Side) => [idx(s, 'knee'), idx(s, 'ankle'), idx(s, 'heel'), idx(s, 'foot')];
const footPts = (s: Side) => [idx(s, 'ankle'), idx(s, 'heel'), idx(s, 'foot')];

function base(id: ExerciseId, over: Partial<EvaluationSpec>): EvaluationSpec {
  const def = getExercise(id);
  const arm = def.region === 'omuz' || def.region === 'dirsek';
  if (arm) {
    over = {
      activeLimb: (s) => `${sideTr(s)} kol`,
      stableLandmarks: () => [],
      stableLimb: () => null,
      ...over,
    };
  }
  return {
    exerciseId: id,
    activeLimb: (s) => `${sideTr(s)} bacak`,
    stableLandmarks: (s) => legPts(otherSide(s)),
    stableLimb: (s) => `${sideTr(otherSide(s))} bacak`,
    plane: def.view === 'front' ? 'frontal' : 'sagittal',
    cameraDirection: def.view === 'front' ? 'Önden' : 'Yandan',
    limits: [-20, 170],
    critical: [...def.formChecks.map((c) => c.id), 'limit_exceeded'],
    cues: {
      start: 'Başlangıç pozisyonuna geçin.',
      move: (s) => `${cap(sideTr(s))} bacağınızı yavaşça hareket ettirin.`,
      stable: (s) => `${cap(sideTr(otherSide(s)))} ayağınızı sabit tutun.`,
      back: 'Başlangıç pozisyonuna dönün.',
      done: 'Hareketi doğru tamamladınız.',
    },
    ...over,
  };
}

const bothFeet = (s: Side) => [...footPts(s), ...footPts(otherSide(s))];

export const SPECS: Partial<Record<ExerciseId, EvaluationSpec>> = {
  heel_slide: base('heel_slide', {
    cues: { start: 'Bacağınızı düz uzatın.', move: (s) => `${cap(sideTr(s))} topuğunuzu kalçanıza doğru kaydırın.`, stable: (s) => `${cap(sideTr(otherSide(s)))} bacağınızı sabit tutun.`, back: 'Bacağınızı yavaşça düzleştirin.', done: 'Hareketi doğru tamamladınız.' },
  }),
  straight_leg_raise: base('straight_leg_raise', {
    stableLandmarks: (s) => footPts(otherSide(s)),
    limits: [-15, 100],
    cues: { start: 'Dizinizi düzleştirip uyluğunuzu sıkın.', move: (s) => `${cap(sideTr(s))} bacağınızı düz şekilde yavaşça kaldırın.`, stable: (s) => `${cap(sideTr(otherSide(s)))} ayağınızı yerde sabit tutun.`, back: 'Bacağınızı yavaşça indirin.', done: 'Hareketi doğru tamamladınız.' },
  }),
  short_arc_quad: base('short_arc_quad', {
    limits: [-15, 60],
    cues: { start: 'Dizinizi havlunun üzerine yerleştirin.', move: () => 'Topuğunuzu kaldırıp dizinizi tamamen düzleştirin.', stable: (s) => `${cap(sideTr(otherSide(s)))} bacağınızı sabit tutun.`, back: 'Topuğunuzu yavaşça indirin.', done: 'Hareketi doğru tamamladınız.' },
  }),
  knee_extension_seated: base('knee_extension_seated', {
    stableLandmarks: (s) => footPts(otherSide(s)),
    cues: { start: 'Sandalyede dik oturun, dizleriniz bükülü olsun.', move: (s) => `${cap(sideTr(s))} dizinizi yavaşça düzleştirin.`, stable: (s) => `${cap(sideTr(otherSide(s)))} ayağınızı yerde sabit tutun.`, back: 'Ayağınızı yavaşça indirin.', done: 'Hareketi doğru tamamladınız.' },
  }),
  knee_flexion_standing: base('knee_flexion_standing', {
    stableLandmarks: (s) => footPts(otherSide(s)),
    cues: { start: 'Dik durun, bir yere tutunun.', move: (s) => `${cap(sideTr(s))} topuğunuzu kalçanıza doğru kaldırın.`, stable: (s) => `${cap(sideTr(otherSide(s)))} ayağınızı yerde sabit tutun.`, back: 'Ayağınızı yavaşça indirin.', done: 'Hareketi doğru tamamladınız.' },
  }),
  hip_abduction_standing: base('hip_abduction_standing', {
    stableLandmarks: (s) => footPts(otherSide(s)),
    limits: [-20, 70],
    cues: { start: 'Dik durun, bir yere tutunun.', move: (s) => `${cap(sideTr(s))} bacağınızı yana açın.`, stable: (s) => `${cap(sideTr(otherSide(s)))} ayağınızı yerde sabit tutun.`, back: 'Bacağınızı yavaşça geri getirin.', done: 'Hareketi doğru tamamladınız.' },
  }),
  hip_flexion_standing: base('hip_flexion_standing', {
    stableLandmarks: (s) => footPts(otherSide(s)),
    limits: [-20, 130],
    cues: { start: 'Dik durun, bir yere tutunun.', move: (s) => `${cap(sideTr(s))} dizinizi öne doğru kaldırın.`, stable: (s) => `${cap(sideTr(otherSide(s)))} ayağınızı yerde sabit tutun.`, back: 'Ayağınızı yavaşça indirin.', done: 'Hareketi doğru tamamladınız.' },
  }),
  hip_extension_standing: base('hip_extension_standing', {
    stableLandmarks: (s) => footPts(otherSide(s)),
    limits: [-40, 50],
    cues: { start: 'Dik durun, bir yere tutunun.', move: (s) => `${cap(sideTr(s))} bacağınızı düz şekilde geriye götürün.`, stable: (s) => `${cap(sideTr(otherSide(s)))} ayağınızı yerde sabit tutun.`, back: 'Bacağınızı yavaşça öne getirin.', done: 'Hareketi doğru tamamladınız.' },
  }),
  mini_squat: base('mini_squat', {
    activeLimb: () => 'iki bacak',
    stableLandmarks: bothFeet,
    stableLimb: () => 'iki ayak (yerde)',
    cues: { start: 'Ayaklarınızı omuz genişliğinde açın.', move: () => 'Kalçanızı geriye iterek dizlerinizi bükün.', stable: () => 'Ayaklarınızı yerden kaldırmayın.', back: 'Yavaşça doğrulun.', done: 'Hareketi doğru tamamladınız.' },
  }),
  sit_to_stand: base('sit_to_stand', {
    activeLimb: () => 'iki bacak',
    stableLandmarks: bothFeet,
    stableLimb: () => 'iki ayak (yerde)',
    cues: { start: 'Sandalyenin önüne oturun, ayaklarınız yerde olsun.', move: () => 'Ağırlığı iki bacağa vererek ayağa kalkın.', stable: () => 'Ayaklarınızı yerden kaldırmayın.', back: 'Kontrollü şekilde oturun.', done: 'Hareketi doğru tamamladınız.' },
  }),
  glute_bridge: base('glute_bridge', {
    activeLimb: () => 'kalça ve gövde',
    stableLandmarks: bothFeet,
    stableLimb: () => 'iki ayak (yerde)',
    limits: [90, 200],
    cues: { start: 'Dizlerinizi bükün, ayak tabanlarınız yerde olsun.', move: () => 'Kalçanızı sıkarak yukarı kaldırın.', stable: () => 'Ayaklarınızı yerde sabit tutun.', back: 'Kalçanızı yavaşça indirin.', done: 'Hareketi doğru tamamladınız.' },
  }),
  heel_raise: base('heel_raise', {
    activeLimb: () => 'iki ayak bileği',
    stableLandmarks: () => [],
    stableLimb: () => null,
    limits: [-40, 80],
  }),
};

export function specFor(id: ExerciseId): EvaluationSpec {
  return SPECS[id] ?? base(id, {});
}
