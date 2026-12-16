/**
 * Accuracy benchmark of the motion analysis engine on synthetic anatomical landmarks.
 * Run: npx vite-node scripts/evaluate.ts  (invoked by `npm run report`)
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { ExerciseAnalyzer } from '../src/core/analyzer';
import { TRACKED_EXERCISES as EXERCISE_LIST, type ExerciseId, type FormIssueId } from '../src/core/exercises';
import { generateSequence, type Compensation } from '../src/core/synthetic';
import type { AngleSource } from '../src/core/types';

const NOISES = [0, 0.002, 0.004, 0.008];
const SOURCES: AngleSource[] = ['image2d', 'world3d'];
const SEEDS = [1, 2, 3, 4, 5];

interface Row { exercise: ExerciseId; source: AngleSource; noise: number; repAcc: number; peakMae: number; frameMae: number; runs: number }
const rows: Row[] = [];

for (const def of EXERCISE_LIST) {
  for (const source of SOURCES) {
    for (const noise of NOISES) {
      let correct = 0, peakErr = 0, peakN = 0, frameErr = 0, frameN = 0;
      for (const seed of SEEDS) {
        const reps = 8;
        const seq = generateSequence({ exerciseId: def.id, reps, noise, peakJitter: 8, seed, side: seed % 2 ? 'left' : 'right' });
        const an = new ExerciseAnalyzer({ exerciseId: def.id, side: seed % 2 ? 'left' : 'right', angleSource: source });
        seq.frames.forEach((f, i) => {
          const r = an.process(f);
          if (r.angle !== null && i > 10) { frameErr += Math.abs(r.angle - seq.trueAngles[i]); frameN++; }
        });
        const s = an.summary();
        if (s.repCount === reps) correct++;
        s.reps.forEach((r, i) => { if (i < reps) { peakErr += Math.abs(r.peakAngle - seq.truePeaks[i]); peakN++; } });
      }
      rows.push({ exercise: def.id, source, noise, repAcc: correct / SEEDS.length, peakMae: peakErr / Math.max(1, peakN), frameMae: frameErr / Math.max(1, frameN), runs: SEEDS.length });
    }
  }
}

// Compensation detection: sensitivity (fault present) and specificity (clean movement)
const COMP: { exercise: ExerciseId; issue: FormIssueId; comp: Compensation }[] = [
  { exercise: 'shoulder_abduction', issue: 'trunk_lean', comp: { trunkLateral: 22 } },
  { exercise: 'shoulder_abduction', issue: 'shoulder_hike', comp: { shoulderHike: 0.09 } },
  { exercise: 'shoulder_flexion', issue: 'elbow_bent', comp: { elbowBend: 55 } },
  { exercise: 'elbow_flexion', issue: 'upper_arm_swing', comp: { upperArmSwing: 55 } },
  { exercise: 'mini_squat', issue: 'asymmetry', comp: { asymmetry: 25 } },
  { exercise: 'hip_abduction_standing', issue: 'trunk_lean', comp: { trunkLateral: 22 } },
  { exercise: 'knee_flexion_standing', issue: 'trunk_forward_lean', comp: { trunkForward: 60 } },
  { exercise: 'straight_leg_raise', issue: 'knee_lag', comp: { kneeLag: 25 } },
  { exercise: 'heel_raise', issue: 'knee_lag', comp: { kneeLag: 40 } },
];
const compRows = COMP.map(({ exercise, issue, comp }) => {
  let tp = 0, fn = 0, fp = 0, tn = 0;
  for (const seed of SEEDS) {
    for (const faulty of [true, false]) {
      const seq = generateSequence({ exerciseId: exercise, reps: 6, noise: 0.004, seed, compensation: faulty ? comp : undefined });
      const an = new ExerciseAnalyzer({ exerciseId: exercise, side: 'left' });
      seq.frames.forEach((f) => an.process(f));
      const flagged = an.summary().reps.filter((r) => r.formIssues.includes(issue)).length;
      const total = an.summary().repCount;
      if (faulty) { tp += flagged; fn += total - flagged; } else { fp += flagged; tn += total - flagged; }
    }
  }
  return { exercise, issue, sensitivity: tp / Math.max(1, tp + fn), specificity: tn / Math.max(1, tn + fp) };
});

mkdirSync('test-results', { recursive: true });
writeFileSync('test-results/evaluation.json', JSON.stringify({ date: new Date().toISOString(), rows, compRows }, null, 2));
console.log('evaluation written: ' + rows.length + ' configurations');
