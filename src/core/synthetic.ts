/**
 * Synthetic anatomical landmark generator.
 *
 * A simple forward-kinematics skeleton produces MediaPipe-compatible 33-point poses
 * (both normalized image landmarks and world landmarks) for every supported
 * exercise. It lets the full analysis pipeline be tested without a physical camera,
 * with known ground truth, controllable noise, occlusion and compensation patterns.
 */
import type { Point3, Pose, PoseFrame, Side } from './types';
import { LM, LANDMARK_COUNT } from './landmarks';
import { add, rotX, rotZ, scale, type Vec3 } from './geometry';
import { getExercise, type ExerciseId } from './exercises';

export interface Limb4 {
  left: number;
  right: number;
}
const zero = (): Limb4 => ({ left: 0, right: 0 });

export interface BodyPose {
  trunkForward: number;
  /** Positive = lean towards the subject's left. */
  trunkLateral: number;
  shoulderHike: Limb4;
  shoulderAbd: Limb4;
  shoulderFlex: Limb4;
  elbowFlex: Limb4;
  hipFlex: Limb4;
  hipAbd: Limb4;
  kneeFlex: Limb4;
  /** Ankle plantarflexion (+) / dorsiflexion (-). */
  anklePF: Limb4;
  seated: boolean;
  /** Lying on the back (the standing-frame skeleton is rotated to horizontal). */
  supine?: boolean;
  /** Glute bridge: target shoulder-hip-knee angle (overrides leg/trunk kinematics). */
  bridgeAngle?: number;
}

export function neutralPose(): BodyPose {
  return {
    trunkForward: 0,
    trunkLateral: 0,
    shoulderHike: zero(),
    shoulderAbd: zero(),
    shoulderFlex: zero(),
    elbowFlex: zero(),
    hipFlex: zero(),
    hipAbd: zero(),
    kneeFlex: zero(),
    anklePF: zero(),
    seated: false,
  };
}

export const BODY = {
  trunk: 0.52,
  shoulderHalf: 0.19,
  hipHalf: 0.13,
  upperArm: 0.3,
  forearm: 0.26,
  hand: 0.08,
  thigh: 0.43,
  shank: 0.42,
};

const DOWN: Vec3 = [0, 1, 0];
const UP: Vec3 = [0, -1, 0];

function sgn(side: Side) {
  return side === 'left' ? 1 : -1;
}

