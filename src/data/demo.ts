import { ExerciseAnalyzer } from '../core/analyzer';
import { generateSequence } from '../core/synthetic';
import { getExercise } from '../core/exercises';
import { guidedSummary } from '../core/guided';
import type { DataStore } from './store';
import { applyAclProgram } from './aclProgram';

/** Seeds a demo ACL-reconstruction patient (3.5 weeks post-op) with synthetic session history. */
export function seedDemo(store: DataStore, now = new Date()): string {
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
    const seq = generateSequence({ exerciseId, side: 'right', reps: 10, peak, rest, peakJitter: 4, noise: 0.003, seed, repSec: 4 });
    const an = new ExerciseAnalyzer({ exerciseId, side: 'right', targetAngle: target, targetReps: 10 });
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
  return p.id;
}
