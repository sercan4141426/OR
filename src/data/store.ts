/**
 * Data repository. The app talks only to the DataStore interface so the
 * LocalStorage implementation can later be replaced by a REST/Firebase backend
 * or a Capacitor SQLite plugin without touching the UI.
 */
import { emptySnapshot, type Assignment, type ClinicSettings, type DataSnapshot, type Message, type Patient, type RehabProgram, type SessionRecord } from './models';

export interface KeyValueBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export class MemoryBackend implements KeyValueBackend {
  private m = new Map<string, string>();
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
}

export function uid(prefix = ''): string {
  const rnd = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
  return prefix + rnd.replace(/-/g, '').slice(0, 12);
}

export function makeAccessCode(existing: Set<string>): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (;;) {
    let c = '';
    const rnd = new Uint32Array(6);
    if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(rnd);
    else for (let i = 0; i < 6; i++) rnd[i] = Math.floor(Math.random() * 2 ** 32);
    for (let i = 0; i < 6; i++) c += alphabet[rnd[i] % alphabet.length];
    if (!existing.has(c)) return c;
  }
}

type Listener = () => void;

export class DataStore {
  private data: DataSnapshot;
  private listeners = new Set<Listener>();

  constructor(private backend: KeyValueBackend, private key = 'orthorehab.v1') {
    this.data = this.load();
  }

  private load(): DataSnapshot {
    try {
      const raw = this.backend.getItem(this.key);
      if (!raw) return emptySnapshot();
      const parsed = JSON.parse(raw) as DataSnapshot;
      if (parsed.version !== 1) return emptySnapshot();
      return { ...emptySnapshot(), ...parsed };
    } catch {
      return emptySnapshot();
    }
  }

  private batching = 0;
  private dirty = false;

  private commit(): void {
    if (this.batching) {
      this.dirty = true;
      return;
    }
    this.backend.setItem(this.key, JSON.stringify(this.data));
    this.listeners.forEach((l) => l());
  }

  /** Runs several changes with a single write / notification. */
  batch<T>(fn: () => T): T {
    this.batching++;
    try {
      return fn();
    } finally {
      this.batching--;
      if (!this.batching && this.dirty) {
        this.dirty = false;
        this.commit();
      }
    }
  }

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  snapshot(): DataSnapshot {
    return this.data;
  }

  // Patients
  listPatients(): Patient[] {
    return [...this.data.patients].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  }
  getPatient(id: string): Patient | undefined {
    return this.data.patients.find((p) => p.id === id);
  }
  findByAccessCode(code: string): Patient | undefined {
    const c = code.trim().toUpperCase();
    return this.data.patients.find((p) => p.accessCode === c);
  }
  addPatient(p: Omit<Patient, 'id' | 'accessCode' | 'createdAt'> & Partial<Pick<Patient, 'id' | 'accessCode' | 'createdAt'>>): Patient {
    const codes = new Set(this.data.patients.map((x) => x.accessCode));
    const patient: Patient = {
      ...p,
      id: p.id ?? uid('p_'),
      accessCode: p.accessCode ?? makeAccessCode(codes),
      createdAt: p.createdAt ?? new Date().toISOString(),
    };
    this.data = { ...this.data, patients: [...this.data.patients, patient] };
    this.commit();
    return patient;
  }
  updatePatient(id: string, patch: Partial<Patient>): void {
    this.data = { ...this.data, patients: this.data.patients.map((p) => (p.id === id ? { ...p, ...patch, id } : p)) };
    this.commit();
  }
  deletePatient(id: string): void {
    this.data = {
      ...this.data,
      patients: this.data.patients.filter((p) => p.id !== id),
      assignments: this.data.assignments.filter((a) => a.patientId !== id),
      sessions: this.data.sessions.filter((s) => s.patientId !== id),
      // full deletion (KVKK): programmes and all messages/notifications about the patient too
      programs: (this.data.programs ?? []).filter((p) => p.patientId !== id),
      messages: (this.data.messages ?? []).filter((m) => m.patientId !== id),
    };
    this.commit();
  }

