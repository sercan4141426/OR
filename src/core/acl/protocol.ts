/**
 * Anterior cruciate ligament (ACL / ÖÇB) reconstruction rehabilitation protocol template.
 *
 * Phase structure and criteria follow commonly used criterion-based, time-guided
 * protocols (e.g. MOON group guideline; van Melick et al., Br J Sports Med 2016).
 * It is a TEMPLATE: the treating clinician adjusts every prescription.
 */
import type { ExerciseId } from '../exercises';
import type { SideSetting } from '../types';

export type GraftType = 'hamstring' | 'patellar' | 'quadriceps' | 'allograft';

export const GRAFT_LABELS: Record<GraftType, string> = {
  hamstring: 'Hamstring tendon (semitendinozus/grasilis)',
  patellar: 'Patellar tendon (BTB)',
  quadriceps: 'Kuadriseps tendonu',
  allograft: 'Allogreft',
};

export interface AclInfo {
  /** ISO date (yyyy-mm-dd) of the reconstruction. */
  surgeryDate: string;
  graft: GraftType;
  meniscusRepair: boolean;
}

export type MilestoneId = 'ext_full' | 'flex_90' | 'flex_120' | 'flex_130' | 'slr_no_lag' | 'pain_low' | 'adherence';

export interface Phase {
  id: 1 | 2 | 3 | 4 | 5;
  name: string;
  /** [fromWeek, toWeek) after surgery. */
  weeks: [number, number];
  goals: string[];
  /** Milestones expected before moving to the next phase. */
  criteria: MilestoneId[];
}

export const PHASES: Phase[] = [
  {
    id: 1,
    name: 'Faz 1 · Erken koruma',
    weeks: [0, 2],
    goals: ['Tam diz ekstansiyonu (0°)', 'Diz fleksiyonu 90°', 'Kuadriseps aktivasyonu, düz bacak kaldırmada ekstansiyon kaybı olmaması', 'Şişlik ve ağrı kontrolü'],
    criteria: ['ext_full', 'flex_90', 'slr_no_lag', 'pain_low'],
  },
  {
    id: 2,
    name: 'Faz 2 · Kontrollü yükleme',
    weeks: [2, 6],
    goals: ['Diz fleksiyonu 120°', 'Koltuk değneği olmadan normal yürüyüş', 'Tek ayak üzerinde 30 sn denge', 'Kapalı kinetik zincir kuvvetlendirme'],
    criteria: ['ext_full', 'flex_120', 'pain_low', 'adherence'],
  },
  {
    id: 3,
    name: 'Faz 3 · Kuvvetlendirme',
    weeks: [6, 12],
    goals: ['Tam eklem hareket açıklığı (≥130°)', 'Simetrik squat ve basamak kontrolü', 'Kuadriseps ve hamstring kuvvetinde artış'],
    criteria: ['ext_full', 'flex_130', 'adherence'],
  },
  {
    id: 4,
    name: 'Faz 4 · İleri kuvvet ve koşuya hazırlık',
    weeks: [12, 24],
    goals: ['Bacaklar arası kuvvet farkı < %20', 'Hekim onayıyla düz koşuya başlama', 'Dinamik denge ve nöromusküler kontrol'],
    criteria: ['ext_full', 'flex_130', 'adherence'],
  },
  {
    id: 5,
    name: 'Faz 5 · Spora dönüş',
    weeks: [24, 104],
    goals: ['Spora dönüş testlerini geçmek (sıçrama testleri, kuvvet simetrisi > %90)', 'Yeniden yaralanma önleme programını sürdürmek'],
    criteria: ['ext_full', 'flex_130'],
  },
];

export const MILESTONE_LABELS: Record<MilestoneId, string> = {
  ext_full: 'Tam diz ekstansiyonu (kayıp ≤ 5°)',
  flex_90: 'Diz fleksiyonu ≥ 90°',
  flex_120: 'Diz fleksiyonu ≥ 120°',
  flex_130: 'Diz fleksiyonu ≥ 130°',
  slr_no_lag: 'Düz bacak kaldırmada ekstansiyon kaybı yok',
  pain_low: 'Ağrı ≤ 3/10',
  adherence: 'Egzersiz uyumu ≥ %80 (son 7 gün)',
};

export function daysSinceSurgery(info: AclInfo, now = new Date()): number {
  const [y, m, d] = info.surgeryDate.split('-').map(Number);
  const surgery = new Date(y, m - 1, d);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((today.getTime() - surgery.getTime()) / 86400000);
}

export function weekSinceSurgery(info: AclInfo, now = new Date()): number {
  return Math.max(0, daysSinceSurgery(info, now)) / 7;
}

export function phaseForWeek(week: number): Phase {
  return PHASES.find((p) => week >= p.weeks[0] && week < p.weeks[1]) ?? PHASES[PHASES.length - 1];
}

export function currentPhase(info: AclInfo, now = new Date()): Phase {
  return phaseForWeek(weekSinceSurgery(info, now));
}

