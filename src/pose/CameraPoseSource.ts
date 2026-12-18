import type { PoseLandmarker } from '@mediapipe/tasks-vision';
import type { PoseFrame } from '../core/types';
import type { PoseCallback, PoseSource } from './PoseSource';
import { loadPoseLandmarker, activeDelegate, type ModelVariant } from './mediapipe';

export interface CameraOptions {
  facingMode: 'user' | 'environment';
  /** 'auto': Full model, falls back to Lite when inference is too slow on this device. */
  model?: ModelVariant | 'auto';
  /** Upper bound for inference rate. */
  maxFps?: number;
  /** Ideal capture resolution (the model itself runs at 256x256; very large frames only cost time). */
  width?: number;
  height?: number;
}

export class CameraError extends Error {
  constructor(message: string, readonly code: 'denied' | 'unavailable' | 'insecure' | 'model') {
    super(message);
  }
}

export interface CameraStats {
  /** Camera frames presented per second. */
  cameraFps: number;
  /** Pose inferences per second. */
  inferenceFps: number;
  /** Mean inference time (ms) over the last second. */
  inferenceMs: number;
  /** Capture-to-result latency (ms) where the browser reports capture time. */
  latencyMs: number | null;
  model: ModelVariant;
  delegate: string | null;
  videoWidth: number;
  videoHeight: number;
  frameCallback: 'requestVideoFrameCallback' | 'requestAnimationFrame';
  droppedStale: number;
}

type FrameCb = (now: number, meta?: { mediaTime?: number; captureTime?: number; presentedFrames?: number }) => void;

/**
 * Camera + MediaPipe pose source.
 * - Uses requestVideoFrameCallback when available: inference runs once per new camera frame and
 *   the consumer receives the exact video frame the landmarks belong to (`onVideoFrame`), so the
 *   overlay can never be drawn over a newer image.
 * - The frame is never mirrored before inference (mirroring would swap anatomical left/right).
 */
export class CameraPoseSource implements PoseSource {
  readonly kind = 'camera' as const;
  readonly video: HTMLVideoElement;
  private stream: MediaStream | null = null;
  private landmarker: PoseLandmarker | null = null;
  private running = false;
  private handle = 0;
  private lastInfer = 0;
  private lastVideoTime = -1;
  private variant: ModelVariant = 'full';
  private slowStreak = 0;
  stats: CameraStats;
  /** Called synchronously with the video element right after inference of that frame. */
  onVideoFrame: ((video: HTMLVideoElement, frame: PoseFrame | null) => void) | null = null;

  constructor(private opts: CameraOptions) {
    this.video = document.createElement('video');
    this.video.playsInline = true;
    this.video.muted = true;
    this.video.setAttribute('playsinline', '');
    this.video.setAttribute('autoplay', '');
    this.video.setAttribute('muted', '');
    this.stats = { cameraFps: 0, inferenceFps: 0, inferenceMs: 0, latencyMs: null, model: 'full', delegate: null, videoWidth: 0, videoHeight: 0, frameCallback: 'requestAnimationFrame', droppedStale: 0 };
  }

  get mirrored(): boolean {
    return this.opts.facingMode === 'user';
  }

