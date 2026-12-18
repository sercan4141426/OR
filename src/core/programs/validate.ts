/**
 * Consistency and safety checks for a doctor's programme before it is saved/approved.
 * Errors block saving (contradictory numbers); warnings ask the doctor to confirm.
 * Clinical warnings are DRAFT rules (TASLAK – doktor onayı gerekir) and never change values.
 */
import { getExercise } from '../exercises';
import type { SurgeryType, WeekPlan } from '../../data/models';

export interface ProgramIssue {
  level: 'error' | 'warning';
  week: number;
  exerciseId?: string;
  text: string;
}

export function validateWeeks(weeks: WeekPlan[], surgery?: SurgeryType): ProgramIssue[] {
  const out: ProgramIssue[] = [];
  for (const w of weeks) {
    for (const e of w.exercises) {
      const def = getExercise(e.exerciseId);
      const name = def.shortName;
      const push = (level: ProgramIssue['level'], text: string) => out.push({ level, week: w.week, exerciseId: e.exerciseId, text: `${w.week}. hafta · ${name}: ${text}` });
      if (!(e.reps > 0) || !(e.sets > 0) || !(e.timesPerDay > 0)) push('error', 'tekrar, set ve günlük sayı 1 veya daha fazla olmalı.');
      if (e.maxAngle !== undefined && e.minAngle !== undefined && e.minAngle > e.maxAngle) push('error', `alt sınır (${e.minAngle}°) üst sınırdan (${e.maxAngle}°) büyük.`);
      if (e.targetAngle !== undefined && e.maxAngle !== undefined && e.targetAngle > e.maxAngle) push('error', `hedef (${e.targetAngle}°) güvenlik sınırını (${e.maxAngle}°) aşıyor.`);
      if (e.targetAngle !== undefined && e.minAngle !== undefined && e.targetAngle < e.minAngle) push('error', `hedef (${e.targetAngle}°) alt sınırın (${e.minAngle}°) altında.`);
      if (e.targetAngle !== undefined && (e.targetAngle < def.normalRange[0] - 10 || e.targetAngle > def.normalRange[1] + 10))
        push('warning', `hedef ${e.targetAngle}° normal hareket aralığının (${def.normalRange[0]}–${def.normalRange[1]}°) dışında.`);
      if (surgery === 'shoulder' && w.week <= 6 && /^shoulder_/.test(e.exerciseId))
        push('warning', 'rotator cuff tamirinde ilk 6 haftada aktif omuz elevasyonu genellikle kontrendikedir. Prosedüre uygunsa onaylayın.');
      if (surgery === 'acl' && e.exerciseId === 'knee_extension_seated' && w.week < 12 && (e.minAngle === undefined || e.minAngle < 45))
        push('warning', 'ÖÇB’de 12. haftadan önce açık zincir ekstansiyon çoğu protokolde 90°→45° ile sınırlıdır; alt sınır 45° değil.');
    }
    if (w.romMin !== undefined && w.romMax !== undefined && w.romMin > w.romMax) out.push({ level: 'error', week: w.week, text: `${w.week}. hafta: izin verilen hareket aralığı ters (${w.romMin}° > ${w.romMax}°).` });
  }
  return out;
}
