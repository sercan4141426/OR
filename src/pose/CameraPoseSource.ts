import type { PoseLandmarker } from '@mediapipe/tasks-vision';
import type { PoseFrame } from '../core/types';
import type { PoseCallback, PoseSource } from './PoseSource';
import { loadPoseLandmarker, type ModelVariant } from './mediapipe';

export interface CameraOptions {
  facingMode: 'user' | 'environment';
  model?: ModelVariant;
  /** Upper bound for inference rate; lower values save battery on older phones. */
  maxFps?: number;
}

export class CameraError extends Error {
  constructor(message: string, readonly code: 'denied' | 'unavailable' | 'insecure' | 'model') {
    super(message);
  }
}

export class CameraPoseSource implements PoseSource {
  readonly kind = 'camera' as const;
  readonly video: HTMLVideoElement;
  private stream: MediaStream | null = null;
  private landmarker: PoseLandmarker | null = null;
  private raf = 0;
  private running = false;
  private lastVideoTime = -1;
  private lastInfer = 0;
  fps = 0;

  constructor(private opts: CameraOptions) {
    this.video = document.createElement('video');
    this.video.playsInline = true;
    this.video.muted = true;
    this.video.setAttribute('playsinline', '');
  }

  get mirrored(): boolean {
    return this.opts.facingMode === 'user';
  }

  async start(onFrame: PoseCallback): Promise<void> {
    if (!window.isSecureContext) {
      throw new CameraError('Kamera yalnızca HTTPS bağlantısında kullanılabilir.', 'insecure');
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new CameraError('Bu tarayıcı kamera erişimini desteklemiyor.', 'unavailable');
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: this.opts.facingMode, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
    } catch (e) {
      const name = (e as DOMException).name;
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        throw new CameraError('Kamera izni verilmedi. Tarayıcı ayarlarından kamera iznini açın.', 'denied');
      }
      throw new CameraError('Kamera açılamadı: ' + (e as Error).message, 'unavailable');
    }
    this.video.srcObject = this.stream;
    await this.video.play();
    try {
      this.landmarker = await loadPoseLandmarker(this.opts.model ?? 'lite');
    } catch (e) {
      this.stop();
      throw new CameraError('Hareket analizi modeli yüklenemedi: ' + (e as Error).message, 'model');
    }
    this.running = true;
    const minInterval = 1000 / (this.opts.maxFps ?? 30);
    let frames = 0;
    let fpsT = performance.now();
    const loop = () => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      const now = performance.now();
      if (now - this.lastInfer < minInterval) return;
      if (this.video.readyState < 2 || this.video.currentTime === this.lastVideoTime) return;
      this.lastVideoTime = this.video.currentTime;
      this.lastInfer = now;
      const res = this.landmarker!.detectForVideo(this.video, now);
      frames++;
      if (now - fpsT > 1000) {
        this.fps = Math.round((frames * 1000) / (now - fpsT));
        frames = 0;
        fpsT = now;
      }
      const lm = res.landmarks[0];
      if (!lm) {
        onFrame(null);
        return;
      }
      const frame: PoseFrame = {
        t: now,
        landmarks: lm.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility })),
        world: res.worldLandmarks[0]?.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility })),
        aspect: this.video.videoWidth / Math.max(1, this.video.videoHeight),
      };
      onFrame(frame);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }
}
