import { describe, expect, it } from 'vitest';
import { DataStore, MemoryBackend } from '../../src/data/store';
import { activeProgram, approveAdvance, calendarWeek, createDraft, editProgram, effectiveWeek, patientsOf, registerPatient, setPatientDecision, setStatus, syncAssignments } from '../../src/data/programs';
import { templateWeeks } from '../../src/core/programs/templates';
import { seedDemo } from '../../src/data/demo';
import { targetVsActual, weeklyRows } from '../../src/data/compare';

const iso = (daysAgo: number) => {
  const d = new Date(Date.now() - daysAgo * 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
function newPatient(s: DataStore, daysAgo = 9, doctorId = 'dr-sercan') {
  return registerPatient(s, { name: 'Test Hasta', age: 65, surgeryType: 'tka', surgeryDate: iso(daysAgo), side: 'right', doctorId });
}

describe('registration and doctor approval', () => {
  it('creates a pending request visible only to the chosen doctor', () => {
    const s = new DataStore(new MemoryBackend());
    const p = newPatient(s);
    expect(p.status).toBe('pending');
    expect(patientsOf(s, 'dr-sercan', 'pending').map((x) => x.id)).toContain(p.id);
    expect(patientsOf(s, 'dr-demo').map((x) => x.id)).not.toContain(p.id);
    expect(s.listDoctorInbox('dr-sercan')[0].text).toMatch(/Yeni hasta talebi/);
    expect(s.listDoctorInbox('dr-demo')).toHaveLength(0);
  });
  it('does not start a programme before the patient is approved', () => {
    const s = new DataStore(new MemoryBackend());
    const p = newPatient(s);
    const prog = createDraft(s, p.id, 'dr-sercan');
    setStatus(s, prog.id, 'approved');
    expect(() => setStatus(s, prog.id, 'active')).toThrow(/onaylanmadan/);
    expect(s.listAssignments(p.id, true)).toHaveLength(0);
    setPatientDecision(s, p.id, 'approved');
    setStatus(s, prog.id, 'active');
    expect(s.listAssignments(p.id, true).length).toBeGreaterThan(0);
  });
  it('rejects requests', () => {
    const s = new DataStore(new MemoryBackend());
    const p = newPatient(s);
    setPatientDecision(s, p.id, 'rejected');
    expect(s.getPatient(p.id)!.status).toBe('rejected');
    expect(s.listMessages(p.id, 'patient')[0].text).toMatch(/kabul edilmedi/);
  });
});

describe('programme states and versions', () => {
  it('needs doctor approval before activation', () => {
    const s = new DataStore(new MemoryBackend());
    const p = newPatient(s);
    setPatientDecision(s, p.id, 'approved');
    const prog = createDraft(s, p.id, 'dr-sercan');
    expect(prog.status).toBe('pending_approval');
    expect(prog.demo).toBe(true);
    expect(() => setStatus(s, prog.id, 'active')).toThrow(/onayı/);
  });
  it('TKA demo template has weekly flexion targets 60/90/100/110 and independent safety limits', () => {
    const w = templateWeeks('tka');
    expect(w.map((x) => x.targetFlexion![1])).toEqual([60, 90, 100, 110]);
    expect(w.every((x) => x.romMax! > x.targetFlexion![1])).toBe(true);
  });
  it('editing an active programme creates a new version; the patient gets it after approval', () => {
    const s = new DataStore(new MemoryBackend());
    const p = newPatient(s, 2);
    setPatientDecision(s, p.id, 'approved');
    const v1 = createDraft(s, p.id, 'dr-sercan');
    setStatus(s, v1.id, 'approved');
    setStatus(s, v1.id, 'active');
    const heel = () => s.listAssignments(p.id, true).find((a) => a.exerciseId === 'heel_slide')!;
    expect(heel().targetAngle).toBe(60);
    const weeks = v1.weeks.map((w) => (w.week === 1 ? { ...w, exercises: w.exercises.map((e) => (e.exerciseId === 'heel_slide' ? { ...e, targetAngle: 55, maxAngle: 65 } : e)) } : w));
    const v2 = editProgram(s, v1.id, weeks, 'Hedef 55° olarak güncellendi');
    expect(v2.version).toBe(2);
    expect(v2.status).toBe('draft');
    expect(s.getProgram(v1.id)!.status).toBe('active');
    expect(heel().targetAngle).toBe(60); // unchanged until the new version is approved and activated
    setStatus(s, v2.id, 'approved');
    setStatus(s, v2.id, 'active');
    expect(s.getProgram(v1.id)!.status).toBe('completed');
    expect(heel().targetAngle).toBe(55);
    expect(heel().maxAngle).toBe(65);
    expect(s.listMessages(p.id, 'patient').some((m) => /sürüm 2/.test(m.text))).toBe(true);
  });
  it('week progression needs the calendar AND the doctor approval', () => {
    const s = new DataStore(new MemoryBackend());
    const p = newPatient(s, 16); // calendar week 3
    setPatientDecision(s, p.id, 'approved');
    const prog = createDraft(s, p.id, 'dr-sercan');
    setStatus(s, prog.id, 'approved');
    setStatus(s, prog.id, 'active');
    expect(calendarWeek(p.surgeryDate)).toBe(3);
    let e = effectiveWeek(activeProgram(s, p.id)!, p.surgeryDate);
    expect(e.plan.week).toBe(1);
    expect(e.waitingApproval).toBe(true);
    approveAdvance(s, prog.id, 1);
    e = effectiveWeek(activeProgram(s, p.id)!, p.surgeryDate);
    expect(e.plan.week).toBe(2);
    approveAdvance(s, prog.id, 2);
    expect(effectiveWeek(activeProgram(s, p.id)!, p.surgeryDate).plan.week).toBe(3);
    syncAssignments(s, p.id);
    expect(s.listAssignments(p.id, true).every((a) => a.week === 3)).toBe(true);
  });
});

describe('demo data and doctor isolation', () => {
  it('two demo doctors have separate patients, programmes and notifications', () => {
    const s = new DataStore(new MemoryBackend());
    seedDemo(s);
    const a = patientsOf(s, 'dr-sercan').map((p) => p.id);
    const b = patientsOf(s, 'dr-demo').map((p) => p.id);
    expect(a.length).toBeGreaterThanOrEqual(3);
    expect(b.length).toBeGreaterThanOrEqual(2);
    expect(a.filter((x) => b.includes(x))).toHaveLength(0);
    expect(s.listDoctorInbox('dr-demo').every((m) => b.includes(m.patientId))).toBe(true);
    for (const id of b) for (const pr of s.listPrograms(id)) expect(pr.doctorId).toBe('dr-demo');
  });
  it('target vs measured: missing days are gaps, never zero', () => {
    const s = new DataStore(new MemoryBackend());
    seedDemo(s);
    const p = s.findByAccessCode('DEMO02')!;
    const pts = targetVsActual(p, activeProgram(s, p.id), s.listSessions(p.id));
    expect(pts.some((x) => x.measured === null)).toBe(true);
    expect(pts.every((x) => x.measured === null || x.measured > 0)).toBe(true);
    expect(pts.find((x) => x.day === 3)!.target).toBe(60);
    expect(pts.find((x) => x.day === 8)!.target).toBe(90);
    const rows = weeklyRows(p, activeProgram(s, p.id), s.listSessions(p.id));
    expect(rows[0].best).not.toBeNull();
  });
});

import { templateWeeks as tw } from '../../src/core/programs/templates';
describe('clinical review fixes (TASLAK – doktor onayı gerekir)', () => {
  it('K1: meniscus repair keeps heel-slide limit ≤ 90° in weeks 1–6', () => {
    const weeks = tw('acl', { surgeryDate: '2026-12-01', graft: 'hamstring', meniscusRepair: true });
    for (const w of weeks.filter((x) => x.week <= 6)) {
      const hs = w.exercises.find((e) => e.exerciseId === 'heel_slide');
      if (hs) expect(hs.maxAngle).toBeLessThanOrEqual(90);
      expect(w.romMax).toBeLessThanOrEqual(90);
    }
  });
  it('K2: open-chain knee extension 90→45 is enforced as a limit where prescribed', () => {
    const weeks = tw('acl', { surgeryDate: '2026-12-01', graft: 'hamstring', meniscusRepair: false });
    const ke = weeks.flatMap((w) => w.exercises).filter((e) => e.exerciseId === 'knee_extension_seated' && (e.targetAngle ?? 0) >= 45);
    expect(ke.length).toBeGreaterThan(0);
    ke.forEach((e) => expect(e.minAngle).toBe(45));
  });
  it('K3: shoulder template has no active shoulder elevation in weeks 1–4', () => {
    for (const w of tw('shoulder')) expect(w.exercises.some((e) => /shoulder_/.test(e.exerciseId))).toBe(false);
  });
  it('K5: "other" surgery gets no knee template', () => {
    for (const w of tw('other')) expect(w.exercises).toHaveLength(0);
  });
});
