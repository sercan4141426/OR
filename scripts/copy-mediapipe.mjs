// Copies the MediaPipe Tasks Vision WASM runtime into public/ so the app can run
// fully self-hosted (offline-capable PWA, no CDN dependency).
import { cpSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules/@mediapipe/tasks-vision/wasm');
const dst = join(root, 'public/mediapipe/wasm');
if (!existsSync(src)) {
  console.warn('[copy-mediapipe] @mediapipe/tasks-vision not installed, skipping');
  process.exit(0);
}
mkdirSync(dst, { recursive: true });
cpSync(src, dst, { recursive: true });
// ES module bundle for standalone developer pages (public/dev/*.html)
cpSync(join(root, 'node_modules/@mediapipe/tasks-vision/vision_bundle.mjs'), join(root, 'public/mediapipe/vision_bundle.mjs'));
console.log('[copy-mediapipe] WASM copied to public/mediapipe/wasm');
