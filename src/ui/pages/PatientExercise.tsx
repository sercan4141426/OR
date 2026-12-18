import { getExercise, isGuided } from '../../core/exercises';
import { store } from '../appStore';
import { go } from '../router';
import { SessionV3 as ExerciseSession } from '../session/SessionV3';
import { activeProgram, effectiveWeek } from '../../data/programs';
import { SURGERY_LABELS } from '../../data/models';
import { GuidedSession } from './GuidedSession';

export function PatientExercise({ patientId, assignmentId }: { patientId: string; assignmentId: string }) {
  const a = store.getAssignment(assignmentId);
  if (!a || a.patientId !== patientId) {
    return <div className="card"><p>Egzersiz bulunamadı.</p><button onClick={() => go(`patient/${patientId}`)}>Geri</button></div>;
  }
  const back = () => go(`patient/${patientId}`);
  // today's exercises in programme order, for "sonraki / önceki egzersiz"
  const list = store.listAssignments(patientId);
  const i = list.findIndex((x) => x.id === a.id);
  const onNext = i >= 0 && i < list.length - 1 ? () => go(`patient/${patientId}/exercise/${list[i + 1].id}`) : undefined;
  const onPrev = i > 0 ? () => go(`patient/${patientId}/exercise/${list[i - 1].id}`) : undefined;
  const patient = store.getPatient(patientId);
  const prog = activeProgram(store, patientId);
  const plan = prog && a.programId === prog.id && patient ? effectiveWeek(prog, patient.surgeryDate).plan : null;
  if (isGuided(getExercise(a.exerciseId))) {
    return <GuidedSession exerciseId={a.exerciseId} side={a.side} targetReps={a.targetReps} sets={a.sets} patientId={patientId} assignmentId={a.id} holdSec={a.durationSec ?? a.holdSec} onExit={back} />;
  }
  return (
    <ExerciseSession
      exerciseId={a.exerciseId}
      side={a.side}
      targetAngle={a.targetAngle}
      targetReps={a.targetReps}
      sets={a.sets}
      patientId={patientId}
      assignmentId={a.id}
      maxAngle={a.maxAngle}
      holdSec={a.holdSec}
      minAngle={a.minAngle}
      week={a.week}
      surgeryLabel={patient?.surgeryType ? SURGERY_LABELS[patient.surgeryType] : undefined}
      doctorNote={[a.notes, plan?.doctorNotes && !plan.doctorNotes.startsWith('DEMO') ? plan.doctorNotes : ''].filter(Boolean).join(' ') || undefined}
      onExit={back}
      onNext={onNext}
      onPrev={onPrev}
      key={a.id}
    />
  );
}
