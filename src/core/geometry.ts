import type { Point3, PoseFrame, AngleSource } from './types';

export type Vec3 = [number, number, number];

export const RAD2DEG = 180 / Math.PI;
export const DEG2RAD = Math.PI / 180;

export function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
export function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
export function scale(a: Vec3, s: number): Vec3 {
  return [a[0] * s, a[1] * s, a[2] * s];
}
export function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
export function norm(a: Vec3): number {
  return Math.hypot(a[0], a[1], a[2]);
}
export function mid(a: Vec3, b: Vec3): Vec3 {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
}

/** Angle between two vectors in degrees, [0,180]. Returns NaN for degenerate vectors. */
export function vectorAngle(u: Vec3, v: Vec3): number {
  const nu = norm(u);
  const nv = norm(v);
  if (nu < 1e-9 || nv < 1e-9) return NaN;
  const c = Math.min(1, Math.max(-1, dot(u, v) / (nu * nv)));
  return Math.acos(c) * RAD2DEG;
}

/** Interior angle ABC at vertex B, degrees. */
export function jointAngle(a: Vec3, b: Vec3, c: Vec3): number {
  return vectorAngle(sub(a, b), sub(c, b));
}

/**
 * Converts a frame landmark to a metric-consistent vector.
 * image2d: normalized x is rescaled by aspect so that x and y share units, z is dropped.
 * world3d: world landmarks are used as-is (falls back to image2d when absent).
 */
export function toVec(frame: PoseFrame, index: number, source: AngleSource): Vec3 {
  if (source === 'world3d' && frame.world) {
    const p = frame.world[index];
    return [p.x, p.y, p.z];
  }
  const p = frame.landmarks[index];
  return [p.x * frame.aspect, p.y, 0];
}

export function visibilityOf(p: Point3 | undefined): number {
  if (!p) return 0;
  return p.visibility ?? 1;
}

/** Angle (deg) of a vector from the downward vertical (y down convention), in the image/world x-y plane. */
export function angleFromVerticalDown(v: Vec3): number {
  return vectorAngle([v[0], v[1], 0], [0, 1, 0]);
}

/** Rotation about the X axis (sagittal plane): positive angle moves +y (down) towards -z (forward). */
export function rotX(v: Vec3, deg: number): Vec3 {
  const r = deg * DEG2RAD;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [v[0], v[1] * c + v[2] * s, -v[1] * s + v[2] * c];
}

/** Rotation about the Z axis (frontal plane): positive angle moves +y (down) towards +x. */
export function rotZ(v: Vec3, deg: number): Vec3 {
  const r = deg * DEG2RAD;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return [v[0] * c + v[1] * s, -v[0] * s + v[1] * c, v[2]];
}
