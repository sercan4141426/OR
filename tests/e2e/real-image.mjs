// Validates the full camera pipeline with REAL MediaPipe inference on a real photo of a
// person (MediaPipe's public test asset), injected as Chromium's fake webcam stream.
// The subject holds both arms at ~90° shoulder abduction (warrior II pose).
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const outDir = join(root, 'test-results');
mkdirSync(outDir, { recursive: true });
const jpg = join(outDir, 'pose.jpg');
if (!existsSync(jpg)) {
  const res = await fetch('https://storage.googleapis.com/mediapipe-assets/pose.jpg');
  if (!res.ok) {
    console.log('SKIP: test image not reachable');
    process.exit(0);
  }
  writeFileSync(jpg, Buffer.from(await res.arrayBuffer()));
}
// Decode the JPEG in the browser and write a Y4M (I420) clip for Chromium's fake webcam.
const y4m = join(outDir, 'pose.y4m');
{
  const b = await chromium.launch();
  const p = await b.newPage();
  const dataUrl = 'data:image/jpeg;base64,' + readFileSync(jpg).toString('base64');
  const { w, h, data } = await p.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const w = img.naturalWidth & ~1;
    const h = img.naturalHeight & ~1;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    return { w, h, data: Array.from(ctx.getImageData(0, 0, w, h).data) };
  }, dataUrl);
  await b.close();
  const Y = Buffer.alloc(w * h);
  const U = Buffer.alloc((w / 2) * (h / 2));
  const V = Buffer.alloc((w / 2) * (h / 2));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const [r, g, bl] = [data[i], data[i + 1], data[i + 2]];
      Y[y * w + x] = Math.max(0, Math.min(255, Math.round(0.257 * r + 0.504 * g + 0.098 * bl + 16)));
      if (y % 2 === 0 && x % 2 === 0) {
        const j = (y / 2) * (w / 2) + x / 2;
        U[j] = Math.max(0, Math.min(255, Math.round(-0.148 * r - 0.291 * g + 0.439 * bl + 128)));
        V[j] = Math.max(0, Math.min(255, Math.round(0.439 * r - 0.368 * g - 0.071 * bl + 128)));
      }
    }
  const frameBuf = Buffer.concat([Buffer.from('FRAME\n'), Y, U, V]);
  writeFileSync(y4m, Buffer.concat([Buffer.from(`YUV4MPEG2 W${w} H${h} F30:1 Ip A1:1 C420jpeg\n`), ...Array(10).fill(frameBuf)]));
}

const PORT = 4180;
const server = spawn(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'pipe' });
await new Promise((r) => server.stdout.on('data', (d) => String(d).includes(String(PORT)) && r()));

const browser = await chromium.launch({
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${y4m}`, '--enable-unsafe-swiftshader'],
});
const out = [];
let failed = 0;
try {
for (const side of ['left', 'right']) {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 700 }, permissions: ['camera'], deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto(`http://localhost:${PORT}/#/library`);
  await page.selectOption('#lab-side', side);
  await page.evaluate(() => (location.hash = '#/library/shoulder_abduction'));
  await page.getByTestId('start-session').click();
  // the photo is static with arms already raised: skip the start-position calibration
  await page.getByTestId('calibration-panel').waitFor({ timeout: 60000 });
  await page.getByRole('button', { name: 'Kalibrasyonu atla' }).click();
  await page.waitForFunction(() => /\d+°/.test(document.querySelector('[data-testid=angle]')?.textContent ?? ''), null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  const samples = [];
  for (let i = 0; i < 10; i++) {
    samples.push(Number((await page.getByTestId('angle').textContent()).replace('°', '')));
    await page.waitForTimeout(150);
  }
  const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
  const sd = Math.sqrt(samples.reduce((a, b) => a + (b - mean) ** 2, 0) / samples.length);
  const ok = mean > 75 && mean < 110;
  if (!ok) failed++;
  console.log(`${ok ? '✓' : '✗'} ${side} shoulder abduction on real photo: mean ${mean.toFixed(1)}° sd ${sd.toFixed(1)}° (expected ~90°)`);
  out.push({ side, mean: Math.round(mean * 10) / 10, sd: Math.round(sd * 10) / 10, samples, ok });
  if (side === 'left') await page.screenshot({ path: join(root, 'docs/screenshots/10-real-mediapipe.png') });
  if (side === 'left') await page.screenshot({ path: join(root, 'docs/screenshots/10b-real-mediapipe-v2.png') });
  await ctx.close();
}
} finally {
  await browser.close();
  server.kill();
}
writeFileSync(join(outDir, 'real-image.json'), JSON.stringify({ date: new Date().toISOString(), results: out }, null, 2));
process.exit(failed ? 1 : 0);
