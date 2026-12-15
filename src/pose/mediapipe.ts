import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';

export type ModelVariant = 'lite' | 'full';

const CDN_MODELS: Record<ModelVariant, string> = {
  lite: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task',
  full: 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task',
};

let cache: Promise<PoseLandmarker> | null = null;
let cachedKey = '';
export let activeDelegate: 'GPU' | 'CPU' | null = null;

function assetUrl(path: string): string {
  return new URL(path, document.baseURI).href;
}

/**
 * Creates (once) a PoseLandmarker in VIDEO mode. WASM is self-hosted; the lite model is
 * bundled, other variants are fetched from Google's model CDN. GPU is tried first,
 * then CPU (some mobile browsers lack WebGL2 support for the GPU delegate).
 */
export function loadPoseLandmarker(variant: ModelVariant = 'lite'): Promise<PoseLandmarker> {
  if (cache && cachedKey === variant) return cache;
  cachedKey = variant;
  cache = (async () => {
    const fileset = await FilesetResolver.forVisionTasks(assetUrl('mediapipe/wasm'));
    const modelAssetPath = variant === 'lite' ? assetUrl('models/pose_landmarker_lite.task') : CDN_MODELS[variant];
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
  })();
  cache.catch(() => {
    cache = null;
  });
  return cache;
}