export interface Prescription {
  exerciseId: ExerciseId;
  targetReps: number;
  sets: number;
  timesPerDay: number;
  /** Target angle for camera-tracked exercises. */
  targetAngle?: number;
  notes?: string;
}

/** Graft / meniscus specific precautions shown to clinician and patient. */
export function precautions(info: AclInfo, week: number): string[] {
  const out: string[] = ['Ağrı 5/10\'u geçerse veya dizde şişlik artarsa egzersizi bırakın ve hekiminize haber verin.'];
  if (week < 6 && info.graft === 'hamstring') out.push('Hamstring grefti: 6. haftadan önce dirençli hamstring (arka uyluk) egzersizi yapılmaz.');
  if ((info.graft === 'patellar' || info.graft === 'quadriceps') && week < 8) out.push('Greft yeri hassasiyeti: diz üzerine (dizüstü) doğrudan yüklenmeden kaçının.');
  if (info.meniscusRepair && week < 6) out.push('Menisküs onarımı: 6. haftaya kadar diz fleksiyonu 90° ile sınırlıdır; yük altında derin çömelme yapılmaz.');
  if (week < 12) out.push('Açık zincir diz ekstansiyonu yalnızca 90°–45° arasında yapılır (greft koruma).');
  if (week >= 12 && week < 24) out.push('Koşu ve sıçrama egzersizlerine yalnızca hekim/fizyoterapist onayıyla başlanır.');
  return out;
}

/** Heel slide flexion target progression (deg) by week. */
function flexionTarget(info: AclInfo, week: number): number {
  let t = week < 2 ? 90 : week < 4 ? 105 : week < 6 ? 120 : 130;
  if (info.meniscusRepair && week < 6) t = Math.min(t, 90);
  return t;
}

/** Exercise programme for a given week after surgery. */
export function programForWeek(info: AclInfo, week: number): Prescription[] {
  const phase = phaseForWeek(week).id;
  const p: Prescription[] = [];
  const add = (x: Prescription) => p.push(x);
  const flex = flexionTarget(info, week);

  if (phase === 1) {
    add({ exerciseId: 'ankle_pumps', targetReps: 20, sets: 1, timesPerDay: 3, notes: 'Şişliği azaltmak için her saat başı da yapılabilir.' });
    add({ exerciseId: 'quad_set', targetReps: 10, sets: 2, timesPerDay: 3 });
    add({ exerciseId: 'heel_prop', targetReps: 5, sets: 1, timesPerDay: 3, notes: 'Toplam 5 dakika; tam ekstansiyon önceliklidir.' });
    add({ exerciseId: 'heel_slide', targetReps: 10, sets: 2, timesPerDay: 2, targetAngle: flex });
    add({ exerciseId: 'straight_leg_raise', targetReps: 10, sets: 2, timesPerDay: 2, targetAngle: 40, notes: 'Dizinizi düzleştiremiyorsanız önce quad set çalışın.' });
    add({ exerciseId: 'abdominal_bracing', targetReps: 10, sets: 1, timesPerDay: 1 });
  } else if (phase === 2) {
    add({ exerciseId: 'heel_slide', targetReps: 10, sets: 2, timesPerDay: 2, targetAngle: flex });
    add({ exerciseId: 'straight_leg_raise', targetReps: 12, sets: 2, timesPerDay: 1, targetAngle: 45 });
    add({ exerciseId: 'quad_set', targetReps: 10, sets: 1, timesPerDay: 2 });
    add({ exerciseId: 'glute_bridge', targetReps: 10, sets: 2, timesPerDay: 1, targetAngle: 165 });
    add({ exerciseId: 'heel_raise', targetReps: 15, sets: 2, timesPerDay: 1, targetAngle: 30 });
    add({ exerciseId: 'hip_abduction_standing', targetReps: 10, sets: 2, timesPerDay: 1, targetAngle: 25 });
    add({ exerciseId: 'single_leg_balance', targetReps: 3, sets: 1, timesPerDay: 2 });
    if (!(info.meniscusRepair && week < 6) && week >= 3) {
      add({ exerciseId: 'mini_squat', targetReps: 10, sets: 2, timesPerDay: 1, targetAngle: 45, notes: '0–45° arası, ağırlık iki bacağa eşit.' });
    }
    if (!(info.graft === 'hamstring' && week < 4)) {
      add({ exerciseId: 'knee_flexion_standing', targetReps: 10, sets: 2, timesPerDay: 1, targetAngle: info.meniscusRepair ? 80 : 90, notes: 'Dirençsiz (ağırlık takmadan).' });
    }
    if (week >= 4) {
      add({ exerciseId: 'knee_extension_seated', targetReps: 10, sets: 2, timesPerDay: 1, targetAngle: 45, notes: 'Yalnızca 90°→45° arası (dizi tam düzleştirmeyin).' });
    }
  } else if (phase === 3) {
    add({ exerciseId: 'heel_slide', targetReps: 10, sets: 1, timesPerDay: 1, targetAngle: flex });
    add({ exerciseId: 'mini_squat', targetReps: 12, sets: 3, timesPerDay: 1, targetAngle: week >= 9 ? 75 : 60 });
    add({ exerciseId: 'step_up', targetReps: 10, sets: 3, timesPerDay: 1 });
    add({ exerciseId: 'wall_sit', targetReps: 5, sets: 1, timesPerDay: 1 });
    add({ exerciseId: 'glute_bridge', targetReps: 12, sets: 3, timesPerDay: 1, targetAngle: 170 });
    add({ exerciseId: 'heel_raise', targetReps: 15, sets: 3, timesPerDay: 1, targetAngle: 35 });
    add({ exerciseId: 'knee_flexion_standing', targetReps: 12, sets: 3, timesPerDay: 1, targetAngle: 110 });
    add({ exerciseId: 'knee_extension_seated', targetReps: 12, sets: 2, timesPerDay: 1, targetAngle: 45, notes: '90°→45° arası.' });
    add({ exerciseId: 'single_leg_balance', targetReps: 4, sets: 1, timesPerDay: 1 });
    add({ exerciseId: 'hip_abduction_standing', targetReps: 12, sets: 3, timesPerDay: 1, targetAngle: 30 });
  } else {
    add({ exerciseId: 'mini_squat', targetReps: 12, sets: 3, timesPerDay: 1, targetAngle: 90 });
    add({ exerciseId: 'step_up', targetReps: 12, sets: 3, timesPerDay: 1 });
    add({ exerciseId: 'wall_sit', targetReps: 5, sets: 1, timesPerDay: 1 });
    add({ exerciseId: 'knee_extension_seated', targetReps: 12, sets: 3, timesPerDay: 1, targetAngle: phase === 4 ? 20 : 5 });
    add({ exerciseId: 'knee_flexion_standing', targetReps: 12, sets: 3, timesPerDay: 1, targetAngle: 120 });
    add({ exerciseId: 'heel_raise', targetReps: 20, sets: 3, timesPerDay: 1, targetAngle: 35 });
    add({ exerciseId: 'single_leg_balance', targetReps: 4, sets: 1, timesPerDay: 1 });
    add({ exerciseId: 'glute_bridge', targetReps: 15, sets: 3, timesPerDay: 1, targetAngle: 172 });
  }
  return p;
}

