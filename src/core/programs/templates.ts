/**
 * DEMO programme templates. Values only demonstrate how the software works; they are NOT
 * clinical recommendations. The doctor edits and approves every value before a patient sees it.
 */
import type { ProgramExercise, SurgeryType, WeekPlan } from '../../data/models';
import { programForWeek, type AclInfo } from '../acl/protocol';
import { getExercise } from '../exercises';

const ex = (exerciseId: ProgramExercise['exerciseId'], reps: number, sets: number, timesPerDay: number, more: Partial<ProgramExercise> = {}): ProgramExercise => ({ exerciseId, reps, sets, timesPerDay, ...more });

function week(n: number, p: Partial<WeekPlan>): WeekPlan {
  return { week: n, exercises: [], weightBearing: '', allowed: '', forbidden: '', doctorNotes: '', nextCriteria: '', advanceApproved: false, ...p };
}

/** Total knee arthroplasty – demo weekly flexion targets 0-60 / 0-90 / 0-100 / 0-110. */
function tka(): WeekPlan[] {
  const targets = [60, 90, 100, 110];
  return targets.map((t, i) =>
    week(i + 1, {
      targetFlexion: [0, t],
      targetExtension: 0,
      romMin: 0,
      romMax: t + 10,
      exercises: [
        ex('ankle_pumps', 20, 1, 3),
        ex('quad_set', 10, 2, 3, { holdSec: 5 }),
        ex('heel_slide', 10, 2, 2, { targetAngle: t, maxAngle: t + 10, holdSec: 3 }),
        ex('straight_leg_raise', 10, 2, 2, { targetAngle: 40, maxAngle: 60 }),
        ...(i >= 1 ? [ex('knee_extension_seated', 10, 2, 1, { targetAngle: 5, minAngle: 0, notes: 'Dizinizi yavaşça düzleştirin.' }), ex('short_arc_quad', 10, 2, 1, { targetAngle: 3, minAngle: 0 })] : [ex('heel_prop', 5, 1, 3)]),
        ...(i >= 2 ? [ex('sit_to_stand', 8, 2, 1, { targetAngle: 10 })] : []),
        ...(i >= 3 ? [ex('knee_flexion_standing', 10, 2, 1, { targetAngle: Math.min(90, t), maxAngle: t + 10 }), ex('mini_squat', 10, 2, 1, { targetAngle: 45, maxAngle: 60 })] : []),
      ],
      weightBearing: i === 0 ? 'Yürüteç ile tolere edildiği kadar yük verme.' : i < 3 ? 'Baston/yürüteç ile tolere edildiği kadar tam yük.' : 'Destekle ya da desteksiz, tolere edildiği kadar tam yük.',
      allowed: 'Tolere edilen ağrı sınırları içinde diz bükme ve düzleştirme; kısa yürüyüşler.',
      forbidden: 'Diz altına yastık koyarak uyumak; ani dönme; ağrıya rağmen zorlamak.',
      doctorNotes: 'DEMO – klinik öneri değildir.',
      nextCriteria: `Diz fleksiyonu ≥ ${t}° · ekstansiyon kaybı ≤ 5° · ağrı ≤ 4/10`,
    }),
  );
}

/** Total hip arthroplasty – demo (posterior approach precautions as example). */
function tha(): WeekPlan[] {
  return [1, 2, 3, 4].map((n) =>
    week(n, {
      targetFlexion: [0, Math.min(90, 60 + n * 8)],
      targetAbduction: 15 + n * 5,
      romMin: 0,
      romMax: 90,
      exercises: [
        ex('ankle_pumps', 20, 1, 3),
        ex('glute_bridge', 8, 2, 1, { targetAngle: 160, maxAngle: 185 }),
        ex('hip_abduction_standing', 10, 2, 2, { targetAngle: 15 + n * 5, maxAngle: 40 }),
        ex('hip_flexion_standing', 10, 2, 1, { targetAngle: Math.min(80, 40 + n * 10), maxAngle: 90 }),
        ...(n >= 2 ? [ex('hip_extension_standing', 10, 2, 1, { targetAngle: 10, maxAngle: 25 })] : []),
        ...(n >= 3 ? [ex('sit_to_stand', 8, 2, 1, { targetAngle: 10 })] : []),
      ],
      weightBearing: 'Tolere edildiği kadar yük verme (yürüteç/baston).',
      allowed: 'Kontrollü kalça hareketleri, kısa yürüyüşler.',
      forbidden: 'Kalçayı 90°nin üzerinde bükmek, bacak bacak üstüne atmak, ayağı içe döndürmek (demo kalça önlemleri).',
      doctorNotes: 'DEMO – klinik öneri değildir.',
      nextCriteria: 'Ağrısız yürüme mesafesinde artış · kalça abdüksiyon hedefi · ağrı ≤ 4/10',
    }),
  );
}

