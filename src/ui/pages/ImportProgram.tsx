import { useMemo, useState } from 'react';
import { decodeProgram } from '../../data/transfer';
import { getExercise } from '../../core/exercises';
import { rememberPatient, store } from '../appStore';
import { go } from '../router';
import { sideLabel } from '../format';

export function ImportProgram({ code }: { code: string }) {
  const [done, setDone] = useState(false);
  const parsed = useMemo(() => {
    try {
      return { pkg: decodeProgram(code), error: null };
    } catch (e) {
      return { pkg: null, error: (e as Error).message };
    }
  }, [code]);

  if (!parsed.pkg) return <div className="card"><p className="error">{parsed.error}</p><button onClick={() => go('')}>Ana sayfa</button></div>;
  const { patient, assignments } = parsed.pkg;

  const accept = () => {
    const existingIds = new Set(store.listAssignments(patient.id).map((a) => a.id));
    store.merge({ patients: [patient], assignments });
    // deactivate assignments removed by the clinician
    for (const id of existingIds) if (!assignments.some((a) => a.id === id)) store.updateAssignment(id, { active: false });
    rememberPatient(patient.id);
    setDone(true);
    setTimeout(() => go(`patient/${patient.id}`), 600);
  };

  return (
    <div className="card stack">
      <h1>Egzersiz programınız</h1>
      <p><strong>{patient.name}</strong> · {patient.diagnosis}</p>
      <ul className="list">
        {assignments.filter((a) => a.active).map((a) => (
          <li key={a.id}>
            <strong>{getExercise(a.exerciseId).name}</strong>
            <div className="muted small">{sideLabel(a.side)} · günde {a.timesPerDay} kez · {a.sets}×{a.targetReps} · hedef {a.targetAngle}°</div>
          </li>
        ))}
      </ul>
      <button className="primary big" onClick={accept} disabled={done} data-testid="accept-program">{done ? 'Yüklendi ✓' : 'Programı bu cihaza yükle'}</button>
    </div>
  );
}