export interface MilestoneInput {
  /** Best knee flexion measured (heel slide / hamstring curl). */
  bestFlexion: number | null;
  /** Smallest knee flexion measured with the leg straight (extension deficit). */
  extensionDeficit: number | null;
  slrSessions: number;
  slrLagSessions: number;
  lastPain: number | null;
  adherence: number | null;
}

export interface MilestoneStatus {
  id: MilestoneId;
  label: string;
  met: boolean | null;
  /** Human readable current value. */
  value: string;
  /** 0..1 progress for progress bars (null = unknown). */
  progress: number | null;
}

export function evaluateMilestone(id: MilestoneId, m: MilestoneInput): MilestoneStatus {
  const label = MILESTONE_LABELS[id];
  const flex = (target: number): MilestoneStatus =>
    m.bestFlexion === null
      ? { id, label, met: null, value: 'Ölçüm yok', progress: null }
      : { id, label, met: m.bestFlexion >= target, value: `${Math.round(m.bestFlexion)}°`, progress: Math.min(1, m.bestFlexion / target) };
  switch (id) {
    case 'flex_90':
      return flex(90);
    case 'flex_120':
      return flex(120);
    case 'flex_130':
      return flex(130);
    case 'ext_full':
      return m.extensionDeficit === null
        ? { id, label, met: null, value: 'Ölçüm yok', progress: null }
        : { id, label, met: m.extensionDeficit <= 5, value: `${Math.round(Math.max(0, m.extensionDeficit))}° kayıp`, progress: Math.max(0, Math.min(1, 1 - (m.extensionDeficit - 5) / 20)) };
    case 'slr_no_lag':
      return m.slrSessions === 0
        ? { id, label, met: null, value: 'Ölçüm yok', progress: null }
        : { id, label, met: m.slrLagSessions === 0, value: m.slrLagSessions === 0 ? 'Kayıp yok' : `${m.slrLagSessions} seansta diz bükülmesi`, progress: m.slrLagSessions === 0 ? 1 : 0.5 };
    case 'pain_low':
      return m.lastPain === null
        ? { id, label, met: null, value: 'Kayıt yok', progress: null }
        : { id, label, met: m.lastPain <= 3, value: `${m.lastPain}/10`, progress: Math.max(0, Math.min(1, (10 - m.lastPain) / 7)) };
    case 'adherence':
      return m.adherence === null
        ? { id, label, met: null, value: 'Program yok', progress: null }
        : { id, label, met: m.adherence >= 0.8, value: `%${Math.round(m.adherence * 100)}`, progress: Math.min(1, m.adherence / 0.8) };
  }
}

export function defaultSideFor(side: SideSetting): 'left' | 'right' {
  return side === 'left' ? 'left' : 'right';
}
