/**
 * Serverless data exchange between the clinician panel and the patient's phone.
 * - Clinician -> patient: a compact "program link" (patient + assignments) in the URL hash.
 * - Patient -> clinician: a JSON results file (sessions) shared via Web Share / download.
 */
import type { Assignment, DataSnapshot, Patient, SessionRecord } from './models';

export interface ProgramPackage {
  kind: 'orthorehab-program';
  v: 1;
  patient: Patient;
  assignments: Assignment[];
}

export interface ResultsPackage {
  kind: 'orthorehab-results';
  v: 1;
  exportedAt: string;
  patient: Patient;
  sessions: SessionRecord[];
}

function toBase64Url(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): string {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function encodeProgram(patient: Patient, assignments: Assignment[]): string {
  const pkg: ProgramPackage = { kind: 'orthorehab-program', v: 1, patient, assignments };
  return toBase64Url(JSON.stringify(pkg));
}

export function decodeProgram(code: string): ProgramPackage {
  const pkg = JSON.parse(fromBase64Url(code)) as ProgramPackage;
  if (pkg?.kind !== 'orthorehab-program' || !pkg.patient?.id || !Array.isArray(pkg.assignments)) {
    throw new Error('Geçersiz program bağlantısı');
  }
  return pkg;
}

export function programLink(baseUrl: string, patient: Patient, assignments: Assignment[]): string {
  const base = baseUrl.split('#')[0];
  return `${base}#/import/${encodeProgram(patient, assignments)}`;
}

export function makeResults(patient: Patient, sessions: SessionRecord[]): ResultsPackage {
  return { kind: 'orthorehab-results', v: 1, exportedAt: new Date().toISOString(), patient, sessions };
}

/** Parses any supported import file: results package, program package or full backup. */
export function parseImport(text: string): Partial<DataSnapshot> {
  const obj = JSON.parse(text);
  if (obj?.kind === 'orthorehab-results') {
    return { patients: [obj.patient], sessions: obj.sessions };
  }
  if (obj?.kind === 'orthorehab-program') {
    return { patients: [obj.patient], assignments: obj.assignments };
  }
  if (obj?.version === 1 && Array.isArray(obj.patients)) {
    return { patients: obj.patients, assignments: obj.assignments ?? [], sessions: obj.sessions ?? [] };
  }
  throw new Error('Tanınmayan dosya biçimi');
}
