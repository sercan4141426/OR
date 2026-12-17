import { ExerciseAnalyzer } from '../core/analyzer';
import { generateSequence } from '../core/synthetic';
import { getExercise } from '../core/exercises';
import { guidedSummary } from '../core/guided';
import type { DataStore } from './store';
import { applyAclProgram } from './aclProgram';
import { approveAdvance, createDraft, editProgram, setStatus } from './programs';
import type { ExerciseId } from '../core/exercises';

/** Seeds a demo ACL-reconstruction patient (3.5 weeks post-op) with synthetic session history. */
export function seedDemo(store: DataStore, now = new Date()): string {
  return store.batch(() => {
    const id = seedDemoInner(store, now);
    store.updatePatient(id, { doctorId: 'dr-sercan', status: 'approved', surgeryType: 'acl', age: 32 });
    seedDoctorDemos(store, now);
    return id;
  });
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Fictional demo patients for the two demo doctors (no real patient data). */
export function seedDoctorDemos(store: DataStore, now = new Date()) {
  if (store.findByAccessCode('DEMO02')) return;
  const day = (n: number) => new Date(now.getTime() - n * 86400000);
  // Dr. Sercan Oktar: total knee arthroplasty, 2nd post-op week
  const tka = store.addPatient({ name: 'Demo Hasta (Fatma K.)', age: 68, surgeryType: 'tka', surgeryDate: iso(day(10)), affectedSide: 'right', diagnosis: 'Sağ total diz protezi', doctorId: 'dr-sercan', status: 'approved', accessCode: 'DEMO02', notes: 'Kurgusal demo hasta.' });
  const p1 = createDraft(store, tka.id, 'dr-sercan');
  setStatus(store, p1.id, 'approved');
  setStatus(store, p1.id, 'active');
  approveAdvance(store, p1.id, 1);
  const byEx = new Map(store.listAssignments(tka.id, true).map((a) => [a.exerciseId as ExerciseId, a]));
  for (let d = 9; d >= 1; d--) {
    if (d === 4) continue;
    const start = day(d);
    start.setHours(10, 0, 0, 0);
    const flex = 45 + (9 - d) * 6;
    const a = byEx.get('heel_slide');
    const seq = generateSequence({ exerciseId: 'heel_slide', side: 'right', reps: 5, peak: flex, peakJitter: 3, noise: 0.003, seed: d * 13, fps: 15, repSec: 4, rest: 4 + d * 0.6 });
    const an = new ExerciseAnalyzer({ exerciseId: 'heel_slide', side: 'right', targetAngle: d > 3 ? 60 : 90, targetReps: 5 });
    seq.frames.forEach((f) => an.process(f));
    const summary = { ...an.summary(), correctReps: 5 - (d % 3 === 0 ? 1 : 0), faultyReps: d % 3 === 0 ? 1 : 0, unreliableRatio: 0.05 };
    store.addSession({ patientId: tka.id, assignmentId: a?.id, exerciseId: 'heel_slide', startedAt: start.toISOString(), endedAt: new Date(start.getTime() + summary.durationSec * 1000).toISOString(), source: 'synthetic', painBefore: Math.max(2, 6 - Math.floor((9 - d) / 2)), painAfter: Math.max(1, 5 - Math.floor((9 - d) / 2)), summary });
  }
  store.addMessage({ patientId: tka.id, doctorId: 'dr-sercan', from: 'doctor', to: 'patient', text: 'Bugün egzersizlerinizi daha yavaş yapın. Ağrı artarsa durun.', createdAt: day(1).toISOString() });
  // pending request for Dr. Sercan
  store.addPatient({ name: 'Demo Talep (Mehmet A.)', age: 61, surgeryType: 'tka', surgeryDate: iso(day(3)), affectedSide: 'left', diagnosis: 'Sol total diz protezi', doctorId: 'dr-sercan', status: 'pending', accessCode: 'DEMO04' });
  // Dr. Demo: total hip arthroplasty (fictional)
  const tha = store.addPatient({ name: 'Demo Hasta (Kemal T.)', age: 72, surgeryType: 'tha', surgeryDate: iso(day(16)), affectedSide: 'left', diagnosis: 'Sol total kalça protezi', doctorId: 'dr-demo', status: 'approved', accessCode: 'DEMO03', notes: 'Kurgusal demo hasta.' });
  const p2 = createDraft(store, tha.id, 'dr-demo');
  setStatus(store, p2.id, 'approved');
  setStatus(store, p2.id, 'active');
  approveAdvance(store, p2.id, 1);
  store.addPatient({ name: 'Demo Talep (Zeynep S.)', age: 55, surgeryType: 'shoulder', surgeryDate: iso(day(5)), affectedSide: 'right', diagnosis: 'Sağ omuz cerrahisi', doctorId: 'dr-demo', status: 'pending', accessCode: 'DEMO05' });
  void editProgram;
}

function seedDemoInner(store: DataStore, now: Date): string {
  const surgery = new Date(now.getTime() - 24 * 86400000);
  const p = store.addPatient({
    name: 'Demo Hasta (Ayşe Y.)',
    birthYear: 1994,
    diagnosis: 'Sağ diz ön çapraz bağ rekonstrüksiyonu (hamstring greft)',
    surgeryDate: surgery.toISOString().slice(0, 10),
    affectedSide: 'right',
    acl: { surgeryDate: `${surgery.getFullYear()}-${String(surgery.getMonth() + 1).padStart(2, '0')}-${String(surgery.getDate()).padStart(2, '0')}`, graft: 'hamstring', meniscusRepair: false },
    notes: 'Sentetik verilerle oluşturulmuş örnek hasta.',
    accessCode: 'DEMO01',
  });

  // History of the last 3 weeks (before today's programme was generated)
  const tracked = (exerciseId: 'heel_slide' | 'straight_leg_raise', peak: number, target: number, seed: number, rest?: number) => {
    const seq = generateSequence({ exerciseId, side: 'right', reps: 6, peak, rest, peakJitter: 4, noise: 0.003, seed, repSec: 4, fps: 15 });
    const an = new ExerciseAnalyzer({ exerciseId, side: 'right', targetAngle: target, targetReps: 6 });
    seq.frames.forEach((f) => an.process(f));
    return an.summary();
  };
  for (let d = 21; d >= 1; d--) {
    if (d % 6 === 0) continue; // a few missed days
    const day = new Date(now.getTime() - d * 86400000);
    day.setHours(9, 30, 0, 0);
    const progress = (21 - d) / 20;
    const flex = 55 + 52 * progress;
    const extLag = 12 - 10 * progress;
    const pain = Math.max(1, Math.round(7 - 5 * progress));
    const items = [
      { id: 'heel_slide' as const, summary: tracked('heel_slide', flex, d > 7 ? 90 : 105, d * 3, extLag) },
      { id: 'straight_leg_raise' as const, summary: tracked('straight_leg_raise', 30 + 12 * progress, 40, d * 5 + 1) },
      { id: 'quad_set' as const, summary: guidedSummary(getExercise('quad_set'), 'right', 10, 10, 85) },
    ];
    items.forEach((it, i) => {
      const start = new Date(day.getTime() + i * 10 * 60000);
      store.addSession({
        patientId: p.id,
        exerciseId: it.id,
        startedAt: start.toISOString(),
        endedAt: new Date(start.getTime() + it.summary.durationSec * 1000).toISOString(),
        source: 'synthetic',
        painBefore: pain,
        painAfter: Math.max(0, pain - 1),
        summary: it.summary,
      });
    });
  }
  applyAclProgram(store, p.id, now);
  // link today's history to the generated assignments so adherence is meaningful
  const byExercise = new Map(store.listAssignments(p.id, true).map((a) => [a.exerciseId, a.id]));
  const snap = store.snapshot();
  store.merge({
    sessions: snap.sessions.filter((s) => s.patientId === p.id).map((s) => ({ ...s, assignmentId: byExercise.get(s.exerciseId) })),
  });
  // assignments were created "today": backdate them so the 7-day adherence covers the history
  for (const a of store.listAssignments(p.id, true)) {
    store.updateAssignment(a.id, { createdAt: new Date(now.getTime() - 6 * 86400000).toISOString() });
  }
  // the current-phase programme was followed on most of the last 6 days
  const already = new Set(store.listSessions(p.id).map((s) => `${s.assignmentId}|${s.startedAt.slice(0, 10)}`));
  const cache = new Map<string, ReturnType<typeof guidedSummary>>();
  for (let d = 6; d >= 1; d--) {
    if (d === 3) continue;
    const day = new Date(now.getTime() - d * 86400000);
    day.setHours(18, 0, 0, 0);
    store.listAssignments(p.id, true).forEach((a, i) => {
      const def = getExercise(a.exerciseId);
      for (let k = 0; k < a.timesPerDay; k++) {
        const start = new Date(day.getTime() + (i * 6 + k * 180) * 60000);
        if (already.has(`${a.id}|${start.toISOString().slice(0, 10)}`) && k === 0) continue;
        if ((d + i + k) % 7 === 0) continue; // occasional misses
        let summary;
        if (def.mode === 'guided') summary = guidedSummary(def, 'right', a.targetReps * a.sets, a.targetReps * a.sets, a.targetReps * a.sets * (def.guided!.holdSec + def.guided!.restSec));
        else if (cache.has(a.id) && d < 6) summary = cache.get(a.id)!;
        else {
          const target = a.targetAngle;
          const peak = def.direction === 'increase' ? def.restAngle + (target - def.restAngle) * (0.85 + 0.03 * (6 - d)) : target + 4;
          const seq = generateSequence({ exerciseId: a.exerciseId, side: 'right', reps: Math.min(a.targetReps, 5), fps: 15, peak, peakJitter: 3, noise: 0.003, seed: d * 31 + i * 7 + k, repSec: 3 + (def.holdSec ?? 0), holdSec: def.holdSec ?? 0.5 });
          const an = new ExerciseAnalyzer({ exerciseId: a.exerciseId, side: 'right', targetAngle: target, targetReps: Math.min(a.targetReps, 5) });
          seq.frames.forEach((f) => an.process(f));
          summary = an.summary();
          cache.set(a.id, summary);
        }
        store.addSession({
          patientId: p.id,
          assignmentId: a.id,
          exerciseId: a.exerciseId,
          startedAt: start.toISOString(),
          endedAt: new Date(start.getTime() + summary.durationSec * 1000).toISOString(),
          source: 'synthetic',
          painBefore: 2,
          painAfter: 1,
          summary,
        });
      }
    });
  }
  return p.id;
}
