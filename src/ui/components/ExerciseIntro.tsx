import { useEffect, useRef, useState } from 'react';
import { isGuided, type ExerciseDef } from '../../core/exercises';
import type { Side } from '../../core/types';
import { narrate } from '../../platform/voice';
import { ExercisePreview } from './ExercisePreview';
import { RegionLabel } from './BodyMap';

export function narrationFor(def: ExerciseDef, targetAngle?: number): string[] {
  const lines = [`${def.name}.`, def.description, ...def.instructions];
  if (!isGuided(def) && targetAngle !== undefined) lines.push(`Hedef açınız ${targetAngle} derece. Kamera, açınızı ve tekrarlarınızı ölçecek.`);
  if (isGuided(def)) lines.push(`Her tekrarda ${def.guided!.holdSec} saniye boyunca sizi sesli olarak yönlendireceğim.`);
  return lines;
}

/** Exercise header with animated demonstration and voice narration ("Sesli anlatım"). */
export function ExerciseIntro({ def, side, targetAngle, autoNarrate = false }: { def: ExerciseDef; side: Side; targetAngle?: number; autoNarrate?: boolean }) {
  const [line, setLine] = useState(-1);
  const cancel = useRef<(() => void) | null>(null);
  const lines = narrationFor(def, targetAngle);
  const play = () => {
    cancel.current?.();
    cancel.current = narrate(lines, setLine);
  };
  useEffect(() => {
    if (autoNarrate) play();
    return () => cancel.current?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [def.id]);
  const playing = line >= 0;
  return (
    <div className="card">
      <RegionLabel region={def.region} />
      <h1 style={{ marginTop: 6 }}>{def.name}</h1>
      <ExercisePreview def={def} side={side} target={targetAngle} height={210} />
      <div className="row between" style={{ margin: '10px 0 4px' }}>
        <h2 style={{ margin: 0 }}>Nasıl yapılır?</h2>
        <button onClick={() => (playing ? cancel.current?.() : play())} data-testid="narrate">{playing ? '⏹ Durdur' : '🔊 Sesli anlat'}</button>
      </div>
      <p className={`narr-line muted ${line === 1 ? 'on' : ''}`}>{def.description}</p>
      <ol style={{ paddingLeft: 20, margin: 0 }}>
        {def.instructions.map((s, i) => (
          <li key={s} className={`narr-line ${line === i + 2 ? 'on' : ''}`}>{s}</li>
        ))}
      </ol>
    </div>
  );
}
