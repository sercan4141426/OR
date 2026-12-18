import type { PoseLandmarker } from '@mediapipe/tasks-vision';

// loaded on demand (separate chunk): keeps the first page load small; prefetched on the exercise screen
const vision = () => import('@mediapipe/tasks-vision');

export type ModelVariant = 'lite' | 'full' | 'heavy';

const CDN_MODELS: Record<ModelVariant, string> = {
  heavy: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/latest/pose_landmarker_heavy.task',
  lite: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task',
  full: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task',
};

const cache = new Map<string, Promise<PoseLandmarker>>();
export let activeDelegate: 'GPU' | 'CPU' | null = null;

function assetUrl(path: string): string {
  return new URL(path, document.baseURI).href;
}

/**
 * Creates (once) a PoseLandmarker in VIDEO mode. WASM is self-hosted; the lite model is
 * bundled, other variants are fetched from Google's model CDN. GPU is tried first,
 * then CPU (some mobile browsers lack WebGL2 support for the GPU delegate).
 */
function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const id = setTimeout(() => reject(new Error(`${what} zaman aşımına uğradı (${Math.round(ms / 1000)} sn). İnternet bağlantınızı kontrol edin.`)), ms);
    p.then(
      (v) => {
        clearTimeout(id);
        resolve(v);
      },
      (e) => {
        clearTimeout(id);
        reject(e);
      },
    );
  });
}

export function loadPoseLandmarker(variant: ModelVariant = 'full', timeoutMs = 25000): Promise<PoseLandmarker> {
  const hit = cache.get(variant);
  if (hit) return hit;
  const p = withTimeout((async () => {
    const t0 = performance.now();
    const { FilesetResolver, PoseLandmarker } = await vision();
    const fileset = await FilesetResolver.forVisionTasks(assetUrl('mediapipe/wasm'));
    // lite and full are bundled with the app (offline capable); heavy is fetched from the CDN
    const modelAssetPath = variant === 'heavy' ? CDN_MODELS.heavy : assetUrl(`models/pose_landmarker_${variant}.task`);
    const make = (delegate: 'GPU' | 'CPU') =>
      PoseLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath, delegate },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    let lm: PoseLandmarker;
    try {
      lm = await make('GPU');
      activeDelegate = 'GPU';
    } catch (e) {
      console.warn('GPU delegate unavailable, falling back to CPU', e);
      lm = await make('CPU');
      activeDelegate = 'CPU';
    }
    warmUp(lm);
    modelTimings[variant] = Math.round(performance.now() - t0);
    performance.mark?.(`orthorehab:model-ready:${variant}`);
    return lm;
  })(), timeoutMs, 'Model yükleme');
  cache.set(variant, p);
  p.catch(() => cache.delete(variant));
  return p;
}

/** Load + init time (ms) per variant, measured in this page (performance report). */
export const modelTimings: Partial<Record<ModelVariant, number>> = {};

/**
 * The first inference compiles GPU shaders and can take hundreds of ms: run it once on a blank
 * frame while the patient is still reading the instructions, not on the first camera frame.
 */
function warmUp(lm: PoseLandmarker) {
  try {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    c.getContext('2d')?.fillRect(0, 0, 256, 256);
    lm.detectForVideo(c, performance.now());
  } catch {
    /* warm-up is best effort */
  }
}

/** Start loading the runtime + model in the background (call when an exercise screen opens). */
export function preloadPose(variant: ModelVariant = 'full') {
  if (typeof window === 'undefined') return;
  const go = () => void loadPoseLandmarker(variant).catch(() => {});
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
  if (ric) ric(go, { timeout: 800 });
  else setTimeout(go, 200);
}
