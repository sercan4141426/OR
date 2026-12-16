import type { PoseFrame } from '../../core/types';
import { POSE_CONNECTIONS } from '../../core/landmarks';

export interface DrawOptions {
  mirrored: boolean;
  /** Landmark indices of the measured joint chain (a, vertex, c). */
  joint?: [number, number, number];
  angle?: number | null;
  highlightColor?: string;
  ok?: boolean;
  /** Source image aspect (width/height) used for contain-fit mapping. */
  aspect: number;
}

/** Draws the skeleton overlay with the measured joint highlighted (contain-fit mapping). */
export function drawPose(ctx: CanvasRenderingContext2D, frame: PoseFrame | null, o: DrawOptions) {
  const { width: W, height: H } = ctx.canvas;
  ctx.clearRect(0, 0, W, H);
  if (!frame) return;
  const scale = Math.min(W / o.aspect, H);
  const iw = o.aspect * scale;
  const ih = scale;
  const ox = (W - iw) / 2;
  const oy = (H - ih) / 2;
  const px = (i: number) => {
    const p = frame.landmarks[i];
    const x = o.mirrored ? 1 - p.x : p.x;
    return [ox + x * iw, oy + p.y * ih] as const;
  };
  const vis = (i: number) => (frame.landmarks[i]?.visibility ?? 1) > 0.5;
  const u = Math.max(2, Math.min(W, H) / 220);

  ctx.lineCap = 'round';
  ctx.lineWidth = u * 1.6;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  for (const [a, b] of POSE_CONNECTIONS) {
    if (!vis(a) || !vis(b)) continue;
    const [x1, y1] = px(a);
    const [x2, y2] = px(b);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  for (let i = 11; i < 33; i++) {
    if (!vis(i)) continue;
    const [x, y] = px(i);
    ctx.beginPath();
    ctx.arc(x, y, u * 2.2, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.lineWidth = u;
    ctx.strokeStyle = '#0f5fb8';
    ctx.stroke();
  }

  if (o.joint) {
    const [a, b, c] = o.joint;
    const color = o.highlightColor ?? (o.ok === false ? '#ffb020' : '#7fe3c4');
    const pa = px(a);
    const pb = px(b);
    const pc = px(c);
    ctx.strokeStyle = color;
    ctx.lineWidth = u * 3;
    ctx.beginPath();
    ctx.moveTo(pa[0], pa[1]);
    ctx.lineTo(pb[0], pb[1]);
    ctx.lineTo(pc[0], pc[1]);
    ctx.stroke();
    // angle arc
    const a1 = Math.atan2(pa[1] - pb[1], pa[0] - pb[0]);
    const a2 = Math.atan2(pc[1] - pb[1], pc[0] - pb[0]);
    let d = a2 - a1;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    ctx.beginPath();
    ctx.arc(pb[0], pb[1], u * 14, a1, a1 + d, d < 0);
    ctx.lineWidth = u * 2;
    ctx.stroke();
    if (o.angle !== null && o.angle !== undefined) {
      const label = `${Math.round(o.angle)}°`;
      ctx.font = `700 ${Math.round(u * 11)}px system-ui, sans-serif`;
      const tw = ctx.measureText(label).width;
      const lx = pb[0] + u * 16;
      const ly = pb[1] - u * 16;
      ctx.fillStyle = 'rgba(10,14,20,0.75)';
      ctx.beginPath();
      ctx.roundRect(lx - u * 4, ly - u * 11, tw + u * 8, u * 15, u * 4);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.fillText(label, lx, ly);
    }
  }
}

export interface MannequinOptions {
  aspect: number;
  /** Landmarks of the highlighted (operated / working) limb chain. */
  highlight?: number[];
  color?: string;
  background?: string;
}

/** Friendly "mannequin" rendering of a pose used for exercise demonstrations. */
export function drawMannequin(ctx: CanvasRenderingContext2D, frame: PoseFrame, o: MannequinOptions) {
  const { width: W, height: H } = ctx.canvas;
  ctx.clearRect(0, 0, W, H);
  if (o.background) {
    ctx.fillStyle = o.background;
    ctx.fillRect(0, 0, W, H);
  }
  const scale = Math.min(W / o.aspect, H);
  const iw = o.aspect * scale;
  const ox = (W - iw) / 2;
  const oy = (H - scale) / 2;
  const P = (i: number) => {
    const p = frame.landmarks[i];
    return [ox + p.x * iw, oy + p.y * scale] as const;
  };
  const u = scale / 100;
  const hl = new Set(o.highlight ?? []);
  const color = o.color ?? '#1f6fd1';
  // floor line
  const feet = [27, 28, 29, 30, 31, 32].map((i) => P(i)[1]);
  const floorY = Math.max(...feet, P(11)[1], P(12)[1]) + u * 0.8;
  ctx.strokeStyle = 'rgba(120,130,140,0.35)';
  ctx.lineWidth = u * 0.6;
  ctx.beginPath();
  ctx.moveTo(W * 0.05, floorY);
  ctx.lineTo(W * 0.95, floorY);
  ctx.stroke();

  // far side first (z larger = farther from the camera), near side last
  const depth = (i: number) => frame.landmarks[i].z;
  const limbs: [number, number][] = [
    [11, 13], [13, 15], [12, 14], [14, 16],
    [23, 25], [25, 27], [27, 31], [24, 26], [26, 28], [28, 32],
  ];
  const torso = () => {
    ctx.fillStyle = '#c9d6e6';
    ctx.strokeStyle = '#8aa1bd';
    ctx.lineWidth = u * 0.5;
    ctx.beginPath();
    [11, 12, 24, 23].forEach((i, k) => {
      const [x, y] = P(i);
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.lineWidth = u * 6;
    ctx.strokeStyle = '#c9d6e6';
    ctx.stroke();
  };
  const limb = ([a, b]: [number, number]) => {
    const [x1, y1] = P(a);
    const [x2, y2] = P(b);
    const on = hl.has(a) && hl.has(b);
    ctx.strokeStyle = on ? color : '#9fb1c7';
    ctx.lineWidth = u * (b >= 27 ? 3.2 : 4.4);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  const sorted = [...limbs].sort((p, q) => depth(q[0]) - depth(p[0]));
  const half = Math.ceil(sorted.length / 2);
  sorted.slice(0, half).forEach(limb);
  torso();
  sorted.slice(half).forEach(limb);
  // head
  const [hx, hy] = P(0);
  const [ex, ey] = P(7);
  const [fx, fy] = P(8);
  const cx = (hx + ex + fx) / 3;
  const cy = (hy + ey + fy) / 3;
  ctx.fillStyle = '#c9d6e6';
  ctx.strokeStyle = '#8aa1bd';
  ctx.lineWidth = u * 0.5;
  ctx.beginPath();
  ctx.arc(cx, cy, u * 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // highlighted joints
  for (const i of hl) {
    const [x, y] = P(i);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = color;
    ctx.lineWidth = u * 0.9;
    ctx.beginPath();
    ctx.arc(x, y, u * 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}
