import type { ExerciseId } from '../core/exercises';
import type { SessionSummary } from '../core/analyzer';
import type { SideSetting } from '../core/types';
import type { AclInfo } from '../core/acl/protocol';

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
  clinicName?: string;
}

export interface DataSnapshot {
  version: 1;
  patients: Patient[];
  assignments: Assignment[];
  sessions: SessionRecord[];
  settings: ClinicSettings;
}

export function emptySnapshot(): DataSnapshot {
  return { version: 1, patients: [], assignments: [], sessions: [], settings: {} };
}