/** Forward kinematics: world landmarks (meters, mid-hip origin, y down, -z forward). */
export function buildWorldPose(p: BodyPose): Vec3[] {
  const pts: Vec3[] = Array.from({ length: LANDMARK_COUNT }, () => [0, 0, 0] as Vec3);
  const trunk = (v: Vec3) => rotZ(rotX(v, -p.trunkForward), -p.trunkLateral);
  const midHip: Vec3 = [0, 0, 0];
  const midShoulder = add(midHip, scale(trunk(UP), BODY.trunk));

  for (const side of ['left', 'right'] as Side[]) {
    const s = sgn(side);
    const L = side === 'left';
    // Arm
    const shoulder = add(add(midShoulder, trunk([s * BODY.shoulderHalf, 0, 0])), [0, -p.shoulderHike[side], 0]);
    const armRot = (v: Vec3) => trunk(rotX(rotZ(v, s * p.shoulderAbd[side]), p.shoulderFlex[side]));
    const upperDir = armRot(DOWN);
    const foreDir = armRot(rotX(DOWN, p.elbowFlex[side]));
    const elbow = add(shoulder, scale(upperDir, BODY.upperArm));
    const wrist = add(elbow, scale(foreDir, BODY.forearm));
    const sideways = armRot([s, 0, 0]);
    pts[L ? LM.LEFT_SHOULDER : LM.RIGHT_SHOULDER] = shoulder;
    pts[L ? LM.LEFT_ELBOW : LM.RIGHT_ELBOW] = elbow;
    pts[L ? LM.LEFT_WRIST : LM.RIGHT_WRIST] = wrist;
    pts[L ? LM.LEFT_INDEX : LM.RIGHT_INDEX] = add(wrist, scale(foreDir, BODY.hand));
    pts[L ? LM.LEFT_PINKY : LM.RIGHT_PINKY] = add(add(wrist, scale(foreDir, BODY.hand * 0.8)), scale(sideways, 0.02));
    pts[L ? LM.LEFT_THUMB : LM.RIGHT_THUMB] = add(add(wrist, scale(foreDir, BODY.hand * 0.5)), scale(sideways, -0.03));

    // Leg (pelvis is not rotated by trunk lean)
    const hip: Vec3 = [s * BODY.hipHalf, 0, 0];
    const hipFlex = p.seated ? 90 : p.hipFlex[side];
    const legRot = (v: Vec3) => rotX(rotZ(v, s * p.hipAbd[side]), hipFlex);
    const thighDir = legRot(DOWN);
    const shankDir = legRot(rotX(DOWN, -p.kneeFlex[side]));
    const footDir = legRot(rotX(rotX(DOWN, 90 - p.anklePF[side]), -p.kneeFlex[side]));
    const knee = add(hip, scale(thighDir, BODY.thigh));
    const ankle = add(knee, scale(shankDir, BODY.shank));
    pts[L ? LM.LEFT_HIP : LM.RIGHT_HIP] = hip;
    pts[L ? LM.LEFT_KNEE : LM.RIGHT_KNEE] = knee;
    pts[L ? LM.LEFT_ANKLE : LM.RIGHT_ANKLE] = ankle;
    pts[L ? LM.LEFT_HEEL : LM.RIGHT_HEEL] = add(add(ankle, scale(footDir, -0.05)), scale(shankDir, 0.05));
    pts[L ? LM.LEFT_FOOT_INDEX : LM.RIGHT_FOOT_INDEX] = add(add(ankle, scale(footDir, 0.16)), scale(shankDir, 0.06));
  }

  // Head
  const head = (v: Vec3) => add(midShoulder, trunk(v));
  pts[LM.NOSE] = head([0, -0.2, -0.1]);
  pts[LM.LEFT_EYE_INNER] = head([0.015, -0.23, -0.09]);
  pts[LM.LEFT_EYE] = head([0.032, -0.235, -0.085]);
  pts[LM.LEFT_EYE_OUTER] = head([0.05, -0.235, -0.075]);
  pts[LM.RIGHT_EYE_INNER] = head([-0.015, -0.23, -0.09]);
  pts[LM.RIGHT_EYE] = head([-0.032, -0.235, -0.085]);
  pts[LM.RIGHT_EYE_OUTER] = head([-0.05, -0.235, -0.075]);
  pts[LM.LEFT_EAR] = head([0.075, -0.2, 0]);
  pts[LM.RIGHT_EAR] = head([-0.075, -0.2, 0]);
  pts[LM.MOUTH_LEFT] = head([0.025, -0.16, -0.09]);
  pts[LM.MOUTH_RIGHT] = head([-0.025, -0.16, -0.09]);
  if (p.supine) {
    // rotate the standing-frame body so it lies on its back: head -> +z (backward), face -> up (-y)
    const lying = pts.map((v) => rotX(v, 90));
    if (p.bridgeAngle !== undefined) return applyBridge(lying, p.bridgeAngle);
    return lying;
  }
  return pts;
}

/**
 * Glute bridge kinematics for a supine skeleton: shoulders and feet stay on the floor,
 * the pelvis lifts until the shoulder-hip-knee angle equals `target`. Solved per side
 * with a two-link (thigh/shank) IK in the sagittal (z-y) plane.
 */