  // Assignments
  listAssignments(patientId: string, activeOnly = false): Assignment[] {
    return this.data.assignments.filter((a) => a.patientId === patientId && (!activeOnly || a.active));
  }
  getAssignment(id: string): Assignment | undefined {
    return this.data.assignments.find((a) => a.id === id);
  }
  addAssignment(a: Omit<Assignment, 'id' | 'createdAt'> & Partial<Pick<Assignment, 'id' | 'createdAt'>>): Assignment {
    const asg: Assignment = { ...a, id: a.id ?? uid('a_'), createdAt: a.createdAt ?? new Date().toISOString() };
    this.data = { ...this.data, assignments: [...this.data.assignments, asg] };
    this.commit();
    return asg;
  }
  updateAssignment(id: string, patch: Partial<Assignment>): void {
    this.data = { ...this.data, assignments: this.data.assignments.map((a) => (a.id === id ? { ...a, ...patch, id } : a)) };
    this.commit();
  }
  deleteAssignment(id: string): void {
    this.data = { ...this.data, assignments: this.data.assignments.filter((a) => a.id !== id) };
    this.commit();
  }

  // Sessions
  listSessions(patientId?: string): SessionRecord[] {
    return this.data.sessions
      .filter((s) => !patientId || s.patientId === patientId)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }
  addSession(s: Omit<SessionRecord, 'id'> & { id?: string }): SessionRecord {
    const rec: SessionRecord = { ...s, id: s.id ?? uid('s_') };
    this.data = { ...this.data, sessions: [...this.data.sessions, rec] };
    this.commit();
    return rec;
  }
  deleteSession(id: string): void {
    this.data = { ...this.data, sessions: this.data.sessions.filter((s) => s.id !== id) };
    this.commit();
  }

  // Programmes (v3)
  listPrograms(patientId?: string): RehabProgram[] {
    return (this.data.programs ?? []).filter((p) => !patientId || p.patientId === patientId).sort((a, b) => b.version - a.version || b.createdAt.localeCompare(a.createdAt));
  }
  getProgram(id: string): RehabProgram | undefined {
    return (this.data.programs ?? []).find((p) => p.id === id);
  }
  putProgram(p: RehabProgram): void {
    const list = this.data.programs ?? [];
    const exists = list.some((x) => x.id === p.id);
    this.data = { ...this.data, programs: exists ? list.map((x) => (x.id === p.id ? p : x)) : [...list, p] };
    this.commit();
  }

  // Messages (v3)
  listMessages(patientId: string, to?: Message['to']): Message[] {
    return (this.data.messages ?? []).filter((m) => m.patientId === patientId && (!to || m.to === to)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  listDoctorInbox(doctorId: string): Message[] {
    return (this.data.messages ?? []).filter((m) => m.doctorId === doctorId && m.to === 'doctor').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  addMessage(m: Omit<Message, 'id' | 'createdAt' | 'read'> & Partial<Pick<Message, 'createdAt' | 'read'>>): Message {
    const msg: Message = { ...m, id: uid('m_'), createdAt: m.createdAt ?? new Date().toISOString(), read: m.read ?? false };
    this.data = { ...this.data, messages: [...(this.data.messages ?? []), msg] };
    this.commit();
    return msg;
  }
  markRead(ids: string[]): void {
    const set = new Set(ids);
    this.data = { ...this.data, messages: (this.data.messages ?? []).map((m) => (set.has(m.id) ? { ...m, read: true } : m)) };
    this.commit();
  }

  // Settings
  settings(): ClinicSettings {
    return this.data.settings;
  }
  updateSettings(patch: Partial<ClinicSettings>): void {
    this.data = { ...this.data, settings: { ...this.data.settings, ...patch } };
    this.commit();
  }

  /** Merge external data (import). Existing ids are updated, new ones added. Returns counts. */
  merge(incoming: Partial<DataSnapshot>): { patients: number; assignments: number; sessions: number } {
    const mergeById = <T extends { id: string }>(cur: T[], inc: T[] | undefined): [T[], number] => {
      if (!inc?.length) return [cur, 0];
      const map = new Map(cur.map((x) => [x.id, x]));
      let n = 0;
      for (const x of inc) {
        if (!x || typeof x.id !== 'string') continue;
        if (!map.has(x.id)) n++;
        map.set(x.id, { ...map.get(x.id), ...x });
      }
      return [[...map.values()], n];
    };
    const [patients, np] = mergeById(this.data.patients, incoming.patients);
    const [assignments, na] = mergeById(this.data.assignments, incoming.assignments);
    const [sessions, ns] = mergeById(this.data.sessions, incoming.sessions);
    const [programs] = mergeById(this.data.programs ?? [], incoming.programs);
    const [messages] = mergeById(this.data.messages ?? [], incoming.messages);
    this.data = { ...this.data, patients, assignments, sessions, programs, messages };
    this.commit();
    return { patients: np, assignments: na, sessions: ns };
  }

  reset(): void {
    this.data = emptySnapshot();
    this.commit();
  }
}
