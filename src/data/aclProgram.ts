import { currentPhase, evaluateMilestone, programForWeek, weekSinceSurgery, type MilestoneInput, type MilestoneStatus } from '../core/acl/protocol';
import { getExercise } from '../core/exercises';
import type { DataStore } from './store';
import type { Patient, SessionRecord } from './models';
import { adherence } from './analytics';

/**
 * Replaces the protocol-generated assignments of an ACL patient with the programme of the
 * current week. Manually added assignments (no `phase`) are kept untouched.
 */
export function applyAclProgram(store: DataStore, patientId: string, now = new Date()): { phase: number; added: number } {
  const p = store.getPatient(patientId);
  if (!p?.acl) throw new Error('Hasta ÖÇB bilgisi içermiyor');
  const week = weekSinceSurgery(p.acl, now);
  const phase = currentPhase(p.acl, now).id;
  const side = p.affectedSide === 'left' ? 'left' : 'right';
  for (const a of store.listAssignments(patientId)) {
    if (a.phase !== undefined && a.active) store.updateAssignment(a.id, { active: false });
  }
  const rx = programForWeek(p.acl, week);
  for (const r of rx) {
    const def = getExercise(r.exerciseId);
    store.addAssignment({
      patientId,
      exerciseId: r.exerciseId,
      side,
      targetAngle: r.targetAngle ?? def.defaultTarget,
      targetReps: r.targetReps,
      sets: r.sets,
      timesPerDay: r.timesPerDay,
      notes: r.notes,
      active: true,
      phase,
      createdAt: now.toISOString(),
    });
  }
  return { phase, added: rx.length };
}

/** Phase of the currently active protocol assignments (null if none). */
export function activeProgramPhase(store: DataStore, patientId: string): number | null {
  const a = store.listAssignments(patientId, true).find((x) => x.phase !== undefined);
  return a?.phase ?? null;
}

export function milestoneInput(sessions: SessionRecord[], patient: Patient, store: DataStore): MilestoneInput {
  const flexSessions = sessions.filter((s) => s.exerciseId === 'heel_slide' || s.exerciseId === 'knee_flexion_standing');
  const flexes = flexSessions.map((s) => s.summary.bestAngle).filter((x): x is number => x !== null);
  // extension deficit: knee angle with the leg straight (rest of heel slides, top of seated extension)
  const ext: number[] = [];
  for (const s of sessions) {
    if (s.exerciseId === 'heel_slide' && s.summary.minAngle !== undefined && s.summary.minAngle !== null) ext.push(s.summary.minAngle);
    if (s.exerciseId === 'knee_extension_seated' && s.summary.bestAngle !== null && s.summary.targetAngle <= 15) ext.push(s.summary.bestAngle);
  }
  const recentExt = ext.slice(0, 3);
  const slr = sessions.filter((s) => s.exerciseId === 'straight_leg_raise' && s.summary.repCount > 0).slice(0, 3);
  const pain = sessions.find((s) => s.painAfter !== undefined || s.painBefore !== undefined);
  return {
    bestFlexion: flexes.length ? Math.max(...flexes) : null,
    extensionDeficit: recentExt.length ? Math.min(...recentExt) : null,
    slrSessions: slr.length,
    slrLagSessions: slr.filter((s) => (s.summary.formIssueCounts.knee_lag ?? 0) > s.summary.repCount / 2).length,
    lastPain: pain ? (pain.painAfter ?? pain.painBefore ?? null) : null,
    adherence: adherence(sessions, store.listAssignments(patient.id)),
  };
}

export interface AclStatus {
  week: number;
  day: number;
  phase: ReturnType<typeof currentPhase>;
  milestones: MilestoneStatus[];
  /** True when the active programme was generated for an earlier phase. */
  programOutdated: boolean;
}

export function aclStatus(store: DataStore, patient: Patient, now = new Date()): AclStatus | null {
  if (!patient.acl) return null;
  const sessions = store.listSessions(patient.id);
  const week = weekSinceSurgery(patient.acl, now);
  const phase = currentPhase(patient.acl, now);
  const input = milestoneInput(sessions, patient, store);
  const active = activeProgramPhase(store, patient.id);
  return {
    week,
    day: Math.floor(week * 7),
    phase,
    milestones: phase.criteria.map((id) => evaluateMilestone(id, input)),
    programOutdated: active !== null && active !== phase.id,
  };
}
