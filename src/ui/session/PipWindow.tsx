import { useEffect, useRef, useState, type ReactNode } from 'react';

export type PipSize = 's' | 'm' | 'l';
const WIDTH: Record<PipSize, number> = { s: 0.3, m: 0.42, l: 0.6 };

interface Props {
  children: ReactNode;
  /** Stage element the window lives in. */
  stage: React.RefObject<HTMLDivElement | null>;
  /** Region (stage px) that must stay visible, e.g. the tracked limb. */
  avoid: { x: number; y: number; w: number; h: number } | null;
  bottomInset: number;
  topInset?: number;
  /** Changing this number re-opens the window enlarged ("tekrar göster" voice command). */
  showSignal?: number;
}

/**
 * Picture-in-picture window for the reference demonstration: top-right by default, can be
 * resized (S/M/L), hidden and dragged. If it would cover the tracked limb it moves to another
 * corner automatically (unless the user moved it during the last seconds).
 */
export function PipWindow({ children, stage, avoid, bottomInset, topInset = 0, showSignal = 0 }: Props) {
  const [size, setSize] = useState<PipSize>('s');
  const [hidden, setHidden] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [corner, setCorner] = useState<'tr' | 'tl' | 'bl' | 'br'>('tr');
  const drag = useRef<{ dx: number; dy: number } | null>(null);
  const lastManual = useRef(0);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!showSignal) return;
    setHidden(false);
    setSize('l');
    lastManual.current = Date.now();
  }, [showSignal]);

  const dims = () => {
    const st = stage.current;
    const W = st?.clientWidth ?? 360;
    const H = st?.clientHeight ?? 640;
    const w = Math.max(116, Math.min(420, W * WIDTH[size]));
    const h = w * 0.75 + 58;
    return { W, H, w, h };
  };
  const cornerPos = (c: typeof corner) => {
    const { W, H, w, h } = dims();
    const m = 8;
    return { x: c.endsWith('r') ? W - w - m : m, y: c.startsWith('t') ? m + topInset : H - h - m - bottomInset };
  };

  // auto-avoid the tracked limb
  useEffect(() => {
    if (!avoid || hidden || Date.now() - lastManual.current < 6000) return;
    const { w, h } = dims();
    const cur = pos ?? cornerPos(corner);
    const overlap = (p: { x: number; y: number }) => !(p.x + w < avoid.x || p.x > avoid.x + avoid.w || p.y + h < avoid.y || p.y > avoid.y + avoid.h);
    if (!overlap(cur)) return;
    for (const c of ['tr', 'tl', 'br', 'bl'] as const) {
      const p = cornerPos(c);
      if (!overlap(p)) {
        setPos(null);
        setCorner(c);
        return;
      }
    }
    setSize('s');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avoid?.x, avoid?.y, avoid?.w, avoid?.h, size, hidden]);

  if (hidden) {
    return (
      <button className="pip-show" onClick={() => setHidden(false)} data-testid="pip-show" aria-label="Örnek videoyu göster">
        🎬 Örnek
      </button>
    );
  }
  const { w } = dims();
  const p = pos ?? cornerPos(corner);
  return (
    <div ref={ref} className="pip" style={{ width: w, left: p.x, top: p.y }} data-testid="pip-window">
      <div
        className="pip-bar"
        onPointerDown={(e) => {
          const r = ref.current!.getBoundingClientRect();
          drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top };
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current || !stage.current) return;
          const sr = stage.current.getBoundingClientRect();
          const { W, H, w: ww, h } = dims();
          lastManual.current = Date.now();
          setPos({ x: Math.max(0, Math.min(W - ww, e.clientX - sr.left - drag.current.dx)), y: Math.max(0, Math.min(H - h, e.clientY - sr.top - drag.current.dy)) });
        }}
        onPointerUp={() => (drag.current = null)}
        aria-label="Pencereyi taşımak için sürükleyin"
      >
        <span className="pip-grip" aria-hidden>⠿ Örnek</span>
        <span className="pip-btns">
          <button onClick={() => setSize(size === 's' ? 'm' : size === 'm' ? 'l' : 's')} aria-label="Boyutu değiştir" data-testid="pip-size">{size === 'l' ? '−' : '+'}</button>
          <button onClick={() => setHidden(true)} aria-label="Gizle" data-testid="pip-hide">✕</button>
        </span>
      </div>
      {children}
    </div>
  );
}
