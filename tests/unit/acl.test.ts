import { describe, expect, it } from 'vitest';
import { currentPhase, evaluateMilestone, phaseForWeek, precautions, programForWeek, weekSinceSurgery, type AclInfo } from '../../src/core/acl/protocol';
import { buildGuidedPlan, guidedSummary, planDurationSec } from '../../src/core/guided';
import { getExercise, ACL_EXERCISES } from '../../src/core/exercises';
import { DataStore, MemoryBackend } from '../../src/data/store';
import { aclStatus, applyAclProgram } from '../../src/data/aclProgram';
import { seedDemo } from '../../src/data/demo';

const base: AclInfo = { surgeryDate: '2026-11-01', graft: 'patellar', meniscusRepair: false };

describe('ACL protocol', () => {
  it('maps weeks to phases', () => {
    expect(phaseForWeek(0).id).toBe(1);
    expect(phaseForWeek(1.9).id).toBe(1);
    expect(phaseForWeek(2).id).toBe(2);
    expect(phaseForWeek(8).id).toBe(3);
    expect(phaseForWeek(16).id).toBe(4);
    expect(phaseForWeek(40).id).toBe(5);
    expect(phaseForWeek(500).id).toBe(5);
  });
  it('computes weeks since surgery from local dates', () => {
    expect(weekSinceSurgery(base, new Date(2026, 10, 15, 23, 0))).toBe(2);
    expect(currentPhase(base, new Date(2026, 10, 8)).id).toBe(1);
  });
  it('only prescribes ACL library exercises', () => {
    const ids = new Set(ACL_EXERCISES.map((d) => d.id));
    for (const w of [0, 1, 3, 5, 7, 10, 14, 30]) for (const r of programForWeek(base, w)) expect(ids.has(r.exerciseId)).toBe(true);
  });
  it('caps flexion and delays squats after meniscus repair', () => {
    const rx = programForWeek({ ...base, meniscusRepair: true }, 4);
    expect(rx.find((r) => r.exerciseId === 'heel_slide')!.targetAngle).toBe(90);
    expect(rx.some((r) => r.exerciseId === 'mini_squat')).toBe(false);
    expect(programForWeek(base, 4).find((r) => r.exerciseId === 'heel_slide')!.targetAngle).toBe(120);
    expect(precautions({ ...base, meniscusRepair: true }, 3).join(' ')).toMatch(/Menisküs/);
  });
  it('delays hamstring curls for hamstring grafts', () => {
    expect(programForWeek({ ...base, graft: 'hamstring' }, 3).some((r) => r.exerciseId === 'knee_flexion_standing')).toBe(false);
    expect(programForWeek({ ...base, graft: 'hamstring' }, 5).some((r) => r.exerciseId === 'knee_flexion_standing')).toBe(true);
    expect(precautions({ ...base, graft: 'hamstring' }, 3).join(' ')).toMatch(/Hamstring grefti/);
  });
  it('restricts open chain extension to 90-45 degrees before week 12', () => {
    for (const w of [4, 6, 10]) {
      const r = programForWeek(base, w).find((x) => x.exerciseId === 'knee_extension_seated');
      if (r) expect(r.targetAngle).toBeGreaterThanOrEqual(45);
    }
    expect(programForWeek(base, 1).some((r) => r.exerciseId === 'knee_extension_seated')).toBe(false);
  });
  it('evaluates milestones', () => {
    const m = { bestFlexion: 95, extensionDeficit: 3, slrSessions: 2, slrLagSessions: 0, lastPain: 2, adherence: 0.9 };
    expect(evaluateMilestone('flex_90', m).met).toBe(true);
    expect(evaluateMilestone('flex_120', m).met).toBe(false);
    expect(evaluateMilestone('ext_full', m).met).toBe(true);
    expect(evaluateMilestone('ext_full', { ...m, extensionDeficit: 12 }).met).toBe(false);
    expect(evaluateMilestone('flex_90', { ...m, bestFlexion: null }).met).toBeNull();
  });
});

describe('ACL program in the data store', () => {
  it('generates, refreshes and keeps manual assignments', () => {
    const s = new DataStore(new MemoryBackend());
    const p = s.addPatient({ name: 'A', diagnosis: 'ÖÇB', affectedSide: 'left', acl: { ...base, surgeryDate: '2026-12-01' } });
    s.addAssignment({ patientId: p.id, exerciseId: 'heel_raise', side: 'left', targetAngle: 30, targetReps: 5, sets: 1, timesPerDay: 1, active: true });
    const r1 = applyAclProgram(s, p.id, new Date(2026, 11, 5));
    expect(r1.phase).toBe(1);
    expect(s.listAssignments(p.id, true)).toHaveLength(r1.added + 1);
    expect(aclStatus(s, s.getPatient(p.id)!, new Date(2026, 11, 20))!.programOutdated).toBe(true);
    const r2 = applyAclProgram(s, p.id, new Date(2026, 11, 20));
    expect(r2.phase).toBe(2);
    const active = s.listAssignments(p.id, true);
    expect(active.filter((a) => a.phase === 1)).toHaveLength(0);
    expect(active.some((a) => a.phase === undefined)).toBe(true);
    expect(active.every((a) => a.side === 'left')).toBe(true);
  });
  it('demo patient shows progress towards milestones', () => {
    const s = new DataStore(new MemoryBackend());
    const id = seedDemo(s);
    const st = aclStatus(s, s.getPatient(id)!)!;
    expect(st.phase.id).toBe(2);
    const flex = st.milestones.find((m) => m.id === 'flex_120')!;
    expect(flex.progress).toBeGreaterThan(0.7);
    const ext = st.milestones.find((m) => m.id === 'ext_full')!;
    expect(ext.met).toBe(true);
  });
});

describe('guided exercises', () => {
  it('builds a voice plan with holds, rests and set breaks', () => {
    const plan = buildGuidedPlan(getExercise('quad_set'), 3, 2, 20);
    expect(plan.filter((s) => s.kind === 'hold')).toHaveLength(6);
    expect(plan.filter((s) => s.kind === 'set_rest')).toHaveLength(1);
    expect(plan[plan.length - 1].kind).toBe('done');
    expect(plan[1].say).toContain('Sıkın');
    expect(planDurationSec(plan)).toBe(5 + 6 * 5 + 4 * 3 + 20);
    expect(() => buildGuidedPlan(getExercise('heel_slide'), 3, 1)).toThrow();
  });
  it('produces a summary compatible with tracked sessions', () => {
    const s = guidedSummary(getExercise('quad_set'), 'right', 8, 10, 70);
    expect(s.mode).toBe('guided');
    expect(s.qualityScore).toBe(80);
    expect(s.bestAngle).toBeNull();
  });
});
