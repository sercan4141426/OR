/**
 * Doctor-patient workflow (v3): registration requests, versioned rehabilitation programmes with an
 * approval state machine, week progression gated by doctor approval, assignment sync and messages.
 * Nothing here changes doctor-defined targets or limits automatically.
 */
import type { DataStore } from './store';
import { uid } from './store';
import type { Patient, ProgramStatus, RehabProgram, SurgeryType, WeekPlan } from './models';
import { SURGERY_LABELS } from './models';
import { templateWeeks } from '../core/programs/templates';
import { getExercise } from '../core/exercises';
import type { SideSetting } from '../core/types';

export interface Registration {
  name: string;
  age: number;
  surgeryType: SurgeryType;
  surgeryDate: string;
  side: SideSetting;
  doctorId: string;
}

/** Patient self-registration: creates a pending request for the chosen doctor. */
export function registerPatient(store: DataStore, r: Registration): Patient {
  return store.batch(() => {
    const p = store.addPatient({
      name: r.name.trim(),
      age: r.age,
      surgeryType: r.surgeryType,
      surgeryDate: r.surgeryDate,
      affectedSide: r.side,
      diagnosis: `${r.side === 'left' ? 'Sol' : r.side === 'right' ? 'Sağ' : 'İki taraflı'} ${SURGERY_LABELS[r.surgeryType].toLocaleLowerCase('tr')}`,
      doctorId: r.doctorId,
      status: 'pending',
      acl: r.surgeryType === 'acl' ? { surgeryDate: r.surgeryDate, graft: 'hamstring', meniscusRepair: false } : undefined,
    });
    store.addMessage({ patientId: p.id, doctorId: r.doctorId, from: 'system', to: 'doctor', text: `Yeni hasta talebi: ${p.name} (${SURGERY_LABELS[r.surgeryType]}, ${r.age} yaş).` });
    return p;
  });
}

export function setPatientDecision(store: DataStore, patientId: string, decision: 'approved' | 'rejected'): void {
  const p = store.getPatient(patientId);
  if (!p) return;
  store.batch(() => {
    store.updatePatient(patientId, { status: decision });
    store.addMessage({
      patientId,
      doctorId: p.doctorId ?? '',
      from: 'system',
      to: 'patient',
      text: decision === 'approved' ? 'Doktorunuz takip talebinizi onayladı. Kişisel programınız hazırlandığında burada göreceksiniz.' : 'Takip talebiniz doktor tarafından kabul edilmedi. Lütfen kliniğinizle iletişime geçin.',
    });
  });
}

export function patientsOf(store: DataStore, doctorId: string, status?: Patient['status']) {
  return store.listPatients().filter((p) => p.doctorId === doctorId && (!status || (p.status ?? 'approved') === status));
}

/** Calendar post-operative week (1-based). */
export function calendarWeek(surgeryDate: string | undefined, now = new Date()): number {
  if (!surgeryDate) return 1;
  const [y, m, d] = surgeryDate.split('-').map(Number);
  const days = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(y, m - 1, d).getTime()) / 86400000);
  return Math.max(1, Math.floor(Math.max(0, days) / 7) + 1);
}

/**
 * Effective programme week: the latest planned week that the calendar has reached AND whose
 * predecessor was approved by the doctor for progression (calendar time alone is not enough).
 */
export function effectiveWeek(prog: RehabProgram, surgeryDate: string | undefined, now = new Date()): { plan: WeekPlan; calendar: number; waitingApproval: boolean } {
  const weeks = [...prog.weeks].sort((a, b) => a.week - b.week);
  const cal = calendarWeek(surgeryDate, now);
  let cur = weeks[0];
  let waiting = false;
  for (let i = 1; i < weeks.length; i++) {
    if (weeks[i].week > cal) break;
    if (!weeks[i - 1].advanceApproved) {
      waiting = true;
      break;
    }
    cur = weeks[i];
  }
  return { plan: cur, calendar: cal, waitingApproval: waiting };
}

