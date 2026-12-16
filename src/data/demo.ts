import { ExerciseAnalyzer } from '../core/analyzer';
import { generateSequence } from '../core/synthetic';
import { getExercise } from '../core/exercises';
import { guidedSummary } from '../core/guided';
import type { DataStore } from './store';
import { applyAclProgram } from './aclProgram';

/** Seeds a demo ACL-reconstruction patient (3.5 weeks post-op) with synthetic session history. */
export function seedDemo(store: DataStore, now = new Date()): string {
  return store.batch(() => seedDemoInner(store, now));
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
