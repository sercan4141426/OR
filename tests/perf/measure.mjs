/**
 * Headless performance measurement (Chromium + fake camera + SwiftShader, CPU only).
 * NOT a substitute for real phones: absolute numbers are machine-specific; use it to compare
 * builds (before/after) on the same machine.
 *
 *   node tests/perf/measure.mjs [distDir] [label] [runs]
 */
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const dist = resolve(process.argv[2] ?? join(root, 'dist'));
const label = process.argv[3] ?? 'current';
const RUNS = Number(process.argv[4] ?? 3);
const PORT = 4190 + Math.floor(Math.random() * 50);
const BASE = `http://localhost:${PORT}/`;

const server = spawn(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--outDir', dist, '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'pipe' });
await new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('preview timeout')), 20000);
  server.stdout.on('data', (d) => String(d).includes(String(PORT)) && (clearTimeout(t), res()));
});
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--enable-unsafe-swiftshader'] });

const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.floor(s.length / 2)] : null;
};

async function animated(page, sel) {
  const a = (await page.locator(sel).first().screenshot()).toString('base64');
  await page.waitForTimeout(120);
  const b = (await page.locator(sel).first().screenshot()).toString('base64');
  return a !== b;
}

async function once() {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], deviceScaleFactor: 1, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const r = {};
  // realistic path: the patient opens the app, then the exercise (idle prefetch can work)
  await page.goto(BASE + '?debug=1#/', { waitUntil: 'load' });
  await page.waitForTimeout(3000);
  let t = Date.now();
  await page.evaluate(() => { window.__navT = performance.now(); location.hash = '#/library/heel_slide'; });
  r.pageLoadMs = Date.now() - t; // hash navigation to the exercise page
  // reference animation visible (first changing frame of the 3D canvas)
  t = Date.now();
  await page.locator('.ref-canvas').first().waitFor({ timeout: 30000 });
  while (Date.now() - t < 30000 && !(await animated(page, '.ref-canvas'))) await page.waitForTimeout(50);
  r.referenceVisibleMs = Date.now() - t;
  // in-page timestamp of the first rendered avatar frame (only builds that set the mark)
  r.referenceFirstFrameMs = await page.evaluate(() => { const m = performance.getEntriesByName('orthorehab:ref-first-frame')[0]; return m ? Math.round(m.startTime - window.__navT) : undefined; });
  // camera start -> first pose result
  await page.getByRole('button', { name: /Kamera/ }).click();
  await page.waitForTimeout(1500); // the patient reads the instructions (preload window)
  t = Date.now();
  await page.getByTestId('start-session').click();
  await page.waitForFunction(() => { const v = document.querySelector('[data-testid=camera-stage] video'); return v && v.readyState >= 2 && v.videoWidth > 0; }, null, { timeout: 60000 });
  r.cameraVisibleMs = Date.now() - t;
  await page.waitForFunction(() => /[1-9]\d* fps · [\d.]+ ms/.test(document.querySelector('[data-testid=dev-stats]')?.textContent ?? ''), null, { timeout: 90000 });
  r.firstPoseMs = Date.now() - t;
  await page.waitForTimeout(4000);
  const dev = (await page.getByTestId('dev-stats').textContent()) ?? '';
  const m = dev.match(/(\d+) fps · ([\d.]+) ms · (\w+)\/(\w+)/);
  if (m) Object.assign(r, { inferenceFps: Number(m[1]), inferenceMs: Number(m[2]), model: m[3], delegate: m[4] });
  await ctx.close();
  return r;
}

const runs = [];
for (let i = 0; i < RUNS; i++) runs.push(await once());
const keys = ['pageLoadMs', 'referenceVisibleMs', 'referenceFirstFrameMs', 'cameraVisibleMs', 'firstPoseMs', 'inferenceFps', 'inferenceMs'];
const out = { label, runs: RUNS, median: Object.fromEntries(keys.map((k) => [k, median(runs.map((x) => x[k]).filter((v) => v !== undefined))])), model: runs[0].model, delegate: runs[0].delegate };
console.log(JSON.stringify(out));
await browser.close();
server.kill();
