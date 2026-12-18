import { describe, expect, it } from 'vitest';
import { validateWeeks } from '../../src/core/programs/validate';
import { DataStore, MemoryBackend } from '../../src/data/store';
import { registerPatient, reportSymptom, setPatientDecision } from '../../src/data/programs';
import type { WeekPlan } from '../../src/data/models';

const wk = (ex: WeekPlan['exercises'][number]): WeekPlan => ({ week: 2, exercises: [ex], weightBearing: '', allowed: '', forbidden: '', doctorNotes: '', nextCriteria: '', advanceApproved: false });

describe('programme validation', () => {
  it('blocks a target above the safety limit', () => {
    const i = validateWeeks([wk({ exerciseId: 'heel_slide', reps: 10, sets: 2, timesPerDay: 1, targetAngle: 110, maxAngle: 100 })], 'tka');
    expect(i.some((x) => x.level === 'error' && /güvenlik sınırını/.test(x.text))).toBe(true);
  });
  it('blocks inverted limits and zero reps', () => {
    const i = validateWeeks([wk({ exerciseId: 'heel_slide', reps: 0, sets: 2, timesPerDay: 1, minAngle: 50, maxAngle: 40 })], 'tka');
    expect(i.filter((x) => x.level === 'error')).toHaveLength(2);
  });
  it('warns (does not block) early active shoulder elevation', () => {
    const i = validateWeeks([wk({ exerciseId: 'shoulder_flexion', reps: 8, sets: 2, timesPerDay: 1, targetAngle: 60, maxAngle: 80 })], 'shoulder');
    expect(i.some((x) => x.level === 'warning' && /rotator cuff/.test(x.text))).toBe(true);
    expect(i.some((x) => x.level === 'error')).toBe(false);
  });
  it('a consistent programme has no errors', () => {
    expect(validateWeeks([wk({ exerciseId: 'heel_slide', reps: 10, sets: 2, timesPerDay: 1, targetAngle: 90, maxAngle: 100 })], 'tka').filter((x) => x.level === 'error')).toHaveLength(0);
  });
});

describe('symptom alerts and deletion', () => {
  const setup = () => {
    const s = new DataStore(new MemoryBackend());
    const p = registerPatient(s, { name: 'Test Hasta', age: 60, surgeryType: 'tka', surgeryDate: '2026-12-01', side: 'right', doctorId: 'dr-sercan' });
    setPatientDecision(s, p.id, 'approved');
    return { s, p };
  };
  it('red flag reaches only the treating doctor, highlighted', () => {
    const { s, p } = setup();
    reportSymptom(s, p.id, 'red_flag', 'baldır ağrısı / şişliği', 'baldırım şişti');
    const inbox = s.listDoctorInbox('dr-sercan').filter((m) => m.alert);
    expect(inbox).toHaveLength(1);
    expect(inbox[0].text).toMatch(/baldırım şişti/);
    expect(s.listDoctorInbox('dr-demo').filter((m) => m.alert)).toHaveLength(0);
  });
  it('deleting a patient removes programmes and messages too', () => {
    const { s, p } = setup();
    reportSymptom(s, p.id, 'pain', 'ağrı 8/10', 'ağrım 8');
    s.deletePatient(p.id);
    expect(s.listDoctorInbox('dr-sercan').some((m) => m.patientId === p.id)).toBe(false);
    expect(s.listPrograms(p.id)).toHaveLength(0);
  });
});

import { buildGuidedPlan } from '../../src/core/guided';
import { getExercise, EXERCISE_LIST } from '../../src/core/exercises';
describe('doctor-prescribed hold reaches the exercise (physio review gap 1)', () => {
  it('guided plan uses the doctor hold instead of the default', () => {
    const def = EXERCISE_LIST.find((d) => d.guided)!;
    const plan = buildGuidedPlan(getExercise(def.id), 2, 1, 30, 300);
    expect(plan.filter((s) => s.kind === 'hold').every((s) => s.durationSec === 300)).toBe(true);
  });
});