function applyBridge(lying: Vec3[], target: number): Vec3[] {
  const out = lying.map((v) => [...v] as Vec3);
  const sh = (lying[LM.LEFT_SHOULDER][2] + lying[LM.RIGHT_SHOULDER][2]) / 2;
  // body coordinates: u = distance towards the feet along the floor, v = height above the floor
  const S = { u: 0, v: 0 };
  const footU = BODY.trunk + 0.47;
  const A = { u: footU, v: 0.0 };
  const solve = (alpha: number) => {
    const H = { u: BODY.trunk * Math.cos(alpha), v: BODY.trunk * Math.sin(alpha) };
    const dx = A.u - H.u;
    const dy = A.v - H.v;
    const d = Math.min(Math.hypot(dx, dy), BODY.thigh + BODY.shank - 1e-6);
    const a = (BODY.thigh ** 2 - BODY.shank ** 2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, BODY.thigh ** 2 - a * a));
    const mx = H.u + (a * dx) / d;
    const my = H.v + (a * dy) / d;
    // two IK solutions: take the knee pointing up (towards the ceiling)
    const k1 = { u: mx + (h * dy) / d, v: my - (h * dx) / d };
    const k2 = { u: mx - (h * dy) / d, v: my + (h * dx) / d };
    const K = k1.v >= k2.v ? k1 : k2;
    const v1 = [S.u - H.u, S.v - H.v];
    const v2 = [K.u - H.u, K.v - H.v];
    const ang = (Math.acos((v1[0] * v2[0] + v1[1] * v2[1]) / (Math.hypot(v1[0], v1[1]) * Math.hypot(v2[0], v2[1]))) * 180) / Math.PI;
    return { H, K, ang };
  };
  let lo = 0;
  let hi = (32 * Math.PI) / 180;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (solve(m).ang < target) lo = m;
    else hi = m;
  }
  const { H, K } = solve((lo + hi) / 2);
  // map body coordinates back to world: feet direction is -z, up is -y (floor at the shoulder height)
  const floorY = (lying[LM.LEFT_SHOULDER][1] + lying[LM.RIGHT_SHOULDER][1]) / 2;
  const toW = (x: number, u: number, v: number): Vec3 => [x, floorY - v, sh - u];
  for (const side of ['left', 'right'] as Side[]) {
    const L = side === 'left';
    const x = sgn(side) * BODY.hipHalf;
    out[L ? LM.LEFT_HIP : LM.RIGHT_HIP] = toW(x, H.u, H.v);
    out[L ? LM.LEFT_KNEE : LM.RIGHT_KNEE] = toW(x, K.u, K.v);
    out[L ? LM.LEFT_ANKLE : LM.RIGHT_ANKLE] = toW(x, A.u, A.v + 0.08);
    out[L ? LM.LEFT_HEEL : LM.RIGHT_HEEL] = toW(x, A.u + 0.03, 0.02);
    out[L ? LM.LEFT_FOOT_INDEX : LM.RIGHT_FOOT_INDEX] = toW(x, A.u + 0.2, 0.02);
  }
  // re-centre on the mid-hip like MediaPipe world landmarks
  const mh: Vec3 = [0, (out[LM.LEFT_HIP][1] + out[LM.RIGHT_HIP][1]) / 2, (out[LM.LEFT_HIP][2] + out[LM.RIGHT_HIP][2]) / 2];
  return out.map((v) => [v[0] - mh[0], v[1] - mh[1], v[2] - mh[2]] as Vec3);
}

/** Hip flexion (deg) that keeps the heel on the floor for a given knee flexion when lying supine. */
export function heelOnFloorHip(kneeFlex: number): number {
  let lo = 0;
  let hi = 140;
  const r = Math.PI / 180;
  const ankleHeight = (h: number) => BODY.thigh * Math.sin(h * r) - BODY.shank * Math.sin((kneeFlex - h) * r);
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (ankleHeight(m) > 0) hi = m;
    else lo = m;
  }
  return (lo + hi) / 2;
}

export interface CameraSetup {
  view: 'front' | 'side';
  /** For side view: which side of the subject the camera is on. */
  cameraSide?: Side;
  aspect?: number;
  /** Normalized image units per meter. */
  pxPerMeter?: number;
  /** Vertical image position of the mid-hip in neutral standing. */
  hipY?: number;
}

/** Projects world landmarks to normalized image landmarks with a simple orthographic camera. */
export function projectPose(world: Vec3[], cam: CameraSetup, rootDropY = 0): Pose {
  const aspect = cam.aspect ?? 4 / 3;
  const s = cam.pxPerMeter ?? 0.42;
  const hipY = cam.hipY ?? 0.45;
  const camSide = cam.cameraSide ?? 'left';
  return world.map((w, i) => {
    let u: number;
    let depth: number;
    if (cam.view === 'front') {
      u = w[0];
      depth = w[2];
    } else {
      // Camera on the subject's left (+x) looking at -x: forward (-z) appears on image right.
      u = camSide === 'left' ? -w[2] : w[2];
      depth = camSide === 'left' ? -w[0] : w[0];
    }
    const x = 0.5 + (u * s) / aspect;
    const y = hipY + (w[1] + rootDropY) * s;
    const inFrame = x >= 0 && x <= 1 && y >= 0 && y <= 1;
    let vis = inFrame ? 0.98 : 0.15;
    if (cam.view === 'side' && inFrame && i >= 11) {
      const isLeft = i % 2 === 1;
      const near = (camSide === 'left') === isLeft;
      if (!near) vis = 0.7;
    }
    return { x, y, z: depth * s, visibility: vis };
  });
}

