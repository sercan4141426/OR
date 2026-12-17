import type { AngleSource, PoseFrame, Side, SideSetting } from './types';
import type { RegionId } from './regions';
import { idx, otherSide } from './landmarks';
import {
  hipExtensionSigned,
  anklePlantarflexion,
  hipExtensionAngle,
  hipFlexion,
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
  | 'hip_abduction_standing'
  | 'heel_slide'
  | 'straight_leg_raise'
  | 'glute_bridge'
  | 'heel_raise'
  | 'short_arc_quad'
  | 'sit_to_stand'
  | 'hip_flexion_standing'
  | 'hip_extension_standing'
  // guided (timer + voice, no angle tracking)
  | 'ankle_pumps'
  | 'quad_set'
  | 'heel_prop'
  | 'abdominal_bracing'
  | 'single_leg_balance'
  | 'wall_sit'
  | 'step_up'
  | 'hamstring_set';

export type FormIssueId =
  | 'trunk_lean'
  | 'trunk_forward_lean'
  | 'shoulder_hike'
  | 'elbow_bent'
  | 'upper_arm_swing'
  | 'asymmetry'
  | 'too_fast'
  | 'knee_lag'
  | 'stable_limb_moved'
  | 'limit_exceeded'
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

export interface GuidedSpec {
  /** Seconds each repetition is held (contraction / position). */
  holdSec: number;
  /** Seconds of relaxation between repetitions. */
  restSec: number;
  /** Spoken cue at the start of each hold, e.g. "Kasın". */
  cue: string;
  /** Spoken cue at the end of each hold, e.g. "Gevşeyin". */
  release: string;
}

export interface ExerciseDef {
  id: ExerciseId;
  name: string;
  shortName: string;
  region: RegionId;
  /** tracked: camera + angle analysis; guided: voice-led timer only. */
  mode?: 'tracked' | 'guided';
  guided?: GuidedSpec;
  posture: 'standing' | 'seated' | 'supine';
  /** For tracked exercises: seconds to hold at the end range (voice counts it). */
  holdSec?: number;
  /** Rehabilitation programmes this exercise belongs to. */
  programs: ('acl' | 'general')[];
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
  knee_lag: 'Dizinizi tamamen düz tutun.',
  stable_limb_moved: 'Diğer bacağınızı sabit tutun.',
  limit_exceeded: 'Doktorunuzun belirlediği hareket sınırını aşmayın.',
  wrong_view: 'Kamera açısını talimata göre ayarlayın.',
};

const kneeLag = (limit: number): FormCheck => ({
  id: 'knee_lag',
  minProgress: 0.3,
  test: ({ frame, side, source }) => kneeFlexion(frame, side, source) > limit,
});

interface GuidedInput extends GuidedSpec {
  id: ExerciseId;
  name: string;
  shortName: string;
  region: RegionId;
  posture: ExerciseDef['posture'];
  description: string;
  instructions: string[];
}

/** Builds a voice-guided (timer based) exercise definition. */
function guided(g: GuidedInput): ExerciseDef {
  return {
    id: g.id,
    name: g.name,
    shortName: g.shortName,
    region: g.region,
    posture: g.posture,
    mode: 'guided',
    guided: { holdSec: g.holdSec, restSec: g.restSec, cue: g.cue, release: g.release },
    programs: ['acl'],
    description: g.description,
    instructions: g.instructions,
    view: 'side',
    sideMode: 'unilateral',
    angleLabel: '',
    direction: 'increase',
    restAngle: 0,
    defaultTarget: 0,
    normalRange: [0, 0],
    minRepMs: 0,
    required: () => [],
    measure: () => NaN,
    chain: (s) => [idx(s, 'hip'), idx(s, 'knee'), idx(s, 'ankle')],
    formChecks: [],
  };
}

const legs = (s: Side) => [idx(s, 'hip'), idx(s, 'knee'), idx(s, 'ankle')];
const arm = (s: Side) => [idx(s, 'shoulder'), idx(s, 'elbow'), idx(s, 'hip')];

export const EXERCISES: Record<ExerciseId, ExerciseDef> = {
  knee_flexion_standing: {
    id: 'knee_flexion_standing',
    name: 'Ayakta Diz Fleksiyonu (Hamstring Curl)',
    shortName: 'Diz Fleksiyonu',
    region: 'hamstring',
    posture: 'standing',
    programs: ['acl', 'general'],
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
    name: 'Oturarak Diz Ekstansiyonu (Long Arc Quad)',
    shortName: 'Long Arc Quad',
    region: 'diz',
    posture: 'seated',
    holdSec: 2,
    programs: ['acl', 'general'],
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
    region: 'diz',
    posture: 'standing',
    programs: ['acl', 'general'],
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
    region: 'omuz',
    posture: 'standing',
    programs: ['general'],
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
    region: 'omuz',
    posture: 'standing',
    programs: ['general'],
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
    region: 'dirsek',
    posture: 'standing',
    programs: ['general'],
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
    region: 'kalca',
    posture: 'standing',
    programs: ['acl', 'general'],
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
  heel_slide: {
    id: 'heel_slide',
    name: 'Topuk Kaydırma (Heel Slide)',
    shortName: 'Topuk Kaydırma',
    region: 'diz',
    posture: 'supine',
    holdSec: 3,
    programs: ['acl'],
    description: 'Sırtüstü yatarken topuğunuzu yerde kaydırarak dizinizi bükün; diz fleksiyon açısını artırır.',
    instructions: [
      'Telefonu yan tarafınıza, yer hizasına yakın, 2 metre uzağa yerleştirin.',
      'Sırtüstü uzanın, ameliyatlı bacağınız düz olsun.',
      'Topuğunuzu yerde kaydırarak kalçanıza doğru çekin, dizinizi bükün.',
      'En son noktada 3 saniye bekleyin, sonra yavaşça bacağınızı düzleştirin.',
    ],
    view: 'side',
    sideMode: 'unilateral',
    angleLabel: 'Diz fleksiyon açısı',
    direction: 'increase',
    restAngle: 5,
    defaultTarget: 90,
    normalRange: [0, 140],
    minRepMs: 2500,
    required: legs,
    measure: kneeFlexion,
    chain: (s) => [idx(s, 'hip'), idx(s, 'knee'), idx(s, 'ankle')],
    formChecks: [],
  },
  straight_leg_raise: {
    id: 'straight_leg_raise',
    name: 'Düz Bacak Kaldırma (SLR)',
    shortName: 'Düz Bacak Kaldırma',
    region: 'diz',
    posture: 'supine',
    holdSec: 2,
    programs: ['acl'],
    description: 'Sırtüstü yatarken dizinizi bükmeden bacağınızı kaldırın; kuadriseps kontrolünü geliştirir.',
    instructions: [
      'Telefonu yan tarafınıza, yer hizasına yakın, 2 metre uzağa yerleştirin.',
      'Sırtüstü uzanın; sağlam dizinizi bükün, ameliyatlı bacağınızı düz uzatın.',
      'Önce uyluğunuzun önünü sıkın, dizinizi tamamen düzleştirin.',
      'Bacağınızı düz şekilde, diğer dizinizin hizasına kadar kaldırın, 2 saniye tutun ve yavaşça indirin.',
    ],
    view: 'side',
    sideMode: 'unilateral',
    angleLabel: 'Kalça fleksiyon açısı',
    direction: 'increase',
    restAngle: 3,
    defaultTarget: 45,
    normalRange: [0, 90],
    minRepMs: 2000,
    required: (s) => [idx(s, 'shoulder'), ...legs(s)],
    measure: hipFlexion,
    chain: (s) => [idx(s, 'shoulder'), idx(s, 'hip'), idx(s, 'knee')],
    formChecks: [kneeLag(10)],
  },
  glute_bridge: {
    id: 'glute_bridge',
    name: 'Köprü (Glute Bridge)',
    shortName: 'Köprü',
    region: 'kalca',
    posture: 'supine',
    holdSec: 3,
    programs: ['acl'],
    description: 'Sırtüstü, dizler bükülü pozisyonda kalçanızı yerden kaldırın; gluteal ve arka zincir kaslarını güçlendirir.',
    instructions: [
      'Telefonu yan tarafınıza, yer hizasına yakın, 2 metre uzağa yerleştirin.',
      'Sırtüstü uzanın, dizlerinizi bükün, ayak tabanlarınız yerde olsun.',
      'Kalçanızı sıkarak omuzlarınızdan dizlerinize düz bir çizgi oluşana kadar yükseltin.',
      'Üstte 3 saniye bekleyin, belinizi çukurlaştırmadan yavaşça inin.',
    ],
    view: 'side',
    sideMode: 'bilateral',
    angleLabel: 'Kalça ekstansiyon açısı (180° = düz çizgi)',
    direction: 'increase',
    restAngle: 125,
    defaultTarget: 170,
    normalRange: [120, 180],
    minRepMs: 2000,
    required: (s) => [idx(s, 'shoulder'), idx(s, 'hip'), idx(s, 'knee')],
    measure: hipExtensionAngle,
    chain: (s) => [idx(s, 'shoulder'), idx(s, 'hip'), idx(s, 'knee')],
    formChecks: [],
  },
  heel_raise: {
    id: 'heel_raise',
    name: 'Topuk Yükseltme (Heel Raise)',
    shortName: 'Topuk Yükseltme',
    region: 'baldir',
    posture: 'standing',
    holdSec: 1,
    programs: ['acl'],
    description: 'Ayakta, parmak uçlarınızda yükselerek baldır kaslarınızı çalıştırın.',
    instructions: [
      'Telefonu yan tarafınıza, diz hizasına, 2 metre uzağa yerleştirin; ayaklarınız görünsün.',
      'Bir sandalyeye ya da duvara tutunarak dik durun.',
      'Dizlerinizi bükmeden parmak uçlarınızda yükselin, 1 saniye bekleyin.',
      'Topuklarınızı yavaşça yere indirin.',
    ],
    view: 'side',
    sideMode: 'bilateral',
    angleLabel: 'Ayak bileği plantar fleksiyonu',
    direction: 'increase',
    restAngle: 0,
    defaultTarget: 30,
    normalRange: [0, 50],
    minRepMs: 1500,
    required: (s) => [idx(s, 'knee'), idx(s, 'ankle'), idx(s, 'foot')],
    measure: anklePlantarflexion,
    chain: (s) => [idx(s, 'knee'), idx(s, 'ankle'), idx(s, 'foot')],
    formChecks: [kneeLag(20)],
  },
  short_arc_quad: {
    id: 'short_arc_quad',
    name: 'Kısa Arkta Kuadriseps (Short Arc Quad)',
    shortName: 'Short Arc Quad',
    region: 'diz',
    posture: 'supine',
    holdSec: 3,
    programs: ['acl'],
    description: 'Sırtüstü, dizin altında rulo havlu varken topuğunuzu kaldırıp dizinizi tamamen düzleştirin.',
    instructions: [
      'Telefonu yan tarafınıza, yer hizasına yakın, 2 metre uzağa yerleştirin.',
      'Sırtüstü uzanın; ameliyatlı dizinizin altına rulo havlu ya da yastık koyun.',
      'Dizinizin altı havluya değerken topuğunuzu kaldırıp dizinizi tamamen düzleştirin.',
      '3 saniye tutun, yavaşça indirin. Diğer bacağınız sabit kalsın.',
    ],
    view: 'side',
    sideMode: 'unilateral',
    angleLabel: 'Diz fleksiyon açısı (0° = tam düz)',
    direction: 'decrease',
    restAngle: 30,
    defaultTarget: 3,
    normalRange: [0, 30],
    minRepMs: 1500,
    required: legs,
    measure: kneeFlexion,
    chain: (s) => [idx(s, 'hip'), idx(s, 'knee'), idx(s, 'ankle')],
    formChecks: [],
  },
  sit_to_stand: {
    id: 'sit_to_stand',
    name: 'Oturup Kalkma (Sit to Stand)',
    shortName: 'Oturup Kalkma',
    region: 'diz',
    posture: 'standing',
    programs: ['acl'],
    description: 'Sandalyeden ellerinizi kullanmadan, ağırlığı iki bacağa eşit vererek kalkın ve kontrollü oturun.',
    instructions: [
      'Telefonu yan tarafınıza, bel hizasına, 2-3 metre uzağa yerleştirin; sandalye ile birlikte tüm vücudunuz görünsün.',
      'Sandalyenin önüne oturun, ayaklarınız kalça genişliğinde ve yerde olsun.',
      'Gövdenizi hafifçe öne eğip ağırlığı iki bacağa eşit vererek ayağa kalkın.',
      'Kontrollü şekilde, oturmadan hemen önce yavaşlayarak geri oturun.',
    ],
    view: 'side',
    sideMode: 'bilateral',
    angleLabel: 'Diz fleksiyon açısı (kameraya bakan bacak)',
    direction: 'decrease',
    restAngle: 90,
    defaultTarget: 8,
    normalRange: [0, 135],
    minRepMs: 2000,
    required: legs,
    measure: kneeFlexion,
    chain: (s) => [idx(s, 'hip'), idx(s, 'knee'), idx(s, 'ankle')],
    formChecks: [asymmetry],
  },
  hip_flexion_standing: {
    id: 'hip_flexion_standing',
    name: 'Ayakta Kalça Fleksiyonu (Marş)',
    shortName: 'Kalça Fleksiyonu',
    region: 'kalca',
    posture: 'standing',
    holdSec: 1,
    programs: ['acl'],
    description: 'Ayakta, bir yere tutunarak dizinizi bükülü şekilde öne doğru kaldırın (yerinde marş).',
    instructions: [
      'Telefonu yan tarafınıza, bel hizasına, 2-3 metre uzağa yerleştirin.',
      'Bir sandalyeye tutunarak dik durun.',
      'Ameliyatlı bacağınızın dizini kalça hizasına doğru öne kaldırın; destek bacağınız sabit kalsın.',
      'Gövdenizi geriye yatırmadan yavaşça indirin.',
    ],
    view: 'side',
    sideMode: 'unilateral',
    angleLabel: 'Kalça fleksiyon açısı',
    direction: 'increase',
    restAngle: 3,
    defaultTarget: 70,
    normalRange: [0, 120],
    minRepMs: 1500,
    required: (s) => [idx(s, 'shoulder'), ...legs(s)],
    measure: hipFlexion,
    chain: (s) => [idx(s, 'shoulder'), idx(s, 'hip'), idx(s, 'knee')],
    formChecks: [trunkForwardLean],
  },
  hip_extension_standing: {
    id: 'hip_extension_standing',
    name: 'Ayakta Kalça Ekstansiyonu',
    shortName: 'Kalça Ekstansiyonu',
    region: 'kalca',
    posture: 'standing',
    holdSec: 1,
    programs: ['acl'],
    description: 'Ayakta, bir yere tutunarak dizinizi düz tutup bacağınızı geriye doğru götürün.',
    instructions: [
      'Telefonu yan tarafınıza, bel hizasına, 2-3 metre uzağa yerleştirin.',
      'Sandalyenin arkasına tutunarak dik durun.',
      'Dizinizi bükmeden ameliyatlı bacağınızı geriye götürün; belinizi çukurlaştırmayın, gövdeniz öne eğilmesin.',
      'Yavaşça başlangıç pozisyonuna dönün.',
    ],
    view: 'side',
    sideMode: 'unilateral',
    angleLabel: 'Kalça ekstansiyon açısı',
    direction: 'increase',
    restAngle: 0,
    defaultTarget: 15,
    normalRange: [0, 30],
    minRepMs: 1500,
    required: (s) => [idx(s, 'shoulder'), ...legs(s), idx(otherSide(s), 'heel'), idx(otherSide(s), 'foot')],
    measure: hipExtensionSigned,
    chain: (s) => [idx(s, 'shoulder'), idx(s, 'hip'), idx(s, 'knee')],
    formChecks: [kneeLag(15), { id: 'trunk_forward_lean', minProgress: 0.4, test: ({ frame }) => trunkInclination(frame) > 15 }],
  },
  hamstring_set: guided({
    id: 'hamstring_set', name: 'Hamstring Kasılması (Hamstring Set)', shortName: 'Hamstring Set', region: 'hamstring', posture: 'supine',
    description: 'Dizler hafif bükülü yatarken topuğunuzu yere bastırıp arka uyluk kaslarınızı hareket etmeden kasın.',
    instructions: ['Sırtüstü uzanın, ameliyatlı dizinizi hafifçe bükün.', 'Topuğunuzu yere doğru bastırın ve kalçanıza doğru çekiyormuş gibi arka uyluğunuzu kasın; bacağınız yer değiştirmesin.', 'Kasılmayı tutun.', 'Gevşeyin ve tekrarlayın.'],
    holdSec: 5, restSec: 3, cue: 'Topuğunuzu bastırın', release: 'Gevşeyin',
  }),
  ankle_pumps: guided({
    id: 'ankle_pumps', name: 'Ayak Bileği Pompası', shortName: 'Ayak Pompası', region: 'baldir', posture: 'supine',
    description: 'Ayak bileğinizi yukarı-aşağı hareket ettirerek dolaşımı artırın ve şişliği azaltın.',
    instructions: ['Sırtüstü uzanın, bacaklarınız düz olsun.', 'Ayak uçlarınızı kendinize doğru çekin.', 'Sonra ayak uçlarınızı ileri doğru uzatın.', 'Hareketi ritmik şekilde tekrarlayın.'],
    holdSec: 1, restSec: 1, cue: 'Çekin', release: 'Uzatın',
  }),
  quad_set: guided({
    id: 'quad_set', name: 'Kuadriseps Kasılması (Quad Set)', shortName: 'Quad Set', region: 'diz', posture: 'supine',
    description: 'Dizinizin arkasını yere bastırarak uyluk ön kasınızı sıkın; ekstansiyonu ve kas aktivasyonunu geri kazandırır.',
    instructions: ['Sırtüstü uzanın, ameliyatlı bacağınız düz olsun.', 'Dizinizin arkasını yere doğru bastırarak uyluğunuzun önünü sıkın.', 'Diz kapağınızın yukarı kaydığını hissedin ve kasılmayı tutun.', 'Gevşeyin ve tekrarlayın.'],
    holdSec: 5, restSec: 3, cue: 'Sıkın', release: 'Gevşeyin',
  }),
  heel_prop: guided({
    id: 'heel_prop', name: 'Topuk Altı Destekle Ekstansiyon', shortName: 'Topuk Desteği', region: 'diz', posture: 'supine',
    description: 'Topuğunuzun altına rulo havlu koyarak dizinizin yerçekimiyle düzleşmesini sağlayın; tam ekstansiyon için kritik.',
    instructions: ['Sırtüstü uzanın veya oturun.', 'Ameliyatlı bacağınızın topuğunun altına rulo yapılmış bir havlu koyun; dizinizin altı boşta kalsın.', 'Kaslarınızı gevşetin, dizinizin kendiliğinden düzleşmesine izin verin.', 'Süre bitene kadar bu pozisyonda kalın.'],
    holdSec: 60, restSec: 10, cue: 'Gevşeyin ve bekleyin', release: 'Kısa mola',
  }),
  abdominal_bracing: guided({
    id: 'abdominal_bracing', name: 'Karın Kası Aktivasyonu', shortName: 'Karın Aktivasyonu', region: 'core', posture: 'supine',
    description: 'Dizler bükülü yatarken göbeğinizi omurganıza doğru çekerek derin karın kaslarını aktive edin.',
    instructions: ['Sırtüstü uzanın, dizlerinizi bükün.', 'Normal nefes alın; nefes verirken göbeğinizi içeri, omurganıza doğru çekin.', 'Belinizi yerden kaldırmadan kasılmayı tutun ve nefes almaya devam edin.', 'Gevşeyin ve tekrarlayın.'],
    holdSec: 8, restSec: 4, cue: 'Göbeğinizi içeri çekin', release: 'Gevşeyin',
  }),
  single_leg_balance: guided({
    id: 'single_leg_balance', name: 'Tek Ayak Üzerinde Denge', shortName: 'Tek Ayak Denge', region: 'denge', posture: 'standing',
    description: 'Ameliyatlı bacağınızın üzerinde dengede durarak eklem pozisyon hissini (propriosepsiyon) geliştirin.',
    instructions: ['Bir sandalyenin arkasına yakın durun, gerekirse hafifçe tutunun.', 'Sağlam bacağınızı yerden kaldırın, ameliyatlı dizinizi hafif bükük tutun.', 'Gövdenizi dik tutarak dengenizi koruyun.', 'Süre bitince iki ayağınızın üzerine basın.'],
    holdSec: 30, restSec: 15, cue: 'Tek ayak üzerinde durun', release: 'İki ayağınıza basın',
  }),
  wall_sit: guided({
    id: 'wall_sit', name: 'Duvarda Oturma (Wall Sit)', shortName: 'Duvarda Oturma', region: 'diz', posture: 'standing',
    description: 'Sırtınız duvara dayalı, dizler bükülü pozisyonda bekleyerek kuadriseps dayanıklılığını artırın.',
    instructions: ['Sırtınızı duvara dayayın, ayaklarınızı duvardan yarım adım öne koyun.', 'Sırtınızı duvardan kaydırarak dizlerinizi yaklaşık 45-60 derece bükün.', 'Ağırlığı iki bacağa eşit verin ve pozisyonu koruyun.', 'Süre bitince yavaşça kalkın.'],
    holdSec: 30, restSec: 30, cue: 'Pozisyonu koruyun', release: 'Yavaşça kalkın',
  }),
  step_up: guided({
    id: 'step_up', name: 'Basamak Çıkma (Step-Up)', shortName: 'Basamak Çıkma', region: 'diz', posture: 'standing',
    description: 'Ameliyatlı bacağınızla alçak bir basamağa çıkıp kontrollü inerek fonksiyonel kuvvet kazanın.',
    instructions: ['10-15 cm yüksekliğinde sağlam bir basamağın önünde durun, gerekirse tırabzana tutunun.', 'Ameliyatlı bacağınızı basamağa koyun.', 'Dizinizin içe kaçmasına izin vermeden basamağa çıkın.', 'Kontrollü şekilde aynı bacakla geri inin.'],
    holdSec: 2, restSec: 2, cue: 'Çıkın', release: 'Kontrollü inin',
  }),
};

export const EXERCISE_LIST: ExerciseDef[] = Object.values(EXERCISES);
/** Exercises tracked by the camera (angle analysis). */
export const TRACKED_EXERCISES: ExerciseDef[] = EXERCISE_LIST.filter((d) => d.mode !== 'guided');
/** Exercise library of the ACL reconstruction programme. */
export const ACL_EXERCISES: ExerciseDef[] = EXERCISE_LIST.filter((d) => d.programs.includes('acl'));

export function isGuided(def: ExerciseDef): boolean {
  return def.mode === 'guided';
}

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
