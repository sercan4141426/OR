/** Builds the patient part of the assistant's context from the doctor-approved data (read only). */
import type { DialogContext } from '../core/dialog/answers';
import { getExercise } from '../core/exercises';
import { activeProgram, effectiveWeek } from '../data/programs';
import { sessionsToday } from '../data/analytics';
import { getDoctor } from '../data/doctors';
import { SURGERY_LABELS } from '../data/models';
import { store } from './appStore';

export function patientDialogBase(patientId: string | undefined): Partial<DialogContext> {
  if (!patientId) return {};
  const p = store.getPatient(patientId);
  if (!p) return {};
  const sessions = store.listSessions(p.id);
  const assignments = store.listAssignments(p.id);
  const prog = activeProgram(store, p.id);
  const plan = prog ? effectiveWeek(prog, p.surgeryDate).plan : null;
  const postOpDay = p.surgeryDate ? Math.max(0, Math.floor((Date.now() - new Date(p.surgeryDate).getTime()) / 86400000)) : undefined;
  const restrictions: string[] = [];
  if (plan?.forbidden?.trim()) restrictions.push(`yasak: ${plan.forbidden.trim()}`);
  if (plan?.allowed?.trim()) restrictions.push(`izinli: ${plan.allowed.trim()}`);
  const first = p.name.split(' ')[0];
  const goal = plan?.targetFlexion ? `Bu haftaki diz fleksiyonu hedefiniz ${plan.targetFlexion[0]}–${plan.targetFlexion[1]} derece${plan.romMax !== undefined ? `, en fazla ${plan.romMax} derece` : ''}. Bugün ${assignments.length} egzersiziniz var.` : undefined;
  return {
    patientName: first,
    doctorName: getDoctor(p.doctorId)?.name,
    surgeryLabel: p.surgeryType ? SURGERY_LABELS[p.surgeryType] : undefined,
    week: plan?.week,
    postOpDay,
    weightBearing: plan?.weightBearing?.trim() || undefined,
    restrictions,
    goalText: goal,
    today: assignments.map((a) => ({ name: getExercise(a.exerciseId).name, done: sessionsToday(sessions, a.id) >= a.timesPerDay, targetAngle: a.targetAngle })),
  };
}