/** Seeded PRNG (mulberry32) so synthetic tests are reproducible. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function gaussian(r: () => number): number {
  const u = Math.max(r(), 1e-12);
  const v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export interface Compensation {
  /** Peak trunk lateral lean (deg) reached at the top of each repetition. */
  trunkLateral?: number;
  trunkForward?: number;
  shoulderHike?: number;
  elbowBend?: number;
  upperArmSwing?: number;
  /** Knee flexion deficit of the non-reference leg during squat (deg). */
  asymmetry?: number;
  /** Knee flexion (extension lag) while the leg should be straight (deg). */
  kneeLag?: number;
  /** The leg that should stay still also flexes by this many degrees (faulty movement). */
  contraKnee?: number;
}

/**
 * Pose-estimator error model (applied to normalized image landmarks). Calibrated so that the
 * static jitter roughly matches real MediaPipe recordings (see LANDMARK_ANALYSIS.md).
 */
export interface NoiseModel {
  /** White noise std (normalized image units). */
  white: number;
  /** Temporally correlated (AR(1)) wander std. */
  correlated: number;
  /** AR(1) coefficient per frame for the correlated part. */
  rho: number;
  /** Probability per frame and landmark of an outlier spike. */
  spikeProb: number;
  /** Spike magnitude (normalized units). */
  spikeMag: number;
  /** Probability per frame that leg identities swap (lasting swapFrames frames). */
  swapProb: number;
  swapFrames: number;
  /** Fraction of the moving leg's displacement leaking into the contralateral leg estimate. */
  leak: number;
}

export const NOISE_PRESETS: Record<'none' | 'mediapipe_full' | 'mediapipe_lite' | 'hard', NoiseModel> = {
  none: { white: 0, correlated: 0, rho: 0, spikeProb: 0, spikeMag: 0, swapProb: 0, swapFrames: 0, leak: 0 },
  mediapipe_full: { white: 0.0012, correlated: 0.0012, rho: 0.85, spikeProb: 0.002, spikeMag: 0.05, swapProb: 0.004, swapFrames: 3, leak: 0.06 },
  mediapipe_lite: { white: 0.0025, correlated: 0.0022, rho: 0.85, spikeProb: 0.004, spikeMag: 0.06, swapProb: 0.008, swapFrames: 4, leak: 0.12 },
  hard: { white: 0.004, correlated: 0.003, rho: 0.9, spikeProb: 0.008, spikeMag: 0.08, swapProb: 0.015, swapFrames: 5, leak: 0.2 },
};

export interface SequenceOptions {
  exerciseId: ExerciseId;
  side?: Side;
  reps?: number;
  /** Peak commanded joint angle per repetition (single value or one per rep). */
  peak?: number | number[];
  rest?: number;
  repSec?: number;
  holdSec?: number;
  restSec?: number;
  leadInSec?: number;
  fps?: number;
  /** Std-dev of landmark noise in normalized image units. */
  noise?: number;
  /** Random +/- jitter of the commanded peak (deg). */
  peakJitter?: number;
  /** Fraction of frames hit by short tracking dropouts. */
  dropoutRate?: number;
  /** Realistic estimator error model (overrides `noise` when set). */
  noiseModel?: NoiseModel;
  /** Camera shake amplitude (normalized units) applied to the whole image. */
  cameraShake?: number;
  /** Mirror the image horizontally (as an unprocessed selfie stream would be). */
  mirrored?: boolean;
  /** Side view: which side of the patient the camera is on (default: the measured side). */
  cameraSide?: Side;
  /** Frames during which the given landmark indices are invisible (e.g. leaving the frame). */
  occlusion?: { from: number; to: number; indices: number[] };
  compensation?: Compensation;
  aspect?: number;
  /** Normalized image units per meter (camera zoom). */
  pxPerMeter?: number;
  seed?: number;
  startT?: number;
}

