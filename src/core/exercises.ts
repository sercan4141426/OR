import type { AngleSource, PoseFrame, Side, SideSetting } from './types';
import { idx, otherSide } from './landmarks';
import {
  elbowFlexion,
  frontalityRatio,
  hipAbduction,
  kneeFlexion,
  shoulderEarGap,
  shoulderElevation,
  trunkInclination,
} from './metrics';

export type ExerciseId =
  | 'knee_flexion_standing'
  | 'knee_extension_seated'
  | 'mini_squat'
  | 'shoulder_abduction'
  | 'shoulder_flexion'
  | 'elbow_flexion'
  | 'hip_abduction_standing';

export type FormIssueId =
  | 'trunk_lean'
  | 'trunk_forward_lean'
  | 'shoulder_hike'
  | 'elbow_bent'
  | 'upper_arm_swing'
  | 'asymmetry'
  | 'too_fast'
  | 'wrong_view';

export type CameraView = 'front' | 'side';

export interface FormCheckContext {
  frame: PoseFrame;
  side: Side;
  source: AngleSource;
  /** Normalised progress of the current movement 0..1 (0 = rest, 1 = target). */
  progress: number;
}

export interface FormCheck {
  id: FormIssueId;
  /** Only evaluated when progress is at least this value (avoid false alarms at rest). */
  minProgress: number;
  test: (ctx: FormCheckContext) => boolean;
}

export interface ExerciseDef {
  id: ExerciseId;
  name: string;
  shortName: string;
  region: 'Diz' | 'Omuz' | 'Dirsek' | 'Kalça';
  description: string;
  instructions: string[];
  view: CameraView;
  sideMode: 'unilateral' | 'bilateral';
  /** Clinical angle shown to the user. */
  angleLabel: string;
  /** 'increase': movement increases the angle from rest; 'decrease': movement decreases it. */
  direction: 'increase' | 'decrease';
  restAngle: number;
  defaultTarget: number;
  /** Reference normal active ROM (AAOS / literature), for the doctor panel. */
  normalRange: [number, number];
  /** Minimum duration of a single repetition before it is flagged as too fast (ms). */
  minRepMs: number;
  /** Landmarks that must be visible for a reliable measurement. */
  required: (side: Side) => number[];
  measure: (f: PoseFrame, side: Side, src: AngleSource) => number;
  /** Landmarks (a, vertex, c) drawn as the measured joint. */
  chain: (side: Side) => [number, number, number];
  formChecks: FormCheck[];
}

const LATERAL_LEAN_LIMIT = 12;
const FORWARD_LEAN_LIMIT = 45;

const trunkLean: FormCheck = {
  id: 'trunk_lean',
  minProgress: 0.3,
  test: ({ frame }) => trunkInclination(frame) > LATERAL_LEAN_LIMIT,
};

const trunkForwardLean: FormCheck = {
  id: 'trunk_forward_lean',
  minProgress: 0.3,
  test: ({ frame }) => trunkInclination(frame) > FORWARD_LEAN_LIMIT,
};

const shoulderHike: FormCheck = {
  id: 'shoulder_hike',
  minProgress: 0.4,
  test: ({ frame, side }) => {
    const moving = shoulderEarGap(frame, side);
    const still = shoulderEarGap(frame, otherSide(side));
    return still > 0.05 && moving < 0.6 * still;
  },
};

const elbowBent: FormCheck = {
  id: 'elbow_bent',
  minProgress: 0.3,
  test: ({ frame, side, source }) => elbowFlexion(frame, side, source) > 35,
};

const upperArmSwing: FormCheck = {
  id: 'upper_arm_swing',
  minProgress: 0.2,
  test: ({ frame, side, source }) => shoulderElevation(frame, side, source) > 35,
};

const asymmetry: FormCheck = {
  id: 'asymmetry',
  minProgress: 0.4,
  test: ({ frame, source }) => {
    const both = [idx('left', 'knee'), idx('right', 'knee'), idx('left', 'ankle'), idx('right', 'ankle')];
    if (both.some((i) => (frame.landmarks[i]?.visibility ?? 1) < 0.5)) return false;
    return Math.abs(kneeFlexion(frame, 'left', source) - kneeFlexion(frame, 'right', source)) > 15;
  },
};

export const FORM_MESSAGES: Record<FormIssueId, string> = {
  trunk_lean: 'Gövdenizi dik tutun, yana eğilmeyin.',
  trunk_forward_lean: 'Gövdenizi fazla öne eğmeyin.',
  shoulder_hike: 'Omzunuzu kulağınıza doğru kaldırmayın.',
  elbow_bent: 'Dirseğinizi düz tutun.',
  upper_arm_swing: 'Üst kolunuzu gövdenize sabit tutun.',
  asymmetry: 'Ağırlığı iki bacağa eşit dağıtın.',
  too_fast: 'Hareketi daha yavaş ve kontrollü yapın.',
  wrong_view: 'Kamera açısını talimata göre ayarlayın.',
};

