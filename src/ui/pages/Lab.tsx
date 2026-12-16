import { useState } from 'react';
import { ACL_EXERCISES, getExercise, isGuided } from '../../core/exercises';
import { ACL_REGIONS, REGIONS, type RegionId } from '../../core/regions';
import type { Side } from '../../core/types';
import { SessionV2 as ExerciseSession } from '../session/SessionV2';
import { GuidedSession } from './GuidedSession';
import { go } from '../router';
import { BodyMap, RegionChips } from '../components/BodyMap';
import { ExerciseCard } from '../components/ExerciseCard';

/** ACL exercise library grouped by anatomical region; every exercise can be tried in demo mode. */
export function Lab({ exerciseId }: { exerciseId?: string }) {
  const [side, setSide] = useState<Side>('right');
  const [region, setRegion] = useState<RegionId | null>(null);
  if (exerciseId) {
    const def = getExercise(exerciseId);
    return isGuided(def) ? (
      <GuidedSession exerciseId={def.id} side={side} targetReps={3} onExit={() => go('library')} />
    ) : (
      <ExerciseSession exerciseId={def.id} side={side} targetAngle={def.defaultTarget} targetReps={5} onExit={() => go('library')} />
    );
  }
  const counts: Partial<Record<RegionId, number>> = {};
  ACL_EXERCISES.forEach((d) => (counts[d.region] = (counts[d.region] ?? 0) + 1));
  const list = ACL_EXERCISES.filter((d) => !region || d.region === region);
  return (
    <div className="stack">
      <div className="card">
        <h1>ÖÇB egzersiz kütüphanesi</h1>
        <p className="muted">Ön çapraz bağ ameliyatı sonrası egzersizler, anatomik bölgelere göre. Bir bölgeye dokunarak listeyi daraltın; her egzersizi kayıt olmadan deneyebilirsiniz.</p>
        <BodyMap selected={region} onSelect={setRegion} counts={counts} side={side} />
        <RegionChips regions={ACL_REGIONS} selected={region} onSelect={setRegion} counts={counts} />
        <div className="field" style={{ marginTop: 10, maxWidth: 220 }}>
          <label htmlFor="lab-side">Ameliyatlı taraf</label>
          <select id="lab-side" value={side} onChange={(e) => setSide(e.target.value as Side)}>
            <option value="right">Sağ</option>
            <option value="left">Sol</option>
          </select>
        </div>
      </div>
      {region && <p className="muted small">{REGIONS[region].description}</p>}
      {list.map((d) => (
        <ExerciseCard key={d.id} def={d} side={side} onOpen={() => go(`library/${d.id}`)} testId={`lab-${d.id}`}>
          <p className="small muted" style={{ margin: '4px 0 8px' }}>{d.description}</p>
          <button onClick={() => go(`library/${d.id}`)}>Dene</button>
        </ExerciseCard>
      ))}
    </div>
  );
}