export interface SyntheticSequence {
  frames: PoseFrame[];
  /** Noise-free landmarks per frame (ground truth positions). */
  clean: Pose[];
  /** Frames in which the noise model swapped leg identities. */
  swapFrames: number[];
  /** Commanded peak per repetition. */
  commandedPeaks: number[];
  /** Peak per repetition measured by the exercise metric on the clean 3D skeleton. */
  truePeaks: number[];
  /** Clean metric per frame (3D, noise-free). */
  trueAngles: number[];
  expectedReps: number;
}

function poseFor(exerciseId: ExerciseId, side: Side, a: number, progress: number, comp: Compensation): BodyPose {
  const p = neutralPose();
  const s = sgn(side);
  const other: Side = side === 'left' ? 'right' : 'left';
  const k = Math.max(0, Math.min(1, progress));
  const contra = (comp.contraKnee ?? 0) * k;
  switch (exerciseId) {
    case 'knee_flexion_standing':
      p.kneeFlex[other] = contra;
      p.kneeFlex[side] = a;
      p.trunkForward = (comp.trunkForward ?? 0) * k;
      break;
    case 'knee_extension_seated':
      p.seated = true;
      p.kneeFlex[side] = a;
      p.kneeFlex[other] = 90;
      break;
    case 'mini_squat':
      p.kneeFlex.left = a;
      p.kneeFlex.right = Math.max(0, a - (comp.asymmetry ?? 0) * k);
      p.hipFlex.left = 0.8 * p.kneeFlex.left;
      p.hipFlex.right = 0.8 * p.kneeFlex.right;
      p.trunkForward = 0.35 * a;
      p.trunkLateral = (comp.trunkLateral ?? 0) * k;
      break;
    case 'shoulder_abduction':
      p.shoulderAbd[side] = a;
      p.trunkLateral = -s * (comp.trunkLateral ?? 0) * k;
      p.shoulderHike[side] = (comp.shoulderHike ?? 0) * k;
      p.elbowFlex[side] = (comp.elbowBend ?? 0) * k;
      break;
    case 'shoulder_flexion':
      p.shoulderFlex[side] = a;
      p.trunkForward = -(comp.trunkForward ?? 0) * k;
      p.elbowFlex[side] = (comp.elbowBend ?? 0) * k;
      break;
    case 'elbow_flexion':
      p.elbowFlex[side] = a;
      p.shoulderFlex[side] = (comp.upperArmSwing ?? 0) * k;
      break;
    case 'hip_abduction_standing':
      p.hipAbd[side] = a;
      p.trunkLateral = -s * (comp.trunkLateral ?? 0) * k;
      break;
    case 'heel_slide':
      p.supine = true;
      p.kneeFlex[side] = a;
      p.hipFlex[side] = heelOnFloorHip(a);
      p.kneeFlex[other] = contra;
      p.hipFlex[other] = contra ? heelOnFloorHip(contra) : 0;
      break;
    case 'straight_leg_raise':
      p.supine = true;
      p.hipFlex[side] = a;
      p.kneeFlex[side] = (comp.kneeLag ?? 0) * k;
      p.hipFlex[other] = heelOnFloorHip(90);
      p.kneeFlex[other] = 90;
      break;
    case 'glute_bridge':
      p.supine = true;
      p.bridgeAngle = a;
      break;
    case 'heel_raise':
      p.anklePF.left = a;
      p.anklePF.right = a;
      p.kneeFlex[side] = (comp.kneeLag ?? 0) * k;
      break;
    case 'short_arc_quad':
      p.supine = true;
      p.kneeFlex[side] = a;
      p.hipFlex[side] = 18 + 0.2 * a;
      break;
    case 'sit_to_stand': {
      // a: knee flexion 90 (seated) -> ~0 (standing)
      p.kneeFlex.left = p.kneeFlex.right = a;
      p.hipFlex.left = p.hipFlex.right = a * 0.95;
      p.trunkForward = 35 * Math.sin((Math.PI * Math.min(90, a)) / 90) + 0.1 * a;
      p.kneeFlex.right = Math.max(0, a - (comp.asymmetry ?? 0) * (1 - k));
      break;
    }
    case 'hip_flexion_standing':
      p.hipFlex[side] = a;
      p.kneeFlex[side] = Math.min(90, a * 1.2);
      p.trunkForward = -(comp.trunkForward ?? 0) * k;
      break;
    case 'hip_extension_standing':
      p.hipFlex[side] = -a;
      p.kneeFlex[side] = (comp.kneeLag ?? 0) * k;
      p.trunkForward = (comp.trunkForward ?? 0) * k;
      break;
    case 'hamstring_set':
      p.supine = true;
      p.hipFlex[side] = heelOnFloorHip(25);
      p.kneeFlex[side] = 25 + 2 * k;
      break;
    // guided exercises: demonstration animations only (a = 0..1 progress)
    case 'ankle_pumps':
      p.supine = true;
      p.anklePF.left = p.anklePF.right = -20 + 50 * k;
      break;
    case 'quad_set':
      p.supine = true;
      p.kneeFlex[side] = 6 * (1 - k);
      p.anklePF[side] = -10 * k;
      break;
    case 'heel_prop':
      p.supine = true;
      p.hipFlex[side] = 6;
      p.kneeFlex[side] = 4 * (1 - k);
      break;
    case 'abdominal_bracing':
      p.supine = true;
      p.hipFlex.left = p.hipFlex.right = heelOnFloorHip(90);
      p.kneeFlex.left = p.kneeFlex.right = 90;
      p.trunkForward = -2 * k;
      break;
    case 'single_leg_balance':
      p.hipFlex[other] = 25 * k;
      p.kneeFlex[other] = 80 * k;
      p.kneeFlex[side] = 10 * k;
      break;
    case 'wall_sit':
      p.kneeFlex.left = p.kneeFlex.right = 55 * k;
      p.hipFlex.left = p.hipFlex.right = 50 * k;
      break;
    case 'step_up':
      p.hipFlex[side] = 55 * (1 - k);
      p.kneeFlex[side] = 65 * (1 - k);
      p.hipFlex[other] = 15 * k;
      p.kneeFlex[other] = 25 * k;
      break;
  }
  return p;
}