export function activeProgram(store: DataStore, patientId: string): RehabProgram | undefined {
  return store.listPrograms(patientId).find((p) => p.status === 'active');
}

export function latestProgram(store: DataStore, patientId: string): RehabProgram | undefined {
  return store.listPrograms(patientId)[0];
}

/** Doctor creates a draft from a DEMO template (always requires review and approval). */
export function createDraft(store: DataStore, patientId: string, doctorId: string): RehabProgram {
  const p = store.getPatient(patientId)!;
  const type = p.surgeryType ?? (p.acl ? 'acl' : 'tka');
  const now = new Date().toISOString();
  const prog: RehabProgram = {
    id: uid('pr_'),
    lineageId: uid('pl_'),
    version: 1,
    patientId,
    doctorId,
    title: `${SURGERY_LABELS[type]} – rehabilitasyon programı`,
    surgeryType: type,
    status: 'pending_approval',
    weeks: templateWeeks(type, p.acl),
    createdAt: now,
    updatedAt: now,
    demo: true,
  };
  store.putProgram(prog);
  return prog;
}

const EDITABLE: ProgramStatus[] = ['draft', 'pending_approval'];

/**
 * Edit a programme. Drafts are edited in place; editing an approved/active/paused programme creates
 * a new version (status draft) and keeps the previous one untouched until the new one is activated.
 */
export function editProgram(store: DataStore, programId: string, weeks: WeekPlan[], changeNote?: string): RehabProgram {
  const prog = store.getProgram(programId)!;
  const now = new Date().toISOString();
  if (EDITABLE.includes(prog.status)) {
    const next = { ...prog, weeks, updatedAt: now, changeNote: changeNote ?? prog.changeNote };
    store.putProgram(next);
    return next;
  }
  const newer = store.listPrograms(prog.patientId).find((x) => x.lineageId === prog.lineageId && EDITABLE.includes(x.status));
  if (newer) {
    const next = { ...newer, weeks, updatedAt: now, changeNote };
    store.putProgram(next);
    return next;
  }
  const maxV = Math.max(...store.listPrograms(prog.patientId).filter((x) => x.lineageId === prog.lineageId).map((x) => x.version));
  const v: RehabProgram = { ...prog, id: uid('pr_'), version: maxV + 1, status: 'draft', weeks, createdAt: now, updatedAt: now, approvedAt: undefined, activatedAt: undefined, changeNote };
  store.putProgram(v);
  return v;
}

export function setStatus(store: DataStore, programId: string, status: ProgramStatus): RehabProgram {
  const prog = store.getProgram(programId)!;
  const now = new Date().toISOString();
  if (status === 'active') {
    if (!prog.approvedAt && prog.status !== 'paused') throw new Error('Program doktor onayı olmadan etkinleştirilemez.');
    const pat = store.getPatient(prog.patientId);
    if (pat && (pat.status ?? 'approved') !== 'approved') throw new Error('Hasta onaylanmadan program başlatılamaz.');
  }
  return store.batch(() => {
    let next: RehabProgram = { ...prog, status, updatedAt: now };
    if (status === 'approved') next.approvedAt = now;
    if (status === 'active') {
      next.activatedAt = now;
      // previous active version of the same patient is superseded
      for (const o of store.listPrograms(prog.patientId)) if (o.id !== prog.id && (o.status === 'active' || o.status === 'paused')) store.putProgram({ ...o, status: 'completed', updatedAt: now });
      store.addMessage({
        patientId: prog.patientId,
        doctorId: prog.doctorId,
        from: 'system',
        to: 'patient',
        text: prog.version > 1 ? `Doktorunuz programınızı güncelledi (sürüm ${prog.version})${prog.changeNote ? `: ${prog.changeNote}` : '.'} Yeni hedefleriniz uygulamaya aktarıldı.` : 'Yeni egzersiz programınız hazır ve doktorunuz tarafından onaylandı.',
      });
    }
    store.putProgram(next);
    syncAssignments(store, prog.patientId);
    next = store.getProgram(programId)!;
    return next;
  });
}

