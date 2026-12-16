import type { ReactNode } from 'react';
import { isGuided, type ExerciseDef } from '../../core/exercises';
import type { Side } from '../../core/types';
import { ExercisePreview } from './ExercisePreview';
import { RegionLabel } from './BodyMap';

/** Library / programme card: mannequin thumbnail, anatomical region, mode tags. */
export function ExerciseCard({ def, side = 'right', target, children, onOpen, testId }: { def: ExerciseDef; side?: Side; target?: number; children?: ReactNode; onOpen?: () => void; testId?: string }) {
  return (
    <div className="card ex-card" data-testid={testId}>
      <div className="thumb" onClick={onOpen} style={{ cursor: onOpen ? 'pointer' : 'default' }}>
        <ExercisePreview def={def} side={side} target={target} height={92} animate={false} />
      </div>
      <div style={{ minWidth: 0 }}>
        <RegionLabel region={def.region} />
        <h3>{def.name}</h3>
        <div className="tags">
          <span className="badge">🔊 Sesli anlatım</span>
          {isGuided(def) ? <span className="badge">⏱ Sesli zamanlayıcı</span> : <span className="badge good">📷 Kamera ile açı ölçümü</span>}
        </div>
        {children}
      </div>
    </div>
  );
}
