import { useMemo, useRef, useState } from 'react';
import type { DayPoint } from '../../data/compare';

/**
 * Two series: doctor's weekly target (dashed step, series 2) and measured best ROM per day
 * (series 1). Days without a measurement are gaps, never zero. Crosshair tooltip + table view.
 */
export function TargetVsActualChart({ points, title, unit = '°' }: { points: DayPoint[]; title: string; unit?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const ref = useRef<SVGSVGElement>(null);
  const W = 640;
  const H = 240;
  const m = { l: 40, r: 70, t: 14, b: 28 };
  const geo = useMemo(() => {
    const ys = points.flatMap((p) => [p.target, p.measured]).filter((v): v is number => v !== null);
    if (!ys.length) return null;
    const step = 20;
    const y0 = Math.max(0, Math.floor((Math.min(...ys) - 10) / step) * step);
    const y1 = Math.ceil((Math.max(...ys) + 10) / step) * step;
    const x1 = Math.max(1, points.length - 1);
    const sx = (d: number) => m.l + (d / x1) * (W - m.l - m.r);
    const sy = (v: number) => H - m.b - ((v - y0) / (y1 - y0)) * (H - m.t - m.b);
    const ticks: number[] = [];
    for (let v = y0; v <= y1; v += step) ticks.push(v);
    return { sx, sy, ticks };
  }, [points]);
  if (!geo) return <div><h3>{title}</h3><p className="muted small">Henüz ölçüm yok.</p></div>;
  const { sx, sy, ticks } = geo;
  // target as a step path
  let tp = '';
  points.forEach((p, i) => {
    if (p.target === null) return;
    const prev = points[i - 1];
    if (!prev || prev.target === null) tp += `M${sx(p.day)},${sy(p.target)}`;
    else tp += `L${sx(p.day)},${sy(prev.target)}L${sx(p.day)},${sy(p.target)}`;
  });
  if (points.length) {
    const lastT = [...points].reverse().find((p) => p.target !== null);
    if (lastT) tp += `L${sx(points[points.length - 1].day)},${sy(lastT.target!)}`;
  }
  // measured: segments only across consecutive measured days (gaps stay gaps)
  const segs: string[] = [];
  let cur = '';
  points.forEach((p, i) => {
    if (p.measured === null) {
      if (cur) segs.push(cur);
      cur = '';
      return;
    }
    cur += `${cur ? 'L' : 'M'}${sx(p.day)},${sy(p.measured)}`;
    if (i === points.length - 1) segs.push(cur);
  });
  if (cur && !segs.includes(cur)) segs.push(cur);
  const meas = points.filter((p) => p.measured !== null);
  const lastM = meas[meas.length - 1];
  const lastTarget = [...points].reverse().find((p) => p.target !== null);
  const onMove = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(sx(p.day) - x) < Math.abs(sx(points[best].day) - x)) best = i;
    });
    setHover(best);
  };
  const hp = hover !== null ? points[hover] : null;
  return (
    <div className="chart" data-testid="target-vs-actual">
      <div className="chart-head">
        <h3>{title}</h3>
        <button className="linkish" onClick={() => setTable(!table)}>{table ? 'Grafik' : 'Tablo'}</button>
      </div>
      <div className="row small legend" style={{ gap: 14 }}>
        <span><svg width="22" height="8"><line x1="0" y1="4" x2="22" y2="4" stroke="var(--series-2)" strokeWidth="2" strokeDasharray="5 3" /></svg> Doktor hedefi</span>
        <span><svg width="22" height="8"><line x1="0" y1="4" x2="22" y2="4" stroke="var(--series-1)" strokeWidth="2" /><circle cx="11" cy="4" r="3" fill="var(--series-1)" /></svg> Ölçülen (günlük en iyi)</span>
      </div>
      {table ? (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Ameliyat sonrası gün</th><th>Hedef</th><th>Ölçülen</th></tr></thead>
            <tbody>{points.filter((p) => p.measured !== null || p.day % 7 === 0).map((p) => <tr key={p.day}><td>{p.day}</td><td>{p.target ?? '–'}{p.target !== null ? unit : ''}</td><td>{p.measured === null ? 'ölçüm yok' : `${Math.round(p.measured)}${unit}`}</td></tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div style={{ position: 'relative' }}>
          <svg ref={ref} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)} style={{ touchAction: 'pan-y' }}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={m.l} x2={W - m.r} y1={sy(t)} y2={sy(t)} stroke="var(--grid)" />
                <text x={m.l - 6} y={sy(t) + 4} textAnchor="end" fontSize={11} fill="var(--text-2)">{t}{unit}</text>
              </g>
            ))}
            {points.filter((p) => p.day % 7 === 0).map((p) => (
              <g key={p.day}>
                <line x1={sx(p.day)} x2={sx(p.day)} y1={m.t} y2={H - m.b} stroke="var(--grid)" strokeDasharray="2 3" />
                <text x={sx(p.day) + 3} y={H - 8} fontSize={11} fill="var(--text-2)">{p.day / 7 + 1}. hf</text>
              </g>
            ))}
            <path d={tp} fill="none" stroke="var(--series-2)" strokeWidth={2} strokeDasharray="6 4" />
            {segs.map((d, i) => <path key={i} d={d} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" />)}
            {meas.map((p) => <circle key={p.day} cx={sx(p.day)} cy={sy(p.measured!)} r={4} fill="var(--series-1)" stroke="var(--surface)" strokeWidth={2} />)}
            {lastTarget && <text x={W - m.r + 6} y={sy(lastTarget.target!) + 4} fontSize={11} fill="var(--text)">Hedef {lastTarget.target}{unit}</text>}
            {lastM && <text x={sx(lastM.day) + 6} y={sy(lastM.measured!) + 14} fontSize={11} fontWeight={600} fill="var(--text)">{Math.round(lastM.measured!)}{unit}</text>}
            {hp && <line x1={sx(hp.day)} x2={sx(hp.day)} y1={m.t} y2={H - m.b} stroke="var(--text-2)" />}
          </svg>
          {hp && (
            <div className="tip" style={{ left: `${(sx(hp.day) / W) * 100}%`, top: '20%' }}>
              {hp.day}. gün · hedef {hp.target ?? '–'}{hp.target !== null ? unit : ''} · ölçülen {hp.measured === null ? 'yok' : `${Math.round(hp.measured)}${unit}`}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
