import type { PoseFrame } from '../core/types';

export type PoseCallback = (frame: PoseFrame | null) => void;

/** Anything that produces pose frames: device camera + MediaPipe, synthetic generator, recorded file... */
export interface PoseSource {
  readonly kind: 'camera' | 'synthetic';
  start(onFrame: PoseCallback): Promise<void>;
  stop(): void;
  /** Video element to display behind the skeleton overlay (camera sources only). */
  readonly video?: HTMLVideoElement;
  /** Whether the displayed image should be mirrored (front camera). */
  readonly mirrored: boolean;
}
