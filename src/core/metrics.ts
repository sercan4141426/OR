import type { AngleSource, PoseFrame, Side } from './types';
import { idx, LM } from './landmarks';
import { angleFromVerticalDown, jointAngle, mid, sub, toVec, vectorAngle } from './geometry';

/** Clinical joint measures in degrees (0 = anatomical neutral position). */

export function kneeFlexion(f: PoseFrame, side: Side, src: AngleSource): number {
  return 180 - jointAngle(toVec(f, idx(side, 'hip'), src), toVec(f, idx(side, 'knee'), src), toVec(f, idx(side, 'ankle'), src));
}

export function elbowFlexion(f: PoseFrame, side: Side, src: AngleSource): number {
  return 180 - jointAngle(toVec(f, idx(side, 'shoulder'), src), toVec(f, idx(side, 'elbow'), src), toVec(f, idx(side, 'wrist'), src));
}

/** Elevation of the upper arm relative to the trunk (used for abduction and flexion). */
export function shoulderElevation(f: PoseFrame, side: Side, src: AngleSource): number {
  return jointAngle(toVec(f, idx(side, 'hip'), src), toVec(f, idx(side, 'shoulder'), src), toVec(f, idx(side, 'elbow'), src));
}

/**
 * Hip abduction relative to the pelvis line (frontal plane, viewed from the front).
 * Pelvis-referenced so that a compensatory trunk lean does not inflate or hide the value.
 */
export function hipAbduction(f: PoseFrame, side: Side, src: AngleSource): number {
  const other = side === 'left' ? 'right' : 'left';
  const pelvis = sub(toVec(f, idx(side, 'hip'), src), toVec(f, idx(other, 'hip'), src));
  const thigh = sub(toVec(f, idx(side, 'knee'), src), toVec(f, idx(side, 'hip'), src));
  return 90 - vectorAngle(pelvis, thigh);
}

export function midHip(f: PoseFrame, src: AngleSource) {
  return mid(toVec(f, LM.LEFT_HIP, src), toVec(f, LM.RIGHT_HIP, src));
}
export function midShoulder(f: PoseFrame, src: AngleSource) {
  return mid(toVec(f, LM.LEFT_SHOULDER, src), toVec(f, LM.RIGHT_SHOULDER, src));
}

/** Trunk inclination from vertical (deg) measured in the image plane. */
export function trunkInclination(f: PoseFrame): number {
  const up = sub(midHip(f, 'image2d'), midShoulder(f, 'image2d'));
  return angleFromVerticalDown(up);
}

/** Ratio of shoulder width to trunk length in the image: ~0.7+ facing camera, ~0 side-on. */
export function frontalityRatio(f: PoseFrame): number {
  const ls = toVec(f, LM.LEFT_SHOULDER, 'image2d');
  const rs = toVec(f, LM.RIGHT_SHOULDER, 'image2d');
  const width = Math.hypot(ls[0] - rs[0], ls[1] - rs[1]);
  const t = sub(midHip(f, 'image2d'), midShoulder(f, 'image2d'));
  const trunk = Math.hypot(t[0], t[1]);
  return trunk > 1e-6 ? width / trunk : 0;
}

/** Vertical shoulder-to-ear distance normalised by trunk length (smaller => shoulder shrug). */
export function shoulderEarGap(f: PoseFrame, side: Side): number {
  const s = toVec(f, idx(side, 'shoulder'), 'image2d');
  const e = toVec(f, idx(side, 'ear'), 'image2d');
  const t = sub(midHip(f, 'image2d'), midShoulder(f, 'image2d'));
  const trunk = Math.hypot(t[0], t[1]);
  return trunk > 1e-6 ? (s[1] - e[1]) / trunk : 0;
}

/** Upper arm deviation from the trunk-down axis (used to detect swinging during elbow curls). */
export function upperArmDeviation(f: PoseFrame, side: Side, src: AngleSource): number {
  return shoulderElevation(f, side, src);
}

/** Hip flexion when lying supine (straight leg raise): thigh relative to the trunk line. */
export function hipFlexion(f: PoseFrame, side: Side, src: AngleSource): number {
  return 180 - jointAngle(toVec(f, idx(side, 'shoulder'), src), toVec(f, idx(side, 'hip'), src), toVec(f, idx(side, 'knee'), src));
}

/** Trunk-thigh angle at the hip (180 = hips fully extended, used for the glute bridge). */
export function hipExtensionAngle(f: PoseFrame, side: Side, src: AngleSource): number {
  return jointAngle(toVec(f, idx(side, 'shoulder'), src), toVec(f, idx(side, 'hip'), src), toVec(f, idx(side, 'knee'), src));
}

/** Neutral knee-ankle-toe angle (foot at 90 deg to the shank, toe landmark slightly below the ankle). */
export const ANKLE_NEUTRAL = 110;

/** Ankle plantarflexion (heel raise, ankle pumps): 0 = neutral. */
export function anklePlantarflexion(f: PoseFrame, side: Side, src: AngleSource): number {
  return jointAngle(toVec(f, idx(side, 'knee'), src), toVec(f, idx(side, 'ankle'), src), toVec(f, idx(side, 'foot'), src)) - ANKLE_NEUTRAL;
}

/**
 * Signed hip extension in the sagittal plane (side view): positive when the thigh is behind
 * the trunk line. Facing direction comes from the stance foot (toes point forward).
 */
export function hipExtensionSigned(f: PoseFrame, side: Side, src: AngleSource): number {
  const other: Side = side === 'left' ? 'right' : 'left';
  // the sign is decided in the image (sagittal) plane; the magnitude uses the requested source
  const P = (i: number) => toVec(f, i, 'image2d');
  const sh = P(idx(side, 'shoulder'));
  const hip = P(idx(side, 'hip'));
  const knee = P(idx(side, 'knee'));
  const facing = Math.sign(P(idx(other, 'foot'))[0] - P(idx(other, 'heel'))[0]) || 1;
  const down = sub(hip, sh);
  const thigh = sub(knee, hip);
  const cross = down[0] * thigh[1] - down[1] * thigh[0];
  const behind = Math.sign(cross) * facing > 0;
  const mag = vectorAngle(sub(toVec(f, idx(side, 'hip'), src), toVec(f, idx(side, 'shoulder'), src)), sub(toVec(f, idx(side, 'knee'), src), toVec(f, idx(side, 'hip'), src)));
  return behind ? mag : -mag;
}