/** Vertical shift that keeps the feet on the ground for standing exercises. */
function groundDrop(world: Vec3[], pose: BodyPose, neutralFootY: number): number {
  if (pose.seated) return 0;
  if (pose.supine) {
    // place the back on the floor and frame the lying body in the lower part of the image
    const back = [LM.LEFT_SHOULDER, LM.RIGHT_SHOULDER, ...(pose.bridgeAngle === undefined ? [LM.LEFT_HIP, LM.RIGHT_HIP] : [])];
    return 0.55 - Math.max(...back.map((i) => world[i][1]));
  }
  const feet = [LM.LEFT_HEEL, LM.RIGHT_HEEL, LM.LEFT_FOOT_INDEX, LM.RIGHT_FOOT_INDEX, LM.LEFT_ANKLE, LM.RIGHT_ANKLE];
  const lowest = Math.max(...feet.map((i) => world[i][1]));
  return neutralFootY - lowest;
}

const LEG_PAIRS: [number, number][] = [
  [LM.LEFT_KNEE, LM.RIGHT_KNEE],
  [LM.LEFT_ANKLE, LM.RIGHT_ANKLE],
  [LM.LEFT_HEEL, LM.RIGHT_HEEL],
  [LM.LEFT_FOOT_INDEX, LM.RIGHT_FOOT_INDEX],
];
/** contralateral partner of each leg landmark (for leakage) */
const CONTRA: Record<number, number> = Object.fromEntries(LEG_PAIRS.flatMap(([a, b]) => [[a, b], [b, a]]));

const NEUTRAL_FOOT_Y = (() => {
  const w = buildWorldPose(neutralPose());
  return Math.max(w[LM.LEFT_HEEL][1], w[LM.LEFT_FOOT_INDEX][1], w[LM.LEFT_ANKLE][1]);
})();

const NEUTRAL_TOE = (() => {
  const w = buildWorldPose(neutralPose());
  return { L: [w[LM.LEFT_FOOT_INDEX][0], w[LM.LEFT_FOOT_INDEX][2]], R: [w[LM.RIGHT_FOOT_INDEX][0], w[LM.RIGHT_FOOT_INDEX][2]] };
})();

/**
 * Standing exercises: translate the whole body horizontally so the planted foot (or both feet)
 * stays where it was in neutral stance, as on a real floor. Without this the hip-rooted
 * kinematic chain slides the feet during squats / sit-to-stand, which no real patient does.
 */
