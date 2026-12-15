import { store } from '../appStore';
import { go } from '../router';
import { ExerciseSession } from './ExerciseSession';

export function PatientExercise({ patientId, assignmentId }: { patientId: string; assignmentId: string }) {
  const a = store.getAssignment(assignmentId);
  if (!a || a.patientId !== patientId) {
    return <div className="card"><p>Egzersiz bulunamadı.</p><button onClick={() => go(`patient/${patientId}`)}>Geri</button></div>;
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
      onExit={() => go(`patient/${patientId}`)}
    />
  );
}
