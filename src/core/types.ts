/** A single landmark. Image landmarks are normalized [0,1]; world landmarks are meters (hip-centred, y down). */
export interface Point3 {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export type Pose = Point3[];

/** One frame of pose data, independent of where it came from (camera, synthetic, file). */
export interface PoseFrame {
  /** Timestamp in milliseconds. */
  t: number;
  /** 33 normalized image landmarks (MediaPipe BlazePose topology). */
  landmarks: Pose;
  /** Optional 33 world landmarks in meters. */
  world?: Pose;
  /** Image width / height, used to correct anisotropic normalized coordinates. */
  aspect: number;
}

export type Side = 'left' | 'right';
export type SideSetting = Side | 'bilateral';
export type AngleSource = 'image2d' | 'world3d';
