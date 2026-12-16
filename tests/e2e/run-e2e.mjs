// End-to-end tests of the built PWA in headless Chromium (Playwright).
// Usage: npm run build && npm run e2e   (SCREENSHOTS=1 to refresh docs/screenshots)
import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = 4179;
const BASE = `http://localhost:${PORT}/`;
const shots = process.env.SCREENSHOTS === '1';
const shotDir = join(root, 'docs/screenshots');
mkdirSync(shotDir, { recursive: true });
mkdirSync(join(root, 'test-results'), { recursive: true });

const server = spawn(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'pipe' });
await new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('preview server timeout')), 20000);
  server.stdout.on('data', (d) => { if (String(d).includes(String(PORT))) { clearTimeout(t); res(); } });
});

const browser = await chromium.launch({
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--enable-unsafe-swiftshader'],
});
const phone = devices['Pixel 7'];
const results = [];
async function test(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    results.push({ name, ok: true, ms: Date.now() - t0 });
    console.log(`  ✓ ${name} (${Date.now() - t0} ms)`);
  } catch (e) {
    results.push({ name, ok: false, ms: Date.now() - t0, error: String(e?.stack ?? e) });
    console.log(`  ✗ ${name}\n    ${e?.message ?? e}`);
  }
}
async function newPage(ctxOpts = {}) {
  const ctx = await browser.newContext({ ...phone, permissions: ['camera'], acceptDownloads: true, ...ctxOpts });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  return { ctx, page, errors };
}
const shot = async (page, name) => { if (shots) await page.screenshot({ path: join(shotDir, name) }); };

console.log('E2E tests');