const legs = (s: Side) => [idx(s, 'hip'), idx(s, 'knee'), idx(s, 'ankle')];
const arm = (s: Side) => [idx(s, 'shoulder'), idx(s, 'elbow'), idx(s, 'hip')];

export const EXERCISES: Record<ExerciseId, ExerciseDef> = {
  knee_flexion_standing: {
    id: 'knee_flexion_standing',
    name: 'Ayakta Diz Fleksiyonu (Hamstring Curl)',
    shortName: 'Diz Fleksiyonu',
    region: 'Diz',
    description: 'Ayakta, bir sandalyeye tutunarak topuğunuzu kalçanıza doğru bükün.',
    instructions: [
      'Telefonu yan tarafınıza, bel hizasına, 2-3 metre uzağa yerleştirin.',
      'Bir sandalyeye tutunun ve dik durun.',
      'Topuğunuzu yavaşça kalçanıza doğru kaldırın, 1 saniye bekleyin.',
      'Kontrollü şekilde başlangıç pozisyonuna dönün.',
    ],
    view: 'side',
    sideMode: 'unilateral',
    angleLabel: 'Diz fleksiyon açısı',
    direction: 'increase',
    restAngle: 5,
    defaultTarget: 90,
    normalRange: [0, 135],
    minRepMs: 1500,
    required: legs,
    measure: kneeFlexion,
    chain: (s) => [idx(s, 'hip'), idx(s, 'knee'), idx(s, 'ankle')],
    formChecks: [trunkForwardLean],
  },
  knee_extension_seated: {
    id: 'knee_extension_seated',
    name: 'Oturarak Diz Ekstansiyonu',
    shortName: 'Diz Ekstansiyonu',
    region: 'Diz',
    description: 'Sandalyede otururken dizinizi düzleştirin (kuadriseps güçlendirme).',
    instructions: [
      'Telefonu yan tarafınıza, diz hizasına, 2 metre uzağa yerleştirin.',
      'Sandalyede dik oturun, dizleriniz 90° bükülü olsun.',
      'Dizinizi yavaşça düzleştirin, en üstte 2 saniye bekleyin.',
      'Kontrollü şekilde indirin.',
    ],
    view: 'side',
    sideMode: 'unilateral',
    angleLabel: 'Diz fleksiyon açısı (0° = tam düz)',
    direction: 'decrease',
    restAngle: 90,
    defaultTarget: 10,
    normalRange: [0, 135],
    minRepMs: 1500,
    required: legs,
    measure: kneeFlexion,
    chain: (s) => [idx(s, 'hip'), idx(s, 'knee'), idx(s, 'ankle')],
    formChecks: [],
  },
  mini_squat: {
    id: 'mini_squat',
    name: 'Mini Squat',
    shortName: 'Mini Squat',
    region: 'Diz',
    description: 'Ayaklar omuz genişliğinde, dizleri kontrollü şekilde bükerek çömelin.',
    instructions: [
      'Telefonu yan tarafınıza, diz hizasına, 2-3 metre uzağa yerleştirin; tüm vücudunuz görünsün.',
      'Ayaklarınızı omuz genişliğinde açın; kameraya bakan bacağınızı seçin.',
      'Sandalyeye oturur gibi kalçanızı geriye itip dizlerinizi bükün.',
      'Ağırlığı iki bacağa eşit verin, yavaşça kalkın.',
    ],
    view: 'side',
    sideMode: 'bilateral',
    angleLabel: 'Diz fleksiyon açısı (kameraya bakan bacak)',
    direction: 'increase',
    restAngle: 5,
    defaultTarget: 60,
    normalRange: [0, 135],
    minRepMs: 2000,
    required: legs,
    measure: kneeFlexion,
    chain: (s) => [idx(s, 'hip'), idx(s, 'knee'), idx(s, 'ankle')],
    formChecks: [asymmetry, trunkForwardLean],
  },
  shoulder_abduction: {
    id: 'shoulder_abduction',
    name: 'Omuz Abdüksiyonu',
    shortName: 'Omuz Abdüksiyonu',
    region: 'Omuz',
    description: 'Kolunuzu dirsek düz şekilde yandan yukarı kaldırın.',
    instructions: [
      'Telefonu karşınıza, göğüs hizasına, 2 metre uzağa yerleştirin.',
      'Dik durun, kollar yanlarda, avuç içi öne baksın.',
      'Kolunuzu dirsek düz şekilde yandan yukarı kaldırın.',
      'Omzunuzu kulağınıza doğru kaldırmayın, yavaşça indirin.',
    ],
    view: 'front',
    sideMode: 'unilateral',
    angleLabel: 'Omuz abdüksiyon açısı',
    direction: 'increase',
    restAngle: 10,
    defaultTarget: 150,
    normalRange: [0, 180],
    minRepMs: 1800,
    required: arm,
    measure: shoulderElevation,
    chain: (s) => [idx(s, 'hip'), idx(s, 'shoulder'), idx(s, 'elbow')],
    formChecks: [trunkLean, shoulderHike, elbowBent],
  },
  shoulder_flexion: {
    id: 'shoulder_flexion',
    name: 'Omuz Fleksiyonu',
    shortName: 'Omuz Fleksiyonu',
    region: 'Omuz',
    description: 'Kolunuzu dirsek düz şekilde önden yukarı kaldırın.',
    instructions: [
      'Telefonu yan tarafınıza, göğüs hizasına, 2 metre uzağa yerleştirin.',
      'Dik durun, kolunuz yanınızda olsun.',
      'Kolunuzu önden yukarı doğru kaldırın, dirseğinizi bükmeyin.',
      'Belinizi arkaya bükmeden yavaşça indirin.',
    ],
    view: 'side',
    sideMode: 'unilateral',
    angleLabel: 'Omuz fleksiyon açısı',
    direction: 'increase',
    restAngle: 10,
    defaultTarget: 150,
    normalRange: [0, 180],
    minRepMs: 1800,
    required: arm,
    measure: shoulderElevation,
    chain: (s) => [idx(s, 'hip'), idx(s, 'shoulder'), idx(s, 'elbow')],
    formChecks: [
      { id: 'trunk_lean', minProgress: 0.4, test: ({ frame }) => trunkInclination(frame) > 15 },
      elbowBent,
    ],
  },
  elbow_flexion: {
    id: 'elbow_flexion',
    name: 'Dirsek Fleksiyonu',
    shortName: 'Dirsek Fleksiyonu',
    region: 'Dirsek',
    description: 'Üst kolunuz sabitken dirseğinizi bükerek elinizi omzunuza yaklaştırın.',
    instructions: [
      'Telefonu yan tarafınıza, göğüs hizasına, 2 metre uzağa yerleştirin.',
      'Üst kolunuzu gövdenizin yanında sabit tutun.',
      'Dirseğinizi bükerek elinizi omzunuza yaklaştırın.',
      'Yavaşça kolunuzu tamamen düzleştirin.',
    ],
    view: 'side',
    sideMode: 'unilateral',
    angleLabel: 'Dirsek fleksiyon açısı',
    direction: 'increase',
    restAngle: 10,
    defaultTarget: 130,
    normalRange: [0, 150],
    minRepMs: 1500,
    required: (s) => [idx(s, 'shoulder'), idx(s, 'elbow'), idx(s, 'wrist')],
    measure: elbowFlexion,
    chain: (s) => [idx(s, 'shoulder'), idx(s, 'elbow'), idx(s, 'wrist')],
    formChecks: [upperArmSwing],
  },
  hip_abduction_standing: {
    id: 'hip_abduction_standing',
    name: 'Ayakta Kalça Abdüksiyonu',
    shortName: 'Kalça Abdüksiyonu',
    region: 'Kalça',
    description: 'Ayakta, bacağınızı düz şekilde yana açın.',
    instructions: [
      'Telefonu karşınıza, bel hizasına, 2-3 metre uzağa yerleştirin; tüm vücudunuz görünsün.',
      'Bir sandalyeye tutunarak dik durun.',
      'Bacağınızı dizinizi bükmeden yana doğru açın.',
      'Gövdenizi yana eğmeden yavaşça geri getirin.',
    ],
    view: 'front',
    sideMode: 'unilateral',
    angleLabel: 'Kalça abdüksiyon açısı',
    direction: 'increase',
    restAngle: 3,
    defaultTarget: 30,
    normalRange: [0, 45],
    minRepMs: 1500,
    required: (s) => [...legs(s), idx(otherSide(s), 'hip'), idx(s, 'shoulder'), idx(otherSide(s), 'shoulder')],
    measure: hipAbduction,
    chain: (s) => [idx(otherSide(s), 'hip'), idx(s, 'hip'), idx(s, 'knee')],
    formChecks: [trunkLean],
  },
};

export const EXERCISE_LIST: ExerciseDef[] = Object.values(EXERCISES);

export function getExercise(id: string): ExerciseDef {
  const def = (EXERCISES as Record<string, ExerciseDef>)[id];
  if (!def) throw new Error(`Bilinmeyen egzersiz: ${id}`);
  return def;
}

/** Returns true when the subject's orientation matches the exercise camera view. */
export function viewMatches(def: ExerciseDef, f: PoseFrame): boolean {
  const r = frontalityRatio(f);
  return def.view === 'front' ? r > 0.45 : r < 0.4;
}

/** For bilateral exercises the side denotes the leg facing the camera. */
export function resolveSide(s: SideSetting): Side {
  return s === 'bilateral' ? 'left' : s;
}
