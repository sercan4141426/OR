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
// "Bitir" asks for confirmation when the session is not complete
const finishSession = async (page) => {
  await page.getByTestId('finish-session').click();
  const c = page.getByTestId('confirm-finish-yes');
  if (await c.isVisible().catch(() => false)) await c.click();
  else await c.click({ timeout: 1500 }).catch(() => {});
};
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
  await page.waitForFunction(() => Number(document.querySelector('[data-testid=rep-count]')?.textContent) >= 2, null, { timeout: 30000 });
  await shot(page, '03-session-synthetic.png');
  const angle = await page.getByTestId('angle').textContent();
  assert.match(angle, /\d+°|–/);
  await finishSession(page);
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

const DESK = { viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: shots ? 2 : 1 };
const voiceLog = (page) => page.evaluate(() => (window.__orthorehabVoice ?? []).map((x) => x.text));
const waitVoice = (page, re, timeout = 30000) => page.waitForFunction((src) => (window.__orthorehabVoice ?? []).some((x) => new RegExp(src).test(x.text)), re.source, { timeout });
let shared; // storage state shared by "the same device" (doctor + patient demo on one phone)

await test('V3-01/02/19 – two demo doctors log in and only see their own patients', async () => {
  const { ctx, page, errors } = await newPage(DESK);
  await page.goto(BASE + '#/doctor');
  await page.getByTestId('login-dr-sercan').click();
  assert.equal(await page.getByTestId('doctor-name').textContent(), 'Dr. Sercan Oktar');
  const rowsA = await page.getByTestId('patient-row').allTextContents();
  assert.ok(rowsA.some((t) => t.includes('Fatma')) && !rowsA.some((t) => t.includes('Kemal')), 'dr 1 sees only own patients');
  await shot(page, '20-doctor1-patients.png');
  const fatmaHref = await page.getByTestId('patient-row').filter({ hasText: 'Fatma' }).getAttribute('href');
  await page.getByTestId('logout').click();
  await page.goto(BASE + '#/doctor');
  await page.getByTestId('login-dr-demo').click();
  assert.equal(await page.getByTestId('doctor-name').textContent(), 'Dr. Demo');
  const rowsB = await page.getByTestId('patient-row').allTextContents();
  assert.ok(rowsB.some((t) => t.includes('Kemal')) && !rowsB.some((t) => t.includes('Fatma')), 'dr 2 sees only own patients');
  await page.goto(BASE + fatmaHref);
  await page.getByTestId('not-your-patient').waitFor();
  await page.goto(BASE + '#/doctor');
  await page.getByTestId('logout').click();
  shared = await ctx.storageState();
  assert.deepEqual(errors, []);
  await ctx.close();
});