function plantFeet(world: Vec3[], pose: BodyPose, stance: ('L' | 'R')[]) {
  if (pose.seated || pose.supine || !stance.length) return;
  let dx = 0;
  let dz = 0;
  for (const side of stance) {
    const i = side === 'L' ? LM.LEFT_FOOT_INDEX : LM.RIGHT_FOOT_INDEX;
    dx += NEUTRAL_TOE[side][0] - world[i][0];
    dz += NEUTRAL_TOE[side][1] - world[i][2];
  }
  dx /= stance.length;
  dz /= stance.length;
  for (const w of world) {
    w[0] += dx;
    w[2] += dz;
  }
}

/** Which foot stays on the floor during a standing exercise. */
function stanceFeet(ex: ExerciseId, side: Side): ('L' | 'R')[] {
  const S = side === 'left' ? 'L' : 'R';
  const O = side === 'left' ? 'R' : 'L';
  switch (ex) {
    case 'mini_squat':
    case 'sit_to_stand':
    case 'heel_raise':
    case 'wall_sit':
    case 'step_up':
      return ['L', 'R'];
    case 'single_leg_balance':
      return [S];
    default:
      return [O];
  }
}

export function generateSequence(o: SequenceOptions): SyntheticSequence {
  const def = getExercise(o.exerciseId);
  const side = o.side ?? 'left';
  const reps = o.reps ?? 5;
  const rest = o.rest ?? def.restAngle;
  const fps = o.fps ?? 30;
  const repSec = o.repSec ?? 3;
  const holdSec = o.holdSec ?? 0.5;
  const restSec = o.restSec ?? 1;
  const lead = o.leadInSec ?? 1;
  const noise = o.noise ?? 0;
  const comp = o.compensation ?? {};
  const r = rng(o.seed ?? 42);
  const cam: CameraSetup = { view: def.view, cameraSide: o.cameraSide ?? side, aspect: o.aspect ?? 4 / 3, pxPerMeter: o.pxPerMeter };
  const t0 = o.startT ?? 0;

  const commanded: number[] = [];
  for (let i = 0; i < reps; i++) {
    const base = Array.isArray(o.peak) ? o.peak[i] ?? o.peak[o.peak.length - 1] : o.peak ?? def.defaultTarget;
    commanded.push(base + (o.peakJitter ? (r() * 2 - 1) * o.peakJitter : 0));
  }

  // Build angle schedule
  const schedule: { a: number; k: number; rep: number }[] = [];
  const push = (a: number, k: number, rep: number) => schedule.push({ a, k, rep });
  for (let i = 0; i < Math.round(lead * fps); i++) push(rest, 0, -1);
  for (let rep = 0; rep < reps; rep++) {
    const peak = commanded[rep];
    const rise = Math.round(((repSec - holdSec) / 2) * fps);
    const hold = Math.round(holdSec * fps);
    for (let i = 0; i < rise; i++) {
      const k = 0.5 - 0.5 * Math.cos((Math.PI * i) / rise);
      push(rest + (peak - rest) * k, k, rep);
    }
    for (let i = 0; i < hold; i++) push(peak, 1, rep);
    for (let i = 0; i <= rise; i++) {
      const k = 0.5 + 0.5 * Math.cos((Math.PI * i) / rise);
      push(rest + (peak - rest) * k, k, rep);
    }
    for (let i = 0; i < Math.round(restSec * fps); i++) push(rest, 0, rep);
  }

  const frames: PoseFrame[] = [];
  const trueAngles: number[] = [];
  const truePeaks = new Array(reps).fill(def.direction === 'increase' ? -Infinity : Infinity);
  let dropoutLeft = 0;
  let swapLeft = 0;
  const swapList: number[] = [];
  const cleanList: Pose[] = [];
  const ar = Array.from({ length: LANDMARK_COUNT }, () => [0, 0]);
  let restProjection: Pose | null = null;
  const stance = stanceFeet(o.exerciseId, side);
  schedule.forEach((s, i) => {
    const body = poseFor(o.exerciseId, side, s.a, s.k, comp);
    const world = buildWorldPose(body);
    plantFeet(world, body, stance);
    const drop = groundDrop(world, body, NEUTRAL_FOOT_Y);
    const clean = projectPose(world, cam, drop);
    const t = t0 + (i * 1000) / fps;
    const worldPose: Pose = world.map(([x, y, z]) => ({ x, y, z, visibility: 0.98 }));
    const cleanFrame: PoseFrame = { t, landmarks: clean, world: worldPose, aspect: cam.aspect! };
    const truth = def.measure(cleanFrame, side, 'world3d');
    trueAngles.push(truth);
    if (s.rep >= 0) {
      truePeaks[s.rep] = def.direction === 'increase' ? Math.max(truePeaks[s.rep], truth) : Math.min(truePeaks[s.rep], truth);
    }

    if (o.dropoutRate && dropoutLeft === 0 && r() < o.dropoutRate / 5) dropoutLeft = 5;
    const dropping = dropoutLeft > 0;
    if (dropping) dropoutLeft--;

    const nm = o.noiseModel;
    const restClean = restProjection ?? clean;
    if (!restProjection) restProjection = clean;
    let landmarks: Pose;
    if (nm) {
      if (swapLeft === 0 && r() < nm.swapProb) swapLeft = nm.swapFrames;
      const swapping = swapLeft > 0;
      if (swapping) {
        swapLeft--;
        swapList.push(i);
      }
      const shakeX = o.cameraShake ? o.cameraShake * Math.sin(i / 4) : 0;
      const shakeY = o.cameraShake ? 0.6 * o.cameraShake * Math.cos(i / 5) : 0;
      landmarks = clean.map((p, k) => {
        ar[k][0] = nm.rho * ar[k][0] + Math.sqrt(1 - nm.rho ** 2) * gaussian(r) * nm.correlated;
        ar[k][1] = nm.rho * ar[k][1] + Math.sqrt(1 - nm.rho ** 2) * gaussian(r) * nm.correlated;
        let x = p.x + ar[k][0] + gaussian(r) * nm.white;
        let y = p.y + ar[k][1] + gaussian(r) * nm.white;
        if (r() < nm.spikeProb) {
          x += (r() * 2 - 1) * nm.spikeMag;
          y += (r() * 2 - 1) * nm.spikeMag;
        }
        // contralateral leakage: the estimate of a leg point drifts with the other leg's motion
        const c = CONTRA[k];
        if (c !== undefined && nm.leak) {
          x += nm.leak * (clean[c].x - restClean[c].x);
          y += nm.leak * (clean[c].y - restClean[c].y);
        }
        return { x: x + shakeX, y: y + shakeY, z: p.z, visibility: dropping ? 0.1 : p.visibility };
      });
      if (swapping) for (const [a1, b1] of LEG_PAIRS) [landmarks[a1], landmarks[b1]] = [landmarks[b1], landmarks[a1]];
    } else {
      landmarks = clean.map((p): Point3 => ({
        x: p.x + (noise ? gaussian(r) * noise : 0),
        y: p.y + (noise ? gaussian(r) * noise : 0),
        z: p.z + (noise ? gaussian(r) * noise * 2 : 0),
        visibility: dropping ? 0.1 : p.visibility,
      }));
    }
    if (o.occlusion && i >= o.occlusion.from && i < o.occlusion.to) {
      for (const k of o.occlusion.indices) landmarks[k] = { ...landmarks[k], visibility: 0.05 };
    }
    if (o.mirrored) landmarks = landmarks.map((p) => ({ ...p, x: 1 - p.x }));
    cleanList.push(clean);
    const wNoise = noise / 0.42;
    const worldNoisy: Pose = world.map(([x, y, z]) => ({
      x: x + (noise ? gaussian(r) * wNoise : 0),
      y: y + (noise ? gaussian(r) * wNoise : 0),
      z: z + (noise ? gaussian(r) * wNoise * 3 : 0),
      visibility: dropping ? 0.1 : 0.98,
    }));
    frames.push({ t, landmarks, world: worldNoisy, aspect: cam.aspect! });
  });

  return { frames, clean: cleanList, swapFrames: swapList, commandedPeaks: commanded, truePeaks, trueAngles, expectedReps: reps };
}

/** Convenience: a still neutral standing pose frame (used by UI previews). */
export function neutralFrame(view: 'front' | 'side' = 'front', t = 0): PoseFrame {
  const world = buildWorldPose(neutralPose());
  return {
    t,
    landmarks: projectPose(world, { view }),
    world: world.map(([x, y, z]) => ({ x, y, z, visibility: 0.98 })),
    aspect: 4 / 3,
  };
}

