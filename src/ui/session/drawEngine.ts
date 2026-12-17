import type { EngineFrame, LimbMark } from '../../core/engine/engine';
import { POSE_CONNECTIONS } from '../../core/landmarks';
import type { Point3 } from '../../core/types';

export const MARK_COLORS: Record<LimbMark, string> = {
  ok: '#22c55e',
  warn: '#facc15',
  error: '#ef4444',
  unreliable: '#9ca3af',
  stable: '#7dd3fc',
  neutral: 'rgba(255,255,255,0.85)',
};

export interface DrawOpts {
  mirrored: boolean;
  /** Draw the raw (unfiltered) landmarks instead of the stabilised ones (debug). */
  showRaw?: boolean;
  /** Overlay raw landmarks as small red dots (debug). */
  overlayRaw?: boolean;
  chain: [number, number, number];
  angle: number | null;
  /** Overlay mode: keep the canvas transparent (the live <video> is shown underneath). */
  transparent?: boolean;
  /** Display-only latency-compensated landmarks (see overlayPredictor); measurements are unaffected. */
  displayLandmarks?: Point3[] | null;
}

/**
 * Renders the camera image and the skeleton of the SAME frame. `image` is the video element at
 * the moment the landmarks were computed (or null for synthetic sources).
 */
export function drawEngineFrame(ctx: CanvasRenderingContext2D, image: CanvasImageSource | null, aspect: number, f: EngineFrame | null, o: DrawOpts) {
  const { width: W, height: H } = ctx.canvas;
  ctx.save();
  if (o.transparent) ctx.clearRect(0, 0, W, H);
  else {
    ctx.fillStyle = '#0b0e12';
    ctx.fillRect(0, 0, W, H);
  }
  const scale = Math.min(W / aspect, H);
  const iw = aspect * scale;
  const ih = scale;
  const ox = (W - iw) / 2;
  const oy = (H - ih) / 2;
  if (image && !o.transparent) {
    if (o.mirrored) {
      ctx.translate(W, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(image, W - ox - iw, oy, iw, ih);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    } else ctx.drawImage(image, ox, oy, iw, ih);
  }
  ctx.restore();
  if (!f?.stab) return;
  const L = o.showRaw ? f.stab.raw : o.displayLandmarks ?? f.stab.landmarks;
  const px = (i: number, src = L) => {
    const p = src[i];
    const x = o.mirrored ? 1 - p.x : p.x;
    return [ox + x * iw, oy + p.y * ih] as const;
  };
  const u = Math.max(2, Math.min(W, H) / 230);
  const markOf = (i: number): LimbMark => (o.showRaw ? 'neutral' : f.marks[i]);
  const rel = (i: number) => (o.showRaw ? (f.stab!.raw[i].visibility ?? 1) - 0.5 : f.stab!.reliability[i]);

  ctx.lineCap = 'round';
  for (const [a, b] of POSE_CONNECTIONS) {
    if (a < 11 && b < 11) continue;
    const ma = markOf(a);
    const mb = markOf(b);
    const unrel = rel(a) <= 0 || rel(b) <= 0 || ma === 'unreliable' || mb === 'unreliable';
    const m: LimbMark = unrel ? 'unreliable' : ma === 'error' || mb === 'error' ? 'error' : ma === 'warn' || mb === 'warn' ? 'warn' : ma === mb ? ma : ma === 'neutral' ? mb : ma;
    const [x1, y1] = px(a);
    const [x2, y2] = px(b);
    ctx.setLineDash(unrel ? [u * 2, u * 2] : []);
    ctx.strokeStyle = MARK_COLORS[m];
    ctx.globalAlpha = unrel ? 0.55 : 1;
    ctx.lineWidth = u * (m === 'neutral' ? 1.6 : 2.6);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  for (let i = 11; i < 33; i++) {
    if (rel(i) <= 0) continue;
    const [x, y] = px(i);
    const m = markOf(i);
    ctx.beginPath();
    ctx.arc(x, y, u * (m === 'neutral' ? 1.8 : 2.4), 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.lineWidth = u;
    ctx.strokeStyle = m === 'neutral' ? '#0f5fb8' : MARK_COLORS[m];
    ctx.stroke();
  }
  if (o.overlayRaw && !o.showRaw) {
    ctx.fillStyle = 'rgba(255,80,80,0.9)';
    for (let i = 11; i < 33; i++) {
      const [x, y] = px(i, f.stab.raw);
      ctx.fillRect(x - u * 0.8, y - u * 0.8, u * 1.6, u * 1.6);
    }
  }
  if (!o.showRaw) {
    const stableIdx = f.marks.map((m, i) => (m === 'stable' || (m === 'error' && f.stableLimbStill === false) ? i : -1)).filter((i) => i >= 27);
    if (stableIdx.length) {
      const [x, y] = px(stableIdx[0]);
      label(ctx, f.stableLimbStill === false ? '⚠ sabit değil' : '🔒 sabit', x + u * 4, y + u * 10, f.stableLimbStill === false ? MARK_COLORS.error : MARK_COLORS.stable, u);
    }
  }
  const [a, b, c] = o.chain;
  if (o.angle !== null && rel(b) > 0) {
    const pa = px(a);
    const pb = px(b);
    const pc = px(c);
    const a1 = Math.atan2(pa[1] - pb[1], pa[0] - pb[0]);
    const a2 = Math.atan2(pc[1] - pb[1], pc[0] - pb[0]);
    let d = a2 - a1;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    const col = MARK_COLORS[f.marks[b] === 'neutral' ? 'ok' : f.marks[b]];
    ctx.strokeStyle = col;
    ctx.lineWidth = u * 1.6;
    ctx.beginPath();
    ctx.arc(pb[0], pb[1], u * 13, a1, a1 + d, d < 0);
    ctx.stroke();
    label(ctx, `${Math.round(o.angle)}°`, pb[0] + u * 15, pb[1] - u * 12, col, u, 12);
  }
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, u: number, size = 9) {
  ctx.font = `700 ${Math.round(u * size)}px system-ui, sans-serif`;
  const tw = ctx.measureText(text).width;
  ctx.fillStyle = 'rgba(10,14,20,0.78)';
  ctx.beginPath();
  ctx.roundRect(x - u * 3, y - u * size, tw + u * 6, u * (size + 4), u * 3);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** Mean luma (0..255) of the image, sampled on a tiny canvas. */
export function meanLuma(image: CanvasImageSource, scratch: HTMLCanvasElement): number {
  scratch.width = 32;
  scratch.height = 18;
  const c = scratch.getContext('2d', { willReadFrequently: true });
  if (!c) return 128;
  c.drawImage(image, 0, 0, 32, 18);
  const d = c.getImageData(0, 0, 32, 18).data;
  let s = 0;
  for (let i = 0; i < d.length; i += 4) s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
  return s / (d.length / 4);
}

/** Bounding box (canvas CSS pixels) of the given landmarks, for keeping overlays off the tracked limb. */
export function landmarkBox(f: EngineFrame | null, idx: number[], cssW: number, cssH: number, aspect: number, mirrored: boolean) {
  if (!f?.stab) return null;
  const scale = Math.min(cssW / aspect, cssH);
  const iw = aspect * scale;
  const ox = (cssW - iw) / 2;
  const oy = (cssH - scale) / 2;
  const pts = idx.filter((i) => f.stab!.reliability[i] > 0).map((i) => {
    const p = f.stab!.landmarks[i];
    return [ox + (mirrored ? 1 - p.x : p.x) * iw, oy + p.y * scale] as const;
  });
  if (!pts.length) return null;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return { x: Math.min(...xs) - 20, y: Math.min(...ys) - 20, w: Math.max(...xs) - Math.min(...xs) + 40, h: Math.max(...ys) - Math.min(...ys) + 40 };
}