let newPatientId = '';
await test('V3-03/04 – new patient registers and chooses a doctor (pending until approved)', async () => {
  const { ctx, page, errors } = await newPage({ storageState: shared });
  await page.goto(BASE + '#/patient');
  await page.getByTestId('patient-register').click();
  await page.fill('#rg-name', 'Test Hasta (E2E)');
  await page.fill('#rg-age', '66');
  await page.selectOption('#rg-type', 'tka');
  const d = new Date(Date.now() - 3 * 86400000);
  await page.fill('#rg-date', `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
  await page.selectOption('#rg-side', 'right');
  await shot(page, '21-patient-register.png');
  await page.getByTestId('choose-dr-sercan').click();
  await page.getByTestId('consent').check();
  await page.getByTestId('register-submit').click();
  await page.getByTestId('patient-pending').waitFor();
  newPatientId = page.url().split('/').pop();
  await shot(page, '22-patient-pending.png');
  shared = await ctx.storageState();
  assert.deepEqual(errors, []);
  await ctx.close();
});

await test('V3-05/06/07 – doctor approves the request, edits weekly targets and approves the programme', async () => {
  const { ctx, page, errors } = await newPage({ ...DESK, storageState: shared });
  await page.goto(BASE + '#/doctor');
  await page.getByTestId('login-dr-sercan').click();
  await page.getByTestId('tab-requests').click();
  await page.getByTestId('request-row').filter({ hasText: 'Test Hasta (E2E)' }).getByTestId('approve-patient').click();
  await page.goto(BASE + `#/doctor/patient/${newPatientId}`);
  await page.getByTestId('create-program').click();
  assert.match(await page.getByTestId('program-status').textContent(), /Doktor onayı bekliyor/);
  await page.getByTestId('edit-program').click();
  await page.getByTestId('ex-target-1-heel_slide').fill('55');
  await page.getByTestId('ex-max-1-heel_slide').fill('65');
  await page.getByTestId('target-max-1').fill('55');
  await page.getByTestId('save-program').click();
  await page.getByTestId('approve-program').click();
  await page.getByTestId('activate-program').click();
  assert.match(await page.getByTestId('program-status').textContent(), /Aktif/);
  await shot(page, '23-doctor-program.png');
  shared = await ctx.storageState();
  assert.deepEqual(errors, []);
  await ctx.close();
});

await test('V3-08/12/13/14 – patient sees the approved programme; voice assistant reads the doctor targets', async () => {
  const { ctx, page, errors } = await newPage({ storageState: shared });
  await page.goto(BASE + `?debug=1#/patient/${newPatientId}`);
  await page.getByTestId('program-week').waitFor();
  assert.equal(await page.getByTestId('target-flexion').textContent(), '0–55°');
  assert.ok((await page.getByTestId('system-message').allTextContents()).some((t) => /programınız hazır/.test(t)));
  await shot(page, '24-patient-program.png');
  await page.getByTestId('assignment-card').filter({ hasText: 'Topuk Kaydırma' }).getByTestId('start-assignment').click();
  await page.getByTestId('voice-activate').click();
  await page.waitForFunction(() => ['tts', 'clips'].includes(document.querySelector('[data-testid=voice-state]')?.dataset.state), null, { timeout: 8000 });
  await page.getByRole('button', { name: /Sentetik demo/ }).click();
  await page.getByTestId('start-session').click();
  await page.getByTestId('session-running').waitFor({ timeout: 20000 });
  await waitVoice(page, /birinci haftasındasınız/);
  await waitVoice(page, /hedefi 55 derece/);
  await waitVoice(page, /Sağ bacağınızı yavaşça hareket ettirin/);
  await waitVoice(page, /Hedef açınıza ulaştınız/, 40000);
  await page.waitForFunction(() => Number(document.querySelector('[data-testid=rep-count]')?.textContent) >= 2, null, { timeout: 40000 });
  await finishSession(page);
  await page.getByTestId('save-session').click();
  await page.getByTestId('saved-ok').waitFor();
  shared = await ctx.storageState();
  assert.deepEqual(errors, []);
  await ctx.close();
});

await test('V3-09/10/11 – live camera area dominates; small PiP reference; notices do not cover the image', async () => {
  const { ctx, page, errors } = await newPage();
  await page.goto(BASE + '#/library/heel_slide');
  await page.getByRole('button', { name: /Sentetik demo/ }).click();
  await page.getByTestId('start-session').click();
  await page.getByTestId('calibration-panel').waitFor();
  await page.waitForTimeout(500);
  const geo = await page.evaluate(() => {
    const st = document.querySelector('[data-testid=camera-stage]').getBoundingClientRect();
    const pip = document.querySelector('[data-testid=pip-window]').getBoundingClientRect();
    // calibration may already be finished (synthetic, ~1.5 s): then there is no panel to measure
    const cal = document.querySelector('[data-testid=calibration-panel]')?.getBoundingClientRect() ?? { width: 0, height: 0 };
    return { stageH: st.height, vh: innerHeight, stageA: st.width * st.height, pipA: pip.width * pip.height, calA: cal.width * cal.height, pipRight: Math.round(st.right - pip.right), pipTop: Math.round(pip.top - st.top) };
  });
  assert.ok(geo.stageH / geo.vh >= 0.8, `camera stage ${(geo.stageH / geo.vh).toFixed(2)} of the screen`);
  assert.ok(geo.pipA / geo.stageA < 0.2, `PiP is small (${(geo.pipA / geo.stageA).toFixed(2)})`);
  assert.ok(geo.pipRight < 20 && geo.pipTop < 20, 'PiP top-right');
  assert.ok(geo.calA / geo.stageA < 0.15, `calibration notice is compact (${(geo.calA / geo.stageA).toFixed(2)})`);
  await page.getByTestId('session-running').waitFor({ timeout: 20000 });
  await page.waitForFunction(() => Number(document.querySelector('[data-testid=rep-count]')?.textContent) >= 1, null, { timeout: 30000 });
  await page.getByTestId('pip-size').click();
  await page.getByTestId('pip-hide').click();
  await page.getByTestId('pip-show').click();
  await page.getByTestId('pip-window').waitFor();
  await shot(page, '25-session-v3.png');
  const fb = await page.evaluate(() => { const f = document.querySelector('[data-testid=feedback]'); const st = document.querySelector('[data-testid=camera-stage]').getBoundingClientRect(); return f ? (f.getBoundingClientRect().height * f.getBoundingClientRect().width) / (st.width * st.height) : 0; });
  assert.ok(fb < 0.12, 'feedback strip small');
  await finishSession(page);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await test('V3-15 – safety limit exceeded triggers a safety warning (synthetic overshoot)', async () => {
  const { ctx, page, errors } = await newPage({ storageState: shared });
  await page.goto(BASE + `?debug=1#/patient/${newPatientId}`);
  await page.getByTestId('assignment-card').filter({ hasText: 'Topuk Kaydırma' }).getByTestId('start-assignment').click();
  await page.getByTestId('voice-activate').click();
  await page.getByRole('button', { name: /Sentetik demo/ }).click();
  await page.getByRole('checkbox', { name: /Hatalı hareket/ }).check();
  await page.getByTestId('start-session').click();
  await page.getByTestId('session-running').waitFor({ timeout: 20000 });
  await waitVoice(page, /hareket sınırını aşmayın|Hareket sınırı aşıldı/, 40000);
  await page.getByTestId('safety-stop').waitFor({ timeout: 30000 });
  await shot(page, '26-safety-stop.png');
  assert.deepEqual(errors, []);
  await ctx.close();
});

await test('V3-16/17/18 – doctor changes the target; new version reaches the patient; result visible to the doctor', async () => {
  const { ctx, page, errors } = await newPage({ ...DESK, storageState: shared });
  await page.goto(BASE + '#/doctor');
  await page.getByTestId('login-dr-sercan').click();
  await page.goto(BASE + `#/doctor/patient/${newPatientId}`);
  await page.getByTestId('ptab-compare').click();
  await page.getByTestId('weekly-table').waitFor();
  assert.ok((await page.getByTestId('weekly-table').textContent()).match(/\d+°/), 'measured value in doctor panel');
  await page.getByTestId('target-vs-actual').waitFor();
  await shot(page, '27-doctor-compare.png');
  await page.getByTestId('ptab-rehab').click();
  await page.getByTestId('edit-program').click();
  await page.getByTestId('ex-target-1-heel_slide').fill('60');
  await page.getByTestId('change-note').fill('Fleksiyon hedefi 60° oldu');
  await page.getByTestId('save-program').click();
  assert.match(await page.getByTestId('program-status').textContent(), /Taslak · sürüm 2/);
  await page.getByTestId('approve-program').click();
  await page.getByTestId('activate-program').click();
  await page.getByTestId('ptab-messages').click();
  await page.getByTestId('message-text').fill('Bugün egzersizlerinizi daha yavaş yapın.');
  await page.getByTestId('send-message').click();
  shared = await ctx.storageState();
  await ctx.close();
  const p2 = await newPage({ storageState: shared });
  await p2.page.goto(BASE + `?debug=1#/patient/${newPatientId}`);
  await p2.page.getByTestId('program-week').waitFor();
  assert.ok((await p2.page.getByTestId('system-message').allTextContents()).some((t) => /sürüm 2/.test(t) && /60/.test(t)));
  assert.ok((await p2.page.getByTestId('doctor-message').allTextContents()).some((t) => /daha yavaş/.test(t)));
  assert.match(await p2.page.getByTestId('assignment-card').filter({ hasText: 'Topuk Kaydırma' }).textContent(), /hedef 60°/);
  await shot(p2.page, '28-patient-update.png');
  assert.deepEqual([...errors, ...p2.errors], []);
  await p2.ctx.close();
});

await test('camera mode: real MediaPipe PoseLandmarker loads and runs on the (fake) camera stream', async () => {
  const { ctx, page, errors } = await newPage();
  await page.goto(BASE + '?debug=1#/library/heel_slide');
  await page.getByRole('button', { name: /Kamera/ }).click();
  await page.getByTestId('start-session').click();
  await page.getByTestId('calibration-panel').waitFor();
  await page.waitForFunction(() => { const v = document.querySelector('[data-testid=camera-stage] video'); return v && v.readyState >= 2 && v.videoWidth > 0; }, null, { timeout: 30000 });
  await page.waitForFunction(() => /\d+ fps · [\d.]+ ms · (full|lite)\/(GPU|CPU)/.test(document.querySelector('[data-testid=dev-stats]')?.textContent ?? ''), null, { timeout: 60000 });
  assert.match(await page.getByTestId('check-todo').textContent(), /Kameranın karşısına geçin/);
  await finishSession(page);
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
  await page.waitForFunction(() => Number(document.querySelector('[data-testid=rep-count]')?.textContent) >= 1, null, { timeout: 30000 });
  await page.getByTestId('ref-play').click(); // pausing the video must not pause analysis
  const before = Number(await page.getByTestId('rep-count').textContent());
  await page.waitForFunction((b) => Number(document.querySelector('[data-testid=rep-count]')?.textContent) > b, before, { timeout: 30000 });
  await shot(page, '13-split-screen.png');
  await finishSession(page);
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
