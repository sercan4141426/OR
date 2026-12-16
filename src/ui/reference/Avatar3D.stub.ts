// Used only by the camera-less single-file preview build: no WebGL avatar there.
export type ViewName = 'front' | 'side';
export type AvatarStyle = unknown;
export class Avatar3D {
  constructor() {
    throw new Error('3D önizleme bu sürümde yok');
  }
}
