import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';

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
    try {
      const lm = await make('GPU');
      activeDelegate = 'GPU';
      return lm;
    } catch (e) {
      console.warn('GPU delegate unavailable, falling back to CPU', e);
      const lm = await make('CPU');
      activeDelegate = 'CPU';
      return lm;
    }
  })(), timeoutMs, 'Model yükleme');
  cache.set(variant, p);
  p.catch(() => cache.delete(variant));
  return p;
}