/** Doctor approves moving on from `week` to the next planned week. */
export function approveAdvance(store: DataStore, programId: string, week: number): void {
  const prog = store.getProgram(programId)!;
  store.batch(() => {
    store.putProgram({ ...prog, weeks: prog.weeks.map((w) => (w.week === week ? { ...w, advanceApproved: true } : w)), updatedAt: new Date().toISOString() });
    store.addMessage({ patientId: prog.patientId, doctorId: prog.doctorId, from: 'system', to: 'patient', text: `${week}. haftadan sonraki aşamaya geçişiniz doktorunuz tarafından onaylandı.` });
    syncAssignments(store, prog.patientId);
  });
}

/**
 * Mirror the current week of the active programme into the patient's assignments (the exercise
 * list used by the patient screens). Idempotent.
 */
export function syncAssignments(store: DataStore, patientId: string, now = new Date()): void {
  const pat = store.getPatient(patientId);
  const prog = activeProgram(store, patientId);
  const current = store.listAssignments(patientId).filter((a) => a.programId);
  if (!pat || !prog || (pat.status ?? 'approved') !== 'approved') {
    for (const a of current) if (a.active) store.updateAssignment(a.id, { active: false });
    return;
  }
  const { plan } = effectiveWeek(prog, pat.surgeryDate, now);
  const upToDate = current.filter((a) => a.active);
  if (upToDate.length === plan.exercises.length && upToDate.every((a) => a.programId === prog.id && a.week === plan.week && a.programVersion === prog.version)) return;
  store.batch(() => {
    for (const a of current) if (a.active) store.updateAssignment(a.id, { active: false });
    // an active doctor programme replaces protocol-template (phase) assignments
    for (const a of store.listAssignments(patientId, true)) if (a.phase !== undefined) store.updateAssignment(a.id, { active: false });
    const side = pat.affectedSide === 'left' ? 'left' : pat.affectedSide === 'right' ? 'right' : 'left';
    for (const e of plan.exercises) {
      const def = getExercise(e.exerciseId);
      store.addAssignment({
        patientId,
        exerciseId: e.exerciseId,
        side,
        targetAngle: e.targetAngle ?? def.defaultTarget,
        targetReps: e.reps,
        sets: e.sets,
        timesPerDay: e.timesPerDay,
        notes: e.notes,
        active: true,
        programId: prog.id,
        programVersion: prog.version,
        week: plan.week,
        maxAngle: e.maxAngle,
        minAngle: e.minAngle,
        holdSec: e.holdSec,
        durationSec: e.durationSec,
      });
    }
  });
}

export function doctorMessage(store: DataStore, patientId: string, doctorId: string, text: string) {
  return store.addMessage({ patientId, doctorId, from: 'doctor', to: 'patient', text: text.trim() });
}

export const MESSAGE_TEMPLATES = [
  'Bugün egzersizlerinizi daha yavaş yapın.',
  'Mevcut hareket açıklığınızı koruyun.',
  'Bir sonraki haftaya geçişiniz onaylandı.',
  'Yeni egzersiz programınız hazır.',
  'Kontrol randevusu planlayın.',
];

/**
 * Safety flow: a symptom the patient reported to the assistant (red flag, emergency or pain ≥ 4)
 * is sent to the treating doctor as a highlighted alert. The words heard are quoted verbatim.
 */
export function reportSymptom(store: DataStore, patientId: string, severity: 'emergency' | 'red_flag' | 'pain', flag: string, heard: string) {
  const p = store.getPatient(patientId);
  if (!p?.doctorId) return null;
  const label = severity === 'emergency' ? 'ACİL belirti' : severity === 'red_flag' ? 'Uyarı belirtisi' : 'Ağrı bildirimi';
  return store.addMessage({ patientId, doctorId: p.doctorId, from: 'system', to: 'doctor', alert: severity, text: `${label} (${p.name}): ${flag}. Hastanın sözleri: “${heard}”. Egzersiz durduruldu.` });
}