  async start(onFrame: PoseCallback): Promise<void> {
    if (!window.isSecureContext) throw new CameraError('Kamera yalnızca HTTPS bağlantısında kullanılabilir.', 'insecure');
    if (!navigator.mediaDevices?.getUserMedia) throw new CameraError('Bu tarayıcı kamera erişimini desteklemiyor.', 'unavailable');
    this.variant = this.opts.model === 'lite' ? 'lite' : this.opts.model === 'heavy' ? 'heavy' : 'full';
    // model download/initialisation runs IN PARALLEL with the camera permission prompt and start-up
    const modelP = loadPoseLandmarker(this.variant);
    modelP.catch(() => {});
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: this.opts.facingMode, width: { ideal: this.opts.width ?? 640 }, height: { ideal: this.opts.height ?? 480 }, frameRate: { ideal: 30 } },
      });
    } catch (e) {
      const name = (e as DOMException).name;
      if (name === 'NotAllowedError' || name === 'SecurityError') throw new CameraError('Kamera izni verilmedi. Tarayıcı ayarlarından kamera iznini açın.', 'denied');
      throw new CameraError('Kamera açılamadı: ' + (e as Error).message, 'unavailable');
    }
    this.video.srcObject = this.stream;
    await this.video.play();
    try {
      this.landmarker = await modelP;
    } catch (e) {
      if (this.variant !== 'lite') {
        // e.g. model download failed: try the smaller bundled model before giving up
        try {
          this.variant = 'lite';
          this.landmarker = await loadPoseLandmarker('lite');
        } catch {
          this.stop();
          throw new CameraError('Hareket analizi modeli yüklenemedi: ' + (e as Error).message, 'model');
        }
      } else {
        this.stop();
        throw new CameraError('Hareket analizi modeli yüklenemedi: ' + (e as Error).message, 'model');
      }
    }
    this.stats.model = this.variant;
    this.stats.delegate = activeDelegate;
    this.running = true;
    const minInterval = 1000 / (this.opts.maxFps ?? 30);
    const rvfc = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;
    this.stats.frameCallback = rvfc ? 'requestVideoFrameCallback' : 'requestAnimationFrame';
    let camFrames = 0;
    let infFrames = 0;
    let infMsSum = 0;
    let winStart = performance.now();
    const schedule = (cb: FrameCb) => {
      if (!this.running) return;
      if (rvfc) this.handle = (this.video as HTMLVideoElement & { requestVideoFrameCallback(cb: FrameCb): number }).requestVideoFrameCallback(cb);
      else this.handle = requestAnimationFrame((n) => cb(n));
    };
    const tick: FrameCb = async (now, meta) => {
      if (!this.running) return;
      schedule(tick);
      camFrames++;
      const t = performance.now();
      if (t - winStart > 1000) {
        const dt = (t - winStart) / 1000;
        this.stats.cameraFps = Math.round(camFrames / dt);
        this.stats.inferenceFps = Math.round(infFrames / dt);
        this.stats.inferenceMs = infFrames ? Math.round((infMsSum / infFrames) * 10) / 10 : 0;
        this.stats.videoWidth = this.video.videoWidth;
        this.stats.videoHeight = this.video.videoHeight;
        // adaptive model: fall back to Lite if Full cannot keep ~15 fps on this device
        if (this.opts.model === 'auto' && this.variant === 'full') {
          this.slowStreak = this.stats.inferenceMs > 60 ? this.slowStreak + 1 : 0;
          if (this.slowStreak >= 3) void this.switchModel('lite');
        }
        camFrames = infFrames = 0;
        infMsSum = 0;
        winStart = t;
      }
      if (t - this.lastInfer < minInterval) return;
      if (this.video.readyState < 2) return;
      if (!rvfc && this.video.currentTime === this.lastVideoTime) {
        this.stats.droppedStale++;
        return;
      }
      this.lastVideoTime = this.video.currentTime;
      this.lastInfer = t;
      const lm = this.landmarker;
      if (!lm) return;
      const t0 = performance.now();
      const res = lm.detectForVideo(this.video, t0);
      const t1 = performance.now();
      infFrames++;
      infMsSum += t1 - t0;
      if (meta?.captureTime) this.stats.latencyMs = Math.round(t1 - meta.captureTime);
      else if (meta?.mediaTime !== undefined) this.stats.latencyMs = Math.round(t1 - now);
      const p = res.landmarks[0];
      const frame: PoseFrame | null = p
        ? {
            t: t0,
            landmarks: p.map((q) => ({ x: q.x, y: q.y, z: q.z, visibility: q.visibility })),
            world: res.worldLandmarks[0]?.map((q) => ({ x: q.x, y: q.y, z: q.z, visibility: q.visibility })),
            aspect: this.video.videoWidth / Math.max(1, this.video.videoHeight),
          }
        : null;
      this.onVideoFrame?.(this.video, frame);
      onFrame(frame);
    };
    schedule(tick);
  }

  private async switchModel(v: ModelVariant) {
    try {
      const next = await loadPoseLandmarker(v);
      this.landmarker = next;
      this.variant = v;
      this.stats.model = v;
      this.slowStreak = 0;
    } catch {
      /* keep current model */
    }
  }

  stop(): void {
    this.running = false;
    const v = this.video as HTMLVideoElement & { cancelVideoFrameCallback?(h: number): void };
    if (v.cancelVideoFrameCallback) v.cancelVideoFrameCallback(this.handle);
    cancelAnimationFrame(this.handle);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
  }
}
