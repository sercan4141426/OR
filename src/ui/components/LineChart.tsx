import { useMemo, useRef, useState } from 'react';

export interface ChartPoint {
  x: number;
  y: number;
  label: string;
}

interface Props {
  title: string;
  points: ChartPoint[];
  unit?: string;
  /** Optional horizontal reference line (e.g. prescribed target). */
  reference?: { value: number; label: string };
  yDomain?: [number, number];
  height?: number;
  xTickFormat?: (x: number) => string;
  emptyText?: string;
}

/** Single-series line chart with crosshair tooltip and an accessible table view. */
export function LineChart({ title, points, unit = '', reference, yDomain, height = 200, xTickFormat, emptyText = 'Henüz veri yok' }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const ref = useRef<SVGSVGElement>(null);
  const W = 600;
  const H = height;
  const m = { l: 40, r: 14, t: 12, b: 26 };

  const geo = useMemo(() => {
    if (!points.length) return null;
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y).concat(reference ? [reference.value] : []);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs) === x0 ? x0 + 1 : Math.max(...xs);
    let [y0, y1] = yDomain ?? [Math.min(...ys), Math.max(...ys)];
    let step = (y1 - y0) / 4;
    if (!yDomain) {
      const pad = Math.max(2, (y1 - y0) * 0.1);
      const raw = (y1 - y0 + 2 * pad) / 4;
      const mag = 10 ** Math.floor(Math.log10(raw));
      step = [1, 2, 2.5, 5, 10].map((f) => f * mag).find((v) => v >= raw)!;
      y0 = Math.floor((y0 - pad) / step) * step;
      y1 = y0 + step * Math.max(4, Math.ceil((y1 + pad - y0) / step));
    }
    const sx = (x: number) => m.l + ((x - x0) / (x1 - x0)) * (W - m.l - m.r);
    const sy = (y: number) => H - m.b - ((y - y0) / (y1 - y0 || 1)) * (H - m.t - m.b);
    const yTicks: number[] = [];
    for (let v = y0; v <= y1 + 1e-9; v += step) yTicks.push(v);
    const xTickIdx = points.length <= 6 ? points.map((_, i) => i) : [0, Math.floor(points.length / 3), Math.floor((2 * points.length) / 3), points.length - 1];
    return { sx, sy, yTicks, xTickIdx };
  }, [points, reference, yDomain, H]);

  if (!geo) {
    return (
      <div className="chart">
        <h3>{title}</h3>
        <p className="muted small">{emptyText}</p>
      </div>
    );
  }
  const { sx, sy, yTicks, xTickIdx } = geo;
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join('');
  const last = points[points.length - 1];

  const onMove = (e: React.PointerEvent) => {
    const svg = ref.current;
    if (!svg) return;
    const r = svg.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(sx(p.x) - x) < Math.abs(sx(points[best].x) - x)) best = i;
    });
    setHover(best);
  };
  const hp = hover !== null ? points[hover] : null;

  return (
    <div className="chart">
      <div className="chart-head">
        <h3>{title}</h3>
        <button className="linkish" onClick={() => setTable(!table)}>{table ? 'Grafik' : 'Tablo'}</button>
      </div>
      {table ? (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Zaman</th><th>Değer</th></tr></thead>
            <tbody>
              {points.map((p, i) => (
                <tr key={i}><td>{p.label}</td><td>{Math.round(p.y * 10) / 10}{unit}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ position: 'relative' }}>
          <svg ref={ref} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)} style={{ touchAction: 'pan-y' }}>
            {yTicks.map((t) => (
              <g key={t}>
                <line x1={m.l} x2={W - m.r} y1={sy(t)} y2={sy(t)} stroke="var(--grid)" strokeWidth={1} />
                <text x={m.l - 6} y={sy(t) + 4} textAnchor="end" fontSize={11} fill="var(--text-2)">{Math.round(t)}{unit}</text>
              </g>
            ))}
            {xTickIdx.map((i) => (
              <text key={i} x={sx(points[i].x)} y={H - 6} textAnchor="middle" fontSize={11} fill="var(--text-2)">
                {xTickFormat ? xTickFormat(points[i].x) : points[i].label}
              </text>
            ))}
            {reference && (
              <g>
                <line x1={m.l} x2={W - m.r} y1={sy(reference.value)} y2={sy(reference.value)} stroke="var(--text-2)" strokeDasharray="5 4" strokeWidth={1.2} />
                <text x={m.l + 4} y={sy(reference.value) - 5} textAnchor="start" fontSize={11} fill="var(--text-2)">{reference.label}</text>
              </g>
            )}
            <path d={path} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {points.length <= 40 && points.map((p, i) => <circle key={i} cx={sx(p.x)} cy={sy(p.y)} r={4} fill="var(--series-1)" stroke="var(--surface)" strokeWidth={2} />)}
            <text x={sx(last.x) - 6} y={sy(last.y) - 9} textAnchor="end" fontSize={12} fontWeight={600} fill="var(--text)">{Math.round(last.y)}{unit}</text>
            {hp && (
              <g>
                <line x1={sx(hp.x)} x2={sx(hp.x)} y1={m.t} y2={H - m.b} stroke="var(--text-2)" strokeWidth={1} />
                <circle cx={sx(hp.x)} cy={sy(hp.y)} r={5} fill="var(--series-1)" stroke="var(--surface)" strokeWidth={2} />
              </g>
            )}
          </svg>
          {hp && (
            <div className="tip" style={{ left: `${(sx(hp.x) / W) * 100}%`, top: `${(sy(hp.y) / H) * 100}%` }}>
              <strong>{Math.round(hp.y * 10) / 10}{unit}</strong> · {hp.label}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
