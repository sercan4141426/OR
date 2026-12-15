import { describe, expect, it } from 'vitest';
import { DataStore, MemoryBackend } from '../../src/data/store';
import { decodeProgram, encodeProgram, makeResults, parseImport } from '../../src/data/transfer';
import { adherence, romTrend, sessionsToCsv } from '../../src/data/analytics';
import { seedDemo } from '../../src/data/demo';

describe('DataStore', () => {
  it('persists patients, assignments and sessions', () => {
    const be = new MemoryBackend();
    const s = new DataStore(be);
    const p = s.addPatient({ name: 'Ali Veli', diagnosis: 'ACL rekonstrüksiyonu', affectedSide: 'left' });
    expect(p.accessCode).toMatch(/^[A-Z2-9]{6}$/);
    s.addAssignment({ patientId: p.id, exerciseId: 'knee_flexion_standing', side: 'left', targetAngle: 90, targetReps: 10, sets: 1, timesPerDay: 2, active: true });
    const s2 = new DataStore(be);
    expect(s2.listPatients()).toHaveLength(1);
    expect(s2.listAssignments(p.id)).toHaveLength(1);
    expect(s2.findByAccessCode(p.accessCode.toLowerCase())?.id).toBe(p.id);
    s2.deletePatient(p.id);
    expect(s2.listAssignments(p.id)).toHaveLength(0);
  });

  it('notifies subscribers', () => {
    const s = new DataStore(new MemoryBackend());
    let n = 0;
    s.subscribe(() => n++);
    s.addPatient({ name: 'X', diagnosis: '', affectedSide: 'left' });
    expect(n).toBe(1);
  });

  it('seeds demo data with realistic progression', () => {
    const s = new DataStore(new MemoryBackend());
    const id = seedDemo(s);
    const sessions = s.listSessions(id);
    expect(sessions.length).toBeGreaterThan(15);
    const trend = romTrend(sessions, 'knee_flexion_standing');
    expect(trend[trend.length - 1].value).toBeGreaterThan(trend[0].value + 20);
    const adh = adherence(sessions, s.listAssignments(id));
    expect(adh).not.toBeNull();
    expect(adh!).toBeGreaterThan(0);
    expect(adh!).toBeLessThan(1);
    const csv = sessionsToCsv(sessions, () => 'Demo');
    expect(csv.split('\n')).toHaveLength(sessions.length + 1);
  });
});

describe('transfer', () => {
  it('round-trips program links including Turkish characters', () => {
    const s = new DataStore(new MemoryBackend());
    const p = s.addPatient({ name: 'Şükrü Öztürk', diagnosis: 'Omuz donukluğu – ğüşiöç', affectedSide: 'right' });
    const a = s.addAssignment({ patientId: p.id, exerciseId: 'shoulder_abduction', side: 'right', targetAngle: 120, targetReps: 8, sets: 2, timesPerDay: 2, active: true });
    const pkg = decodeProgram(encodeProgram(p, [a]));
    expect(pkg.patient.name).toBe('Şükrü Öztürk');
    expect(pkg.assignments[0].targetAngle).toBe(120);
    expect(() => decodeProgram('bozuk')).toThrow();
  });

  it('imports results into a clinician store', () => {
    const phone = new DataStore(new MemoryBackend());
    const id = seedDemo(phone);
    const pkg = makeResults(phone.getPatient(id)!, phone.listSessions(id));
    const clinic = new DataStore(new MemoryBackend());
    const res = clinic.merge(parseImport(JSON.stringify(pkg)));
    expect(res.patients).toBe(1);
    expect(res.sessions).toBe(phone.listSessions(id).length);
    // importing twice does not duplicate
    expect(clinic.merge(parseImport(JSON.stringify(pkg))).sessions).toBe(0);
    expect(() => parseImport('{"a":1}')).toThrow();
  });
});
