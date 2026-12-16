// Used only by the camera-less preview build (vite.artifact.config.ts).
export class PoseLandmarker {
  static createFromOptions(): Promise<never> {
    return Promise.reject(new Error('Bu önizlemede kamera analizi yok'));
  }
}
export const FilesetResolver = {
  forVisionTasks(): Promise<never> {
    return Promise.reject(new Error('Bu önizlemede kamera analizi yok'));
  },
};
