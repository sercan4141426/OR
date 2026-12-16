import { REGIONS, type RegionId } from '../../core/regions';

interface Props {
  selected: RegionId | null;
  onSelect: (r: RegionId | null) => void;
  counts: Partial<Record<RegionId, number>>;
  /** Operated side (marker on the knee). */
  side?: 'left' | 'right';
}

type Shape = { region: RegionId | null; d?: string; rect?: [number, number, number, number, number]; circle?: [number, number, number] };

// Simple stylised body (viewBox 0 0 120 270), drawn as front view; mirrored legs are symmetric.

function figure(view: 'front' | 'back'): Shape[] {
  const base: Shape[] = [
    { region: null, circle: [60, 22, 15] },
    { region: null, rect: [53, 35, 14, 10, 3] },
    { region: null, rect: [32, 44, 56, 46, 14] }, // chest / upper back
    { region: null, rect: [18, 48, 13, 62, 6] }, // arms
    { region: null, rect: [89, 48, 13, 62, 6] },
    { region: null, rect: [16, 108, 14, 14, 6] }, // hands
    { region: null, rect: [90, 108, 14, 14, 6] },
  ];
  if (view === 'front') {
    return [
      ...base,
      { region: 'core', rect: [36, 86, 48, 32, 8] },
      { region: 'kalca', rect: [34, 114, 52, 16, 7] },
      { region: 'diz', rect: [35, 128, 23, 52, 10] }, // thighs (quadriceps)
      { region: 'diz', rect: [62, 128, 23, 52, 10] },
      { region: 'diz', circle: [46.5, 186, 9] }, // knees
      { region: 'diz', circle: [73.5, 186, 9] },
      { region: null, rect: [38, 194, 17, 50, 8] }, // shins
      { region: null, rect: [65, 194, 17, 50, 8] },
      { region: 'baldir', rect: [36, 240, 21, 14, 6] }, // ankles/feet
      { region: 'baldir', rect: [63, 240, 21, 14, 6] },
    ];
  }
  return [
    ...base,
    { region: 'core', rect: [36, 86, 48, 26, 8] }, // lower back
    { region: 'kalca', rect: [34, 108, 52, 26, 10] }, // gluteals
    { region: 'hamstring', rect: [35, 132, 23, 50, 10] },
    { region: 'hamstring', rect: [62, 132, 23, 50, 10] },
    { region: null, circle: [46.5, 186, 8] },
    { region: null, circle: [73.5, 186, 8] },
    { region: 'baldir', rect: [37, 194, 19, 44, 9] }, // calves
    { region: 'baldir', rect: [64, 194, 19, 44, 9] },
    { region: 'baldir', rect: [37, 238, 19, 16, 6] },
    { region: 'baldir', rect: [64, 238, 19, 16, 6] },
  ];
}

function Figure({ view, selected, onSelect, counts, side }: Props & { view: 'front' | 'back' }) {
  // front view: subject's right leg is on the viewer's left; back view: on the viewer's right
  const markerX = (view === 'front') === (side === 'right') ? 46.5 : 73.5;
  return (
    <svg viewBox="0 0 120 270" className="bodymap-fig" role="group" aria-label={view === 'front' ? 'Vücut önden' : 'Vücut arkadan'}>
      {figure(view).map((s, i) => {
        const r = s.region;
        const active = r && (selected === null || selected === r);
        const has = r && (counts[r] ?? 0) > 0;
        const fill = !r ? 'var(--body)' : selected === r ? REGIONS[r].color : has ? `color-mix(in srgb, ${REGIONS[r].color} ${active ? 38 : 18}%, var(--body))` : 'var(--body)';
        const common = {
          fill,
          stroke: r && selected === r ? REGIONS[r].color : 'var(--body-line)',
          strokeWidth: 1,
          style: { cursor: r ? 'pointer' : 'default' },
          onClick: r ? () => onSelect(selected === r ? null : r) : undefined,
          'data-region': r ?? undefined,
        };
        if (s.circle) return <circle key={i} cx={s.circle[0]} cy={s.circle[1]} r={s.circle[2]} {...common} />;
        if (s.rect && s.rect[0] >= 0) return <rect key={i} x={s.rect[0]} y={s.rect[1]} width={s.rect[2]} height={s.rect[3]} rx={s.rect[4]} {...common} />;
        return null;
      })}
      {side && (
        <g pointerEvents="none">
          <circle cx={markerX} cy={186} r={12} fill="none" stroke="var(--bad)" strokeWidth={2} strokeDasharray="3 2" />
        </g>
      )}
      <text x={60} y={267} textAnchor="middle" fontSize={10} fill="var(--text-2)">{view === 'front' ? 'Ön' : 'Arka'}</text>
    </svg>
  );
}

/** Tappable front/back body map; selecting a region filters the exercise list. */
export function BodyMap(p: Props) {
  return (
    <div className="bodymap">
      <div className="bodymap-figs">
        <Figure {...p} view="front" />
        <Figure {...p} view="back" />
      </div>
      {p.side && <p className="small muted" style={{ textAlign: 'center', margin: '2px 0 0' }}>Kesikli daire: ameliyatlı diz ({p.side === 'right' ? 'sağ' : 'sol'})</p>}
    </div>
  );
}

export function RegionChips({ regions, selected, onSelect, counts }: { regions: RegionId[]; selected: RegionId | null; onSelect: (r: RegionId | null) => void; counts: Partial<Record<RegionId, number>> }) {
  return (
    <div className="chips" role="tablist" aria-label="Anatomik bölgeler">
      <button className={`chip ${selected === null ? 'on' : ''}`} onClick={() => onSelect(null)}>Tümü</button>
      {regions.map((r) => (
        <button
          key={r}
          className={`chip ${selected === r ? 'on' : ''}`}
          style={{ ['--c' as string]: REGIONS[r].color }}
          onClick={() => onSelect(selected === r ? null : r)}
          disabled={!counts[r]}
          data-testid={`chip-${r}`}
        >
          <span className="dot" />
          {REGIONS[r].label}
          {counts[r] ? <span className="n">{counts[r]}</span> : null}
        </button>
      ))}
    </div>
  );
}

export function RegionLabel({ region }: { region: RegionId }) {
  return (
    <span className="region-label" style={{ ['--c' as string]: REGIONS[region].color }}>
      <span className="dot" />
      {REGIONS[region].label}
    </span>
  );
}
