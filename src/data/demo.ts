import { ExerciseAnalyzer } from '../core/analyzer';
import { generateSequence } from '../core/synthetic';
import type { DataStore } from './store';

/** Seeds a demo patient with a program and two weeks of synthetic session history. */
export function seedDemo(store: DataStore, now = new Date()): string {
  const p = store.addPatient({
    name: 'Demo Hasta (Ayşe Y.)',
    birthYear: 1968,
    diagnosis: 'Sağ total diz artroplastisi (TKA) sonrası rehabilitasyon',
    surgeryDate: new Date(now.getTime() - 28 * 86400000).toISOString().slice(0, 10),
    affectedSide: 'right',
    notes: 'Sentetik verilerle oluşturulmuş örnek hasta.',
    accessCode: 'DEMO01',
  });
  const created = new Date(now.getTime() - 14 * 86400000).toISOString();
  const a1 = store.addAssignment({ patientId: p.id, exerciseId: 'knee_flexion_standing', side: 'right', targetAngle: 100, targetReps: 10, sets: 2, timesPerDay: 2, active: true, createdAt: created });
  const a2 = store.addAssignment({ patientId: p.id, exerciseId: 'knee_extension_seated', side: 'right', targetAngle: 5, targetReps: 10, sets: 2, timesPerDay: 1, active: true, createdAt: created });
  store.addAssignment({ patientId: p.id, exerciseId: 'mini_squat', side: 'right', targetAngle: 45, targetReps: 8, sets: 1, timesPerDay: 1, active: true, createdAt: created });

  for (let d = 13; d >= 1; d--) {
    if (d % 5 === 0) continue; // a few missed days
    const day = new Date(now.getTime() - d * 86400000);
    day.setHours(9, 30, 0, 0);
    const progress = (13 - d) / 12;
    const flex = 62 + 33 * progress;
    const ext = 18 - 12 * progress;
    for (const [asg, peak] of [[a1, flex], [a2, ext]] as const) {
      const seq = generateSequence({ exerciseId: asg.exerciseId, side: 'right', reps: asg.targetReps, peak, peakJitter: 4, noise: 0.003, seed: d * 7 + peak });
      const an = new ExerciseAnalyzer({ exerciseId: asg.exerciseId, side: 'right', targetAngle: asg.targetAngle, targetReps: asg.targetReps });
      seq.frames.forEach((f) => an.process(f));
      const summary = an.summary();
      const start = new Date(day.getTime() + (asg === a2 ? 15 * 60000 : 0));
      store.addSession({
        patientId: p.id,
        assignmentId: asg.id,
        exerciseId: asg.exerciseId,
        startedAt: start.toISOString(),
        endedAt: new Date(start.getTime() + summary.durationSec * 1000).toISOString(),
        source: 'synthetic',
        painBefore: Math.max(0, Math.round(6 - 4 * progress)),
        painAfter: Math.max(0, Math.round(5 - 3.5 * progress)),
        summary,
      });
    }
  }
  return p.id;
}
