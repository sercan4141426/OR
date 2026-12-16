import { getExercise, isGuided } from '../../core/exercises';
import { store } from '../appStore';
import { go } from '../router';
import { SessionV2 as ExerciseSession } from '../session/SessionV2';
import { GuidedSession } from './GuidedSession';

export function PatientExercise({ patientId, assignmentId }: { patientId: string; assignmentId: string }) {
  const a = store.getAssignment(assignmentId);
  if (!a || a.patientId !== patientId) {
    return <div className="card"><p>Egzersiz bulunamadı.</p><button onClick={() => go(`patient/${patientId}`)}>Geri</button></div>;
  }
  const back = () => go(`patient/${patientId}`);
  if (isGuided(getExercise(a.exerciseId))) {
    return <GuidedSession exerciseId={a.exerciseId} side={a.side} targetReps={a.targetReps} sets={a.sets} patientId={patientId} assignmentId={a.id} onExit={back} />;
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
      onExit={back}
    />
  );
}