await test('home page renders, manifest and service worker are served', async () => {
  const { ctx, page, errors } = await newPage();
  await page.goto(BASE);
  await page.getByTestId('role-patient').waitFor();
  await shot(page, '01-home.png');
  const manifest = await (await page.request.get(BASE + 'manifest.webmanifest')).json();
  assert.equal(manifest.short_name, 'OrthoRehab');
  assert.equal((await page.request.get(BASE + 'sw.js')).status(), 200);
  assert.equal((await page.request.get(BASE + 'models/pose_landmarker_lite.task')).status(), 200);
  assert.equal((await page.request.get(BASE + 'mediapipe/wasm/vision_wasm_internal.wasm')).status(), 200);
  await page.waitForFunction(() => navigator.serviceWorker?.controller || navigator.serviceWorker?.getRegistration().then((r) => !!r), null, { timeout: 10000 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

await test('library: anatomical regions filter and synthetic heel slide counts reps live', async () => {
  const { ctx, page, errors } = await newPage();
  await page.goto(BASE + '#/library');
  await page.getByTestId('chip-hamstring').click();
  assert.equal(await page.locator('[data-testid^=lab-]').count(), 2);
  await page.locator('svg [data-region=diz]').first().click();
  assert.ok((await page.locator('[data-testid^=lab-]').count()) >= 5);
  await shot(page, '02-library-regions.png');
  await page.getByTestId('chip-diz').click();
  await page.getByTestId('lab-heel_slide').getByRole('button', { name: 'Dene' }).click();
  await page.getByRole('button', { name: /Sentetik demo/ }).click();
  await shot(page, '02-lab-setup.png');
  await page.getByTestId('reference-panel').waitFor();
  await page.getByTestId('start-session').click();
  await page.getByTestId('calibration-panel').waitFor();
  await shot(page, '03a-calibration.png');
  await page.getByTestId('session-running').waitFor({ timeout: 20000 });
  await page.waitForFunction(() => Number(document.querySelector('[data-testid=rep-count]')?.firstChild?.textContent) >= 2, null, { timeout: 30000 });
  await shot(page, '03-session-synthetic.png');
  const angle = await page.getByTestId('angle').textContent();
  assert.match(angle, /\d+°|–/);
  await page.getByTestId('finish-session').click();
  await page.getByTestId('session-summary').waitFor();
  const reps = await page.getByTestId('summary-reps').textContent();
  assert.ok(Number(reps.split('/')[0]) >= 2, 'summary reps ' + reps);
  await shot(page, '04-session-summary.png');
  assert.deepEqual(errors, []);
  await ctx.close();
});

let programUrl = '';
let resultsFile = '';
let doctorState;
await test('library: voice-guided quad set runs a timer plan and summarises', async () => {
  const { ctx, page, errors } = await newPage();
  await page.goto(BASE + '#/library/quad_set');
  await shot(page, '11-guided-setup.png');
  await page.getByTestId('start-guided').click();
  await page.getByTestId('guided-running').waitFor();
  await page.getByText('Hazırlanın').waitFor();
  await page.getByRole('button', { name: /Atla/ }).click();
  await page.getByTestId('guided-label').filter({ hasText: 'Sıkın' }).waitFor();
  await page.waitForFunction(() => document.querySelector('[data-testid=guided-done-reps]')?.textContent?.startsWith('Tamamlanan: 1'), null, { timeout: 15000 });
  await shot(page, '12-guided-running.png');
  await page.getByTestId('finish-guided').click();
  await page.getByTestId('session-summary').waitFor();
  assert.match(await page.getByTestId('summary-reps').textContent(), /^1\/3/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await test('doctor: PIN, new ACL patient, automatic phase programme, program link', async () => {
  const { ctx, page, errors } = await newPage({ viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: shots ? 2 : 1 });
  await page.goto(BASE + '#/doctor');
  await page.fill('#pin', '2468');
  await page.fill('#pin2', '2468');
  await page.getByTestId('pin-submit').click();
  await page.getByTestId('add-patient').click();
  await page.fill('#np-name', 'Mehmet Kaya');
  const d = new Date(Date.now() - 20 * 86400000);
  await page.fill('#np-sd', `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  await page.selectOption('#np-side', 'left');
  await page.selectOption('#np-graft', 'patellar');
  await page.getByTestId('save-patient').click();
  await page.getByTestId('access-code').waitFor();
  assert.match(await page.getByTestId('phase-name').textContent(), /Faz 2/);
  assert.equal(await page.getByTestId('post-op-day').textContent(), '20. gün');
  await shot(page, '05a-doctor-protocol.png');
  await page.getByRole('button', { name: 'Program', exact: true }).click();
  assert.ok((await page.getByTestId('assignment-row').count()) >= 8);
  // make the first exercise (heel slide) quick to finish in the test
  await page.getByTestId('assignment-row').first().getByRole('button', { name: 'Düzenle' }).click();
  await page.fill('#as-reps', '3');
  await page.fill('#as-sets', '1');
  await page.getByTestId('save-assignment').click();
  await page.getByTestId('share-program').click();
  programUrl = await page.getByTestId('program-link').inputValue();
  assert.match(programUrl, /#\/import\//);
  await shot(page, '05-doctor-patient.png');
  doctorState = await ctx.storageState();
  assert.deepEqual(errors, []);
  await ctx.close();
});

await test('patient phone: open program link, do exercise (synthetic), save, export results', async () => {
  const { ctx, page, errors } = await newPage();
  await page.goto(programUrl);
  await shot(page, '06-patient-import.png');
  await page.getByTestId('accept-program').click();
  await page.getByTestId('assignment-card').first().waitFor();
  const before = await page.getByTestId('today-progress').textContent();
  assert.match(before, /^0\//);
  assert.match(await page.getByTestId('phase-name').textContent(), /Faz 2/);
  await shot(page, '07-patient-home.png');
  await page.getByTestId('start-assignment').first().click();
  await page.locator('.pain-scale button', { hasText: /^3$/ }).first().click();
  await page.getByRole('button', { name: /Sentetik demo/ }).click();
  await page.getByTestId('start-session').click();
  await page.waitForFunction(() => Number(document.querySelector('[data-testid=rep-count]')?.firstChild?.textContent) >= 3, null, { timeout: 60000 });
  await page.getByTestId('finish-session').click();
  await page.locator('.pain-scale button', { hasText: /^2$/ }).first().click();
  await page.fill('textarea', 'Hafif gerginlik');
  await page.getByTestId('save-session').click();
  await page.getByTestId('saved-ok').waitFor();
  await page.getByRole('button', { name: /listesine dön/ }).click();
  assert.match(await page.getByTestId('today-progress').textContent(), /^1\//);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Sonuçları paylaş/ }).click()]);
  resultsFile = join(root, 'test-results', download.suggestedFilename());
  await download.saveAs(resultsFile);
  const pkg = JSON.parse(readFileSync(resultsFile, 'utf8'));
  assert.equal(pkg.kind, 'orthorehab-results');
  assert.equal(pkg.sessions.length, 1);
  assert.ok(pkg.sessions[0].summary.repCount >= 3);
  assert.equal(pkg.sessions[0].painBefore, 3);
  assert.equal(pkg.sessions[0].painAfter, 2);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await test('doctor: import patient results and review session', async () => {
  const { ctx, page, errors } = await newPage({ storageState: doctorState, viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: shots ? 2 : 1 });
  await page.goto(BASE + '#/doctor');
  await page.fill('#pin', '2468');
  await page.getByTestId('pin-submit').click();
  await page.getByTestId('import-file').setInputFiles(resultsFile);
  await page.getByText(/1 yeni seans/).waitFor();
  await page.getByTestId('patient-row').first().click();
  await page.getByRole('button', { name: 'Seanslar' }).click();
  await page.locator('tbody tr').first().click();
  await page.getByText('Hasta notu').waitFor();
  await shot(page, '08-doctor-sessions.png');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await test('doctor: demo data progress charts', async () => {
  const { ctx, page, errors } = await newPage({ storageState: doctorState, viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: shots ? 2 : 1 });
  await page.goto(BASE + '#/doctor');
  await page.fill('#pin', '2468');
  await page.getByTestId('pin-submit').click();
  await page.getByTestId('seed-demo').click();
  await page.getByText('Demo Hasta (Ayşe Y.)').click();
  await page.getByTestId('milestone-flex_120').waitFor();
  await shot(page, '09a-doctor-acl-protocol.png');
  await page.getByRole('button', { name: 'İlerleme' }).click();
  await page.locator('.chart svg').first().waitFor();
  const n = await page.locator('.chart svg').count();
  assert.ok(n >= 2, 'charts ' + n);
  await page.locator('.chart svg').first().hover({ position: { x: 300, y: 80 } });
  await page.locator('.chart .tip').first().waitFor();
  await shot(page, '09-doctor-progress.png');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await test('camera mode: real MediaPipe PoseLandmarker loads and runs on the (fake) camera stream', async () => {
  const { ctx, page, errors } = await newPage();
  await page.goto(BASE + '#/library/heel_slide');
  await page.getByRole('button', { name: /Kamera/ }).click();
  await page.getByTestId('start-session').click();
  await page.getByTestId('calibration-panel').waitFor();
  // The fake camera shows a test pattern (no person): the pipeline must run and report "no person".
  await page.getByText(/Kişi algılanmadı/).first().waitFor({ timeout: 60000 });
  await page.waitForFunction(() => /\d+ fps · [\d.]+ ms · (full|lite)\/(GPU|CPU)/.test(document.querySelector('[data-testid=calib-stats]')?.textContent ?? ''), null, { timeout: 30000 });
  assert.equal(await page.getByTestId('check-person').evaluate((e) => e.classList.contains('ok')), false);
  await page.getByTestId('finish-session').click();
  await page.getByTestId('session-summary').waitFor();
  const relevant = errors.filter((e) => !/WebGL|GL_|gpu|OpenGL|INFO:|W0000|I0000/i.test(e));
  assert.deepEqual(relevant, []);
  await ctx.close();
});

await test('TEST 19 – reference animation plays while the camera analysis keeps counting', async () => {
  const { ctx, page, errors } = await newPage();
  await page.goto(BASE + '#/library/straight_leg_raise');
  await page.getByRole('button', { name: /Sentetik demo/ }).click();
  await page.getByTestId('start-session').click();
  await page.getByTestId('session-running').waitFor({ timeout: 20000 });
  // reference panel is visible and animating (canvas pixels change over time)
  const sample = async () => (await page.locator('.ref-canvas').screenshot()).toString('base64');
  await page.waitForTimeout(800);
  const s1 = await sample();
  await page.waitForTimeout(900);
  const s2 = await sample();
  assert.notEqual(s1, s2, 'reference animation should change');
  await page.waitForFunction(() => Number(document.querySelector('[data-testid=rep-count]')?.firstChild?.textContent) >= 1, null, { timeout: 30000 });
  await page.getByTestId('ref-play').click(); // pausing the video must not pause analysis
  const before = Number(await page.getByTestId('rep-count').evaluate((e) => e.firstChild.textContent));
  await page.waitForFunction((b) => Number(document.querySelector('[data-testid=rep-count]')?.firstChild?.textContent) > b, before, { timeout: 30000 });
  await shot(page, '13-split-screen.png');
  await page.getByTestId('finish-session').click();
  assert.deepEqual(errors.filter((e) => !/WebGL|GPU stall|GL_/i.test(e)), []);
  await ctx.close();
});

await test('TEST 20 – model loading failure is reported to the patient', async () => {
  // service workers would fetch the model themselves and bypass request interception
  const { ctx, page } = await newPage({ serviceWorkers: 'block' });
  await page.route('**/models/*.task', (r) => r.abort('failed'));
  await page.goto(BASE + '#/library/heel_slide');
  await page.getByRole('button', { name: /Kamera/ }).click();
  await page.getByTestId('start-session').click();
  await page.getByTestId('session-error').waitFor({ timeout: 90000 });
  assert.match(await page.getByTestId('session-error').textContent(), /model/i);
  await ctx.close();
});

await test('developer panel: raw vs filtered view, state machine, export', async () => {
  const { ctx, page, errors } = await newPage({ viewport: { width: 1280, height: 1000 }, isMobile: false, hasTouch: false, deviceScaleFactor: shots ? 2 : 1 });
  await page.goto(BASE + '#/debug');
  await page.getByTestId('dbg-start').click();
  await page.waitForFunction(() => /Hareket başladı|Hedef|Başlangıca|Doğru tekrar|Başlangıç pozisyonu doğrulandı|Bekleme/.test(document.querySelector('[data-testid=dbg-state]')?.textContent ?? ''), null, { timeout: 20000 });
  await page.waitForTimeout(4000);
  await shot(page, '14-debug-panel.png');
  await page.selectOption('[data-testid=dbg-view]', 'raw');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'JSON dışa aktar' }).click()]);
  const p = join(root, 'test-results', download.suggestedFilename());
  await download.saveAs(p);
  const rec = JSON.parse(readFileSync(p, 'utf8'));
  assert.equal(rec.kind, 'orthorehab-landmark-recording');
  assert.ok(rec.frames.length > 50);
  assert.equal(rec.frames[0].raw.length, 33);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await browser.close();
server.kill();
writeFileSync(join(root, 'test-results/e2e.json'), JSON.stringify({ date: new Date().toISOString(), results }, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
