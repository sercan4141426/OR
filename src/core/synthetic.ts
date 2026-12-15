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
  seated: boolean;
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
    const footDir = legRot(rotX(rotX(DOWN, 90), -p.kneeFlex[side]));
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
  return pts;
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
}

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
  compensation?: Compensation;
  aspect?: number;
  /** Normalized image units per meter (camera zoom). */
  pxPerMeter?: number;
  seed?: number;
  startT?: number;
}

export interface SyntheticSequence {
  frames: PoseFrame[];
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
  switch (exerciseId) {
    case 'knee_flexion_standing':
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
  }
  return p;
}

/** Vertical shift that keeps the feet on the ground for standing exercises. */
function groundDrop(world: Vec3[], pose: BodyPose, neutralFootY: number): number {
  if (pose.seated) return 0;
  const feet = [LM.LEFT_HEEL, LM.RIGHT_HEEL, LM.LEFT_FOOT_INDEX, LM.RIGHT_FOOT_INDEX, LM.LEFT_ANKLE, LM.RIGHT_ANKLE];
  const lowest = Math.max(...feet.map((i) => world[i][1]));
  return neutralFootY - lowest;
}

const NEUTRAL_FOOT_Y = (() => {
  const w = buildWorldPose(neutralPose());
  return Math.max(w[LM.LEFT_HEEL][1], w[LM.LEFT_FOOT_INDEX][1], w[LM.LEFT_ANKLE][1]);
})();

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
  const cam: CameraSetup = { view: def.view, cameraSide: side, aspect: o.aspect ?? 4 / 3, pxPerMeter: o.pxPerMeter };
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
  schedule.forEach((s, i) => {
    const body = poseFor(o.exerciseId, side, s.a, s.k, comp);
    const world = buildWorldPose(body);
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

    const landmarks: Pose = clean.map((p): Point3 => ({
      x: p.x + (noise ? gaussian(r) * noise : 0),
      y: p.y + (noise ? gaussian(r) * noise : 0),
      z: p.z + (noise ? gaussian(r) * noise * 2 : 0),
      visibility: dropping ? 0.1 : p.visibility,
    }));
    const wNoise = noise / 0.42;
    const worldNoisy: Pose = world.map(([x, y, z]) => ({
      x: x + (noise ? gaussian(r) * wNoise : 0),
      y: y + (noise ? gaussian(r) * wNoise : 0),
      z: z + (noise ? gaussian(r) * wNoise * 3 : 0),
      visibility: dropping ? 0.1 : 0.98,
    }));
    frames.push({ t, landmarks, world: worldNoisy, aspect: cam.aspect! });
  });

  return { frames, commandedPeaks: commanded, truePeaks, trueAngles, expectedReps: reps };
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

