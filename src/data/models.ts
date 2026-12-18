import type { ExerciseId } from '../core/exercises';
import type { SessionSummary } from '../core/analyzer';
import type { SideSetting } from '../core/types';
import type { AclInfo } from '../core/acl/protocol';

export type SurgeryType = 'acl' | 'tka' | 'tha' | 'shoulder' | 'other';

export const SURGERY_LABELS: Record<SurgeryType, string> = {
  acl: 'Ön çapraz bağ rekonstrüksiyonu',
  tka: 'Total diz protezi',
  tha: 'Total kalça protezi',
  shoulder: 'Omuz cerrahisi',
  other: 'Diğer ortopedik cerrahi',
};

export interface Doctor {
  id: string;
  name: string;
  specialty: string;
  focus: string;
  initials: string;
  color: string;
  /** Fictional / demo profile. */
  demo: boolean;
}

export type PatientStatus = 'pending' | 'approved' | 'rejected';

export interface Patient {
  id: string;
  name: string;
  birthYear?: number;
  diagnosis: string;
  surgeryDate?: string;
  affectedSide: SideSetting;
  notes?: string;
  /** ACL reconstruction details (present for ÖÇB patients). */
  acl?: AclInfo;
  /** Treating doctor (v3). */
  doctorId?: string;
  /** Registration request state; programmes start only after approval. */
  status?: PatientStatus;
  age?: number;
  surgeryType?: SurgeryType;
  /** Short code the patient can use to open their profile. */
  accessCode: string;
  createdAt: string;
}

export interface Assignment {
  id: string;
  patientId: string;
  exerciseId: ExerciseId;
  side: SideSetting;
  targetAngle: number;
  targetReps: number;
  sets: number;
  timesPerDay: number;
  notes?: string;
  active: boolean;
  createdAt: string;
  /** Protocol phase that generated this assignment (absent = added manually). */
  phase?: number;
  /** Doctor-approved programme this assignment comes from (v3). */
  programId?: string;
  programVersion?: number;
  week?: number;
  /** Safety limit set by the doctor, independent from the target (deg). */
  maxAngle?: number;
  minAngle?: number;
  holdSec?: number;
  durationSec?: number;
}

export type ProgramStatus = 'draft' | 'pending_approval' | 'approved' | 'active' | 'paused' | 'completed';

export const PROGRAM_STATUS_LABELS: Record<ProgramStatus, string> = {
  draft: 'Taslak',
  pending_approval: 'Doktor onayı bekliyor',
  approved: 'Onaylandı',
  active: 'Aktif',
  paused: 'Duraklatıldı',
  completed: 'Tamamlandı',
};

export interface ProgramExercise {
  exerciseId: ExerciseId;
  reps: number;
  sets: number;
  timesPerDay: number;
  /** Target angle for camera-tracked exercises. */
  targetAngle?: number;
  /** Safety limit (independent of the target). */
  maxAngle?: number;
  minAngle?: number;
  holdSec?: number;
  durationSec?: number;
  notes?: string;
}

export interface WeekPlan {
  /** Post-operative week (1 = first week after surgery). */
  week: number;
  targetFlexion?: [number, number];
  targetExtension?: number;
  targetAbduction?: number;
  /** Allowed range of motion (safety). */
  romMin?: number;
  romMax?: number;
  exercises: ProgramExercise[];
  weightBearing: string;
  allowed: string;
  forbidden: string;
  doctorNotes: string;
  nextCriteria: string;
  /** Doctor approved moving on to the next planned week. */
  advanceApproved: boolean;
}

export interface RehabProgram {
  id: string;
  /** Stable id shared by all versions of the same programme. */
  lineageId: string;
  version: number;
  patientId: string;
  doctorId: string;
  title: string;
  surgeryType: SurgeryType;
  status: ProgramStatus;
  weeks: WeekPlan[];
  createdAt: string;
  updatedAt: string;
  approvedAt?: string;
  activatedAt?: string;
  /** Demo template values: not a clinical recommendation. */
  demo: boolean;
  changeNote?: string;
}

export interface Message {
  id: string;
  patientId: string;
  doctorId: string;
  /** doctor = written by the doctor; system = automatic notification (program updates etc.). */
  from: 'doctor' | 'system';
  text: string;
  createdAt: string;
  read: boolean;
  /** Who should see it. */
  to: 'patient' | 'doctor';
  /** Patient-reported symptom alert raised by the assistant's safety flow. */
  alert?: 'emergency' | 'red_flag' | 'pain';
}

export interface SessionRecord {
  id: string;
  patientId: string;
  assignmentId?: string;
  exerciseId: ExerciseId;
  startedAt: string;
  endedAt: string;
  source: 'camera' | 'synthetic';
  painBefore?: number;
  painAfter?: number;
  patientNote?: string;
  summary: SessionSummary;
}

export interface ClinicSettings {
  doctorPinHash?: string;
  /** Logged-in demo doctor on this device (v3). */
  currentDoctorId?: string;
  clinicName?: string;
}

export interface DataSnapshot {
  version: 1;
  patients: Patient[];
  assignments: Assignment[];
  sessions: SessionRecord[];
  settings: ClinicSettings;
  programs?: RehabProgram[];
  messages?: Message[];
}

export function emptySnapshot(): DataSnapshot {
  return { version: 1, patients: [], assignments: [], sessions: [], settings: {}, programs: [], messages: [] };
}
