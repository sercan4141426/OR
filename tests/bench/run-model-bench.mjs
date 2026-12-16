// Real-model benchmark: MediaPipe Pose Landmarker lite/full/heavy on a real photo of a person
// with per-frame perturbations. Writes raw landmark recordings to test-results/bench/.
// Usage: npm run build && node tests/bench/run-model-bench.mjs [--variants lite,full,heavy] [--heavy-path file]
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const out = join(root, 'test-results/bench');
mkdirSync(out, { recursive: true });
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const variants = arg('--variants', 'lite,full,heavy').split(',');
const heavyPath = arg('--heavy-path', process.env.HEAVY_MODEL ?? '');
const jpg = join(root, 'test-results/pose.jpg');
if (!existsSync(jpg)) writeFileSync(jpg, Buffer.from(await (await fetch('https://storage.googleapis.com/mediapipe-assets/pose.jpg')).arrayBuffer()));

const PORT = 4183;
const server = spawn(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'pipe' });
await new Promise((r) => server.stdout.on('data', (d) => String(d).includes(String(PORT)) && r()));
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const SCENARIOS = {
  static: { frames: 120, noise: 6 },
  static_clean: { frames: 30, noise: 0 },
  lowlight: { frames: 120, noise: 12, brightness: 0.3 },
  camera_shake: { frames: 45, noise: 6, shakePx: 10 },
  mirrored: { frames: 20, noise: 6, mirror: true },
  lying_rot90: { frames: 30, noise: 6, rotate: 90 },
  partial_crop: { frames: 30, noise: 6, cropBottom: 0.3 },
};
const summary = [];
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
  page.on('pageerror', (e) => console.log('pageerror', String(e)));
  if (heavyPath && existsSync(heavyPath)) {
    await page.route('**/models/pose_landmarker_heavy.task', (r) => r.fulfill({ body: readFileSync(heavyPath), contentType: 'application/octet-stream' }));
  }
  await page.goto(`http://localhost:${PORT}/dev/bench.html`);
  await page.waitForFunction(() => window.benchReady);
  const imageUrl = 'data:image/jpeg;base64,' + readFileSync(jpg).toString('base64');
  for (const variant of variants) {
    if (variant === 'heavy' && !(heavyPath && existsSync(heavyPath))) { console.log('skip heavy (no --heavy-path)'); continue; }
    for (const [name, sc] of Object.entries(SCENARIOS)) {
      const res = await page.evaluate((o) => window.runBench(o), { imageUrl, variant, ...sc });
      writeFileSync(join(out, `${variant}-${name}.json`), JSON.stringify({ variant, scenario: name, params: sc, ...res }));
      const ms = res.frames.slice(3).map((f) => f.ms);
      const det = res.frames.filter((f) => f.landmarks).length / res.frames.length;
      summary.push({ variant, scenario: name, detection: det, msMean: ms.reduce((a, b) => a + b, 0) / ms.length });
      console.log(variant, name, 'det', det.toFixed(2), 'ms', (ms.reduce((a, b) => a + b, 0) / ms.length).toFixed(1));
    }
  }
} finally {
  await browser.close();
  server.kill();
}
writeFileSync(join(out, 'summary.json'), JSON.stringify(summary, null, 2));
