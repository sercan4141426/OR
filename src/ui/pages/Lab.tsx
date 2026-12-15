import { useState } from 'react';
import { EXERCISE_LIST, getExercise, type ExerciseId } from '../../core/exercises';
import type { Side } from '../../core/types';
import { ExerciseSession } from './ExerciseSession';
import { go } from '../router';

export function Lab({ exerciseId }: { exerciseId?: string }) {
  const [side, setSide] = useState<Side>('right');
  const [target, setTarget] = useState<number | null>(null);
  if (exerciseId) {
    const def = getExercise(exerciseId);
    return (
      <ExerciseSession
        exerciseId={def.id}
        side={side}
        targetAngle={target ?? def.defaultTarget}
        targetReps={5}
        onExit={() => go('lab')}
      />
    );
  }
  return (
    <div className="stack">
      <div className="card">
        <h1>Analiz laboratuvarı</h1>
        <p className="muted">Egzersizi seçin. Kamera yoksa "Sentetik demo" kaynağı, gerçekçi gürültülü anatomik noktalar üretir.</p>
        <div className="grid grid-2">
          <div className="field">
            <label>Taraf</label>
            <select value={side} onChange={(e) => setSide(e.target.value as Side)}>
              <option value="right">Sağ</option>
              <option value="left">Sol</option>
            </select>
          </div>
          <div className="field">
            <label>Hedef açı (boş = varsayılan)</label>
            <input type="number" inputMode="numeric" value={target ?? ''} onChange={(e) => setTarget(e.target.value ? Number(e.target.value) : null)} />
          </div>
        </div>
      </div>
      <div className="grid grid-2">
        {EXERCISE_LIST.map((d) => (
          <button key={d.id} className="role-card" onClick={() => go(`lab/${d.id as ExerciseId}`)} data-testid={`lab-${d.id}`}>
            <span className="badge">{d.region}</span>
            <h3 style={{ marginTop: 8 }}>{d.name}</h3>
            <p className="muted small">{d.description}</p>
            <p className="small">Hedef {d.defaultTarget}° · Normal {d.normalRange[0]}–{d.normalRange[1]}° · {d.view === 'front' ? 'Önden' : 'Yandan'} çekim</p>
          </button>
        ))}
      </div>
    </div>
  );
}