/**
 * Shoulder surgery – demo. Conservative default (review K3): after rotator cuff repair active
 * shoulder elevation is usually not allowed in the first ~6 weeks (sling + passive ROM by the
 * therapist). The template therefore contains NO active shoulder elevation in weeks 1–4; the
 * doctor adds shoulder exercises explicitly when the procedure allows it (e.g. arthroscopy
 * without repair). TASLAK – doktor onayı gerekir.
 */
function shoulder(): WeekPlan[] {
  return [1, 2, 3, 4].map((n) =>
    week(n, {
      romMin: 0,
      exercises: [ex('elbow_flexion', 10, 2, 2, { targetAngle: 120, maxAngle: 150 })],
      weightBearing: 'Ameliyatlı kolla yük taşımayın.',
      allowed: 'Dirsek, el bileği ve el hareketleri. Omuz hareketleri yalnız doktor/fizyoterapistin belirlediği şekilde.',
      forbidden: 'Aktif omuz kaldırma (doktor eklemedikçe), ani kaldırma, kolu arkaya zorlamak, ağırlık kaldırmak.',
      doctorNotes: 'DEMO – klinik öneri değildir. Rotator cuff tamirinde ilk haftalarda aktif elevasyon genellikle kontrendikedir; omuz egzersizlerini prosedüre göre siz ekleyin.',
      nextCriteria: 'Doktor muayenesi · ağrı ≤ 4/10',
    }),
  );
}

function acl(info: AclInfo): WeekPlan[] {
  return [1, 2, 3, 4, 5, 6, 7, 8].map((n) => {
    const rx = programForWeek(info, n - 0.5);
    const rawFlex = rx.find((r) => r.exerciseId === 'heel_slide')?.targetAngle ?? (n > 6 ? 130 : 120);
    // K1: meniscus repair – flexion limited to 90° for the first 6 weeks (the limit must not be
    // looser than what the patient is told)
    const repairLock = info.meniscusRepair && n <= 6;
    const flex = repairLock ? Math.min(90, rawFlex) : rawFlex;
    const flexMax = repairLock ? 90 : flex + 10;
    return week(n, {
      targetFlexion: [0, flex],
      targetExtension: 0,
      romMin: 0,
      romMax: flexMax,
      exercises: rx.map((r) => {
        const def = getExercise(r.exerciseId);
        const tracked = def.mode !== 'guided';
        return ex(r.exerciseId, r.targetReps, r.sets, r.timesPerDay, {
          targetAngle: tracked ? r.targetAngle ?? def.defaultTarget : undefined,
          maxAngle: tracked && def.direction === 'increase' && r.exerciseId === 'heel_slide' ? flexMax : undefined,
          // K2: open-chain knee extension only 90°→45° before week 12 (graft protection)
          minAngle: tracked && r.exerciseId === 'knee_extension_seated' && n < 12 && (r.targetAngle ?? 0) >= 45 ? 45 : undefined,
          notes: r.notes,
        });
      }),
      weightBearing: n <= 2 ? 'Koltuk değneği ile tolere edildiği kadar yük.' : 'Tolere edildiği kadar tam yük.',
      allowed: 'Kapalı kinetik zincir egzersizleri.',
      forbidden: n < 12 ? 'Açık zincir diz ekstansiyonu 90°→45° dışında; pivot hareketler, koşu.' : 'Pivot sporlar (hekim onayı olmadan).',
      doctorNotes: 'DEMO şablon – hekim onayı gerektirir.',
      nextCriteria: 'Tam ekstansiyon · faz fleksiyon hedefi · ağrı ≤ 3/10',
    });
  });
}

export function templateWeeks(type: SurgeryType, acl_?: AclInfo): WeekPlan[] {
  switch (type) {
    case 'tka':
      return tka();
    case 'tha':
      return tha();
    case 'shoulder':
      return shoulder();
    case 'acl':
      return acl(acl_ ?? { surgeryDate: new Date().toISOString().slice(0, 10), graft: 'hamstring', meniscusRepair: false });
    default:
      // K5: no limb-specific template for other surgeries – the doctor fills the programme
      return [1, 2, 3, 4].map((n) => week(n, { exercises: [], weightBearing: '', allowed: '', forbidden: '', doctorNotes: 'Bu ameliyat türü için şablon yok: egzersizleri ve sınırları doktor belirlemelidir.', nextCriteria: '' }));
  }
}
