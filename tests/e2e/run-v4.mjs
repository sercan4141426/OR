/**
 * V4 scenario suite: TEST 01–25 from the overnight specification.
 *
 * Environment: headless Chromium, fake camera (Chromium test pattern), SwiftShader GL, and a
 * FAKE speech recogniser injected into the page (returns scripted Turkish transcripts) so the
 * assistant chain "speech-to-text result -> intent -> grounded answer -> speech output -> app
 * action" can be exercised automatically. Real microphones, real speech recognition quality,
 * real cameras and real patients are NOT tested here: those items are reported as
 * MANUAL VALIDATION REQUIRED, never as passed.
 *
 *   npm run build && node tests/e2e/run-v4.mjs
 */
import { chromium, devices } from 'playwright';
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const PORT = 4183;
const BASE = `http://localhost:${PORT}/`;
const shotDir = join(root, 'docs/screenshots/v4');
mkdirSync(shotDir, { recursive: true });
mkdirSync(join(root, 'test-results'), { recursive: true });

const server = spawn(process.execPath, [join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'pipe' });
await new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error('preview server timeout')), 20000);
  server.stdout.on('data', (d) => String(d).includes(String(PORT)) && (clearTimeout(t), res()));
});
const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
const phone = { ...devices['Pixel 7'], deviceScaleFactor: 1 };
const DESK = { viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 };

// Scripted speech recogniser: window.__sr.queue holds the next transcripts.
const FAKE_SR = () => {
  window.__sr = { queue: [], mode: 'ok', starts: 0 };
  class FakeSR {
    constructor() {
      this.lang = '';
      this.continuous = false;
      this.interimResults = false;
    }
    start() {
      window.__sr.starts++;
      setTimeout(() => {
        if (window.__sr.mode === 'denied') {
          this.onerror?.({ error: 'not-allowed' });
          this.onend?.();
          return;
        }
        const t = window.__sr.queue.shift();
        if (!t) {
          this.onend?.();
          return;
        }
        const res = [[{ transcript: t }]];
        res[0].isFinal = true;
        this.onresult?.({ results: res, resultIndex: 0 });
        this.onend?.();
      }, 300);
    }
    stop() {}
    abort() {}
  }
  window.SpeechRecognition = FakeSR;
  window.webkitSpeechRecognition = FakeSR;
};

// "Bitir" asks for confirmation when the session is not complete
const finishSession = async (page) => {
  await page.getByTestId('finish-session').click();
  const c = page.getByTestId('confirm-finish-yes');
  if (await c.isVisible().catch(() => false)) await c.click();
  else await c.click({ timeout: 1500 }).catch(() => {});
};
const results = [];
async function test(id, name, fn, { manual } = {}) {
  const t0 = Date.now();
  try {
    const note = (await fn()) ?? '';
    results.push({ id, name, status: 'PASS', manual: manual ?? null, note, ms: Date.now() - t0 });
    console.log(`  ✓ ${id} ${name}${manual ? '  [+ MANUAL: ' + manual + ']' : ''}${note ? ' — ' + note : ''}`);
  } catch (e) {
    try {
      if (lastPage && !lastPage.isClosed()) {
        await lastPage.screenshot({ path: join(root, `test-results/fail-${id.replace(' ', '')}.png`) });
        console.log('    PAGE:', (await lastPage.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 400));
      }
    } catch {
      /* ignore */
    }
    results.push({ id, name, status: 'FAIL', manual: manual ?? null, note: String(e?.message ?? e).split('\n')[0], ms: Date.now() - t0 });
    console.log(`  ✗ ${id} ${name}\n    ${String(e?.message ?? e).split('\n').slice(0, 3).join('\n    ')}`);
  }
}
function manualOnly(id, name, why) {
  results.push({ id, name, status: 'MANUAL VALIDATION REQUIRED', manual: why, note: '', ms: 0 });
  console.log(`  ⚠ ${id} ${name} — MANUAL VALIDATION REQUIRED: ${why}`);
}
let lastPage = null;
async function newPage(ctxOpts = {}) {
  const ctx = await browser.newContext({ ...phone, permissions: ['camera', 'microphone'], serviceWorkers: 'block', ...ctxOpts });
  await ctx.addInitScript(FAKE_SR);
  const page = await ctx.newPage();
  lastPage = page;
  const errors = [];
  const failedRequests = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && !/WebGL|GL_|gpu|OpenGL|INFO:|W0000|I0000|speech|audio|play\(\)/i.test(m.text()) && errors.push(m.text()));
  page.on('requestfailed', (r) => failedRequests.push(r.url()));
  return { ctx, page, errors, failedRequests };
}
const shot = (page, name) => page.screenshot({ path: join(shotDir, name) });
const ask = async (page, text, expect, timeout = 15000) => {
  await page.evaluate((t) => window.__sr.queue.push(t), text);
  await page.getByTestId('assistant-mic').first().click();
  await page.waitForFunction(
    ([src]) => new RegExp(src).test(document.querySelector('[data-testid=assistant-answer]')?.textContent ?? ''),
    [expect.source],
    { timeout },
  );
  return page.getByTestId('assistant-answer').first().textContent();
};
// the doctor session lives in sessionStorage (per tab): log in again in each new context
const loginDoctor = async (page) => {
  await page.goto(BASE + '#/doctor');
  await page.getByTestId(`login-${doctorId}`).click();
  await page.getByTestId('doc-login-pin').fill(PIN);
  await page.getByTestId('doc-login-submit').click();
  await page.getByTestId('doctor-name').waitFor();
};
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

let shared; // one device: doctor + patient demo
let patientId = '';
let doctorId = '';
const PIN = '4826';

console.log('V4 scenario tests (TEST 01–25)');

await test('TEST 01', 'Yeni doktor kaydı', async () => {
  const { ctx, page, errors } = await newPage(DESK);
  await page.goto(BASE + '#/doctor');
  await page.getByTestId('doctor-register').click();
  await page.getByTestId('doc-name').fill('Ayla Test');
  await page.getByTestId('doc-focus').fill('Diz cerrahisi');
  await page.getByTestId('doc-pin').fill(PIN);
  await page.getByTestId('doc-pin2').fill(PIN);
  await page.getByTestId('doc-register-submit').click();
  assert.equal(await page.getByTestId('doctor-name').textContent(), 'Dr. Ayla Test');
  doctorId = await page.evaluate(() => JSON.parse(localStorage.getItem('orthorehab.doctors'))[0].id);
  await page.getByTestId('logout').click();
  await page.goto(BASE + '#/doctor');
  await page.getByTestId(`login-${doctorId}`).click();
  await page.getByTestId('doc-login-pin').fill('0000');
  await page.getByTestId('doc-login-submit').click();
  await page.getByText('PIN hatalı.').waitFor();
  await page.getByTestId('doc-login-pin').fill(PIN);
  await page.getByTestId('doc-login-submit').click();
  assert.equal(await page.getByTestId('doctor-name').textContent(), 'Dr. Ayla Test');
  shared = await ctx.storageState();
  assert.deepEqual(errors, []);
  await ctx.close();
  return 'kayıt + yanlış PIN reddi + doğru PIN girişi';
}, { manual: 'gerçek kimlik/diploma doğrulaması yok (sunucu gerekir)' });

await test('TEST 02', 'Yeni hasta kaydı ve doktor seçimi', async () => {
  const { ctx, page, errors } = await newPage({ storageState: shared });
  await page.goto(BASE + '#/patient');
  await page.getByTestId('patient-register').click();
  await page.fill('#rg-name', 'Sentetik Hasta V4');
  await page.fill('#rg-age', '70');
  await page.selectOption('#rg-type', 'tka');
  await page.fill('#rg-date', ymd(new Date(Date.now() - 10 * 86400000)));
  await page.selectOption('#rg-side', 'right');
  await page.getByTestId(`choose-${doctorId}`).click();
  await page.getByTestId('register-submit').click();
  await page.getByText(/aydınlatma metnini onaylayın/).waitFor(); // no registration without consent
  await page.getByTestId('consent').check();
  await page.getByTestId('register-submit').click();
  await page.getByTestId('patient-pending').waitFor();
  assert.match(await page.getByTestId('my-access-code').textContent(), /Erişim kodunuz: [A-Z0-9]{6}/);
  patientId = page.url().split('/').pop();
  shared = await ctx.storageState();
  assert.deepEqual(errors, []);
  await ctx.close();
  return 'aydınlatma onayı olmadan kayıt engellendi; yeni kayıtlı doktor seçilebildi; durum: onay bekliyor';
});

await test('TEST 03', 'Doktorun hastayı onaylayıp egzersiz ataması', async () => {
  const { ctx, page, errors } = await newPage({ ...DESK, storageState: shared });
  await page.goto(BASE + '#/doctor');
  await page.getByTestId(`login-${doctorId}`).click();
  await page.getByTestId('doc-login-pin').fill(PIN);
  await page.getByTestId('doc-login-submit').click();
  await page.getByTestId('tab-requests').click();
  await page.getByTestId('request-row').filter({ hasText: 'Sentetik Hasta V4' }).getByTestId('approve-patient').click();
  await page.goto(BASE + `#/doctor/patient/${patientId}`);
  await page.getByTestId('create-program').click();
  shared = await ctx.storageState();
  assert.deepEqual(errors, []);
  await ctx.close();
});

await test('TEST 04', 'Haftalık hareket açıklığı hedefinin belirlenmesi (doğrulama dahil)', async () => {
  const { ctx, page, errors } = await newPage({ ...DESK, storageState: shared });
  await loginDoctor(page);
  await page.goto(BASE + `#/doctor/patient/${patientId}`);
  await page.getByTestId('edit-program').click();
  // contradictory values are blocked
  await page.getByTestId('ex-target-2-heel_slide').fill('110');
  await page.getByTestId('ex-max-2-heel_slide').fill('100');
  await page.getByTestId('program-issues').waitFor();
  assert.ok(await page.getByTestId('save-program').isDisabled(), 'target > limit must block saving');
  await page.getByTestId('ex-target-2-heel_slide').fill('85');
  await page.getByTestId('ex-target-1-heel_slide').fill('70');
  await page.getByTestId('ex-max-1-heel_slide').fill('80');
  await page.getByTestId('save-program').click();
  await page.getByTestId('approve-program').click();
  await page.getByTestId('activate-program').click();
  assert.match(await page.getByTestId('program-status').textContent(), /Aktif/);
  await shot(page, '04-doctor-program.png');
  shared = await ctx.storageState();
  assert.deepEqual(errors, []);
  await ctx.close();
  return 'hedef>sınır kaydı engellendi; 1. hafta 70°/≤80° onaylandı';
});

await test('TEST 05', 'Hastanın egzersizi açması (örnek hareket hızlı görünür)', async () => {
  const { ctx, page, errors } = await newPage({ storageState: shared });
  await page.goto(BASE + `?debug=1#/patient/${patientId}`);
  await page.getByTestId('assignment-card').filter({ hasText: 'Topuk Kaydırma' }).getByTestId('start-assignment').click();
  const t0 = Date.now();
  await page.waitForFunction(() => document.querySelector('.ref-canvas')?.getAttribute('data-ready') === '1', null, { timeout: 15000 });
  const ms = Date.now() - t0;
  await shot(page, '05-exercise-setup.png');
  assert.deepEqual(errors, []);
  await ctx.close();
  return `örnek hareketin ilk karesi ${ms} ms (headless)`;
});

await test('TEST 06', 'Kamera ve mikrofon izinleri (izin verildi)', async () => {
  const { ctx, page, errors } = await newPage({ storageState: shared });
  await page.goto(BASE + `?debug=1#/patient/${patientId}`);
  await page.getByTestId('assignment-card').filter({ hasText: 'Topuk Kaydırma' }).getByTestId('start-assignment').click();
  await page.getByRole('button', { name: /^Kamera$/ }).click().catch(() => {});
  await page.getByTestId('start-session').click();
  await page.waitForFunction(() => { const v = document.querySelector('[data-testid=camera-stage] video'); return v && v.videoWidth > 0; }, null, { timeout: 30000 });
  const a = await ask(page, 'kaç tekrarım kaldı', /tekrar kaldı/);
  assert.deepEqual(errors, []);
  await ctx.close();
  return `kamera açıldı; sahte mikrofon/tanıma ile cevap: "${a.slice(0, 60)}…"`;
}, { manual: 'gerçek iPhone Safari / Android Chrome izin diyalogları' });

await test('TEST 07', 'Anatomik noktaların algılanması (gerçek MediaPipe, sahte kamera akışı)', async () => {
  const { ctx, page, errors } = await newPage({ storageState: shared });
  await page.goto(BASE + `?debug=1#/library/heel_slide`);
  await page.getByRole('button', { name: /^Kamera$/ }).click().catch(() => {});
  await page.getByTestId('start-session').click();
  await page.waitForFunction(() => /[1-9]\d* fps · [\d.]+ ms · (full|lite)\/(GPU|CPU)/.test(document.querySelector('[data-testid=dev-stats]')?.textContent ?? ''), null, { timeout: 60000 });
  await page.waitForTimeout(3000);
  const dev = await page.getByTestId('dev-stats').textContent();
  await ctx.close();
  assert.deepEqual(errors, []);
  return `model çalışıyor: ${dev}. Gerçek insan görüntüsünde doğruluk: npm run e2e:real (fotoğraf testi)`;
}, { manual: 'gerçek kişide ve gerçek telefonda landmark kalitesi' });

const unit = (pattern, files) => {
  const r = spawnSync(process.execPath, [join(root, 'node_modules/vitest/vitest.mjs'), 'run', ...files, '-t', pattern], { cwd: root, encoding: 'utf8' });
  const m = (r.stdout + r.stderr).match(/Tests\s+(?:(\d+) failed \| )?(\d+) passed/);
  assert.ok(r.status === 0 && m, `unit tests failed:\n${(r.stdout + r.stderr).slice(-800)}`);
  return `${m[2]} sentetik birim testi geçti`;
};

await test('TEST 08', 'Sağ bacak sabitken sol bacağın hareketi (sentetik)', async () => unit('TEST 15|TEST 14|planted feet|leakage|contralateral', ['tests/unit/engine.test.ts', 'tests/unit/realdevice.test.ts']), { manual: 'gerçek kişide sabit bacakta yapay açı değişimi ölçümü' });
await test('TEST 09', 'Sol bacak sabitken sağ bacağın hareketi (sentetik)', async () => unit('L/R identity|counts reps, contralateral foot stays still|TEST 14', ['tests/unit/engine.test.ts', 'tests/unit/realdevice.test.ts']), { manual: 'gerçek kişide' });

await test('TEST 10', 'Hastanın doğru egzersiz yapması (sentetik hasta)', async () => {
  const { ctx, page, errors } = await newPage({ storageState: shared });
  await page.goto(BASE + `?debug=1#/patient/${patientId}`);
  await page.getByTestId('assignment-card').filter({ hasText: 'Topuk Kaydırma' }).getByTestId('start-assignment').click();
  await page.getByRole('button', { name: /Sentetik demo/ }).click();
  await page.getByTestId('start-session').click();
  await page.getByTestId('session-running').waitFor({ timeout: 20000 });
  await page.waitForFunction(() => Number(document.querySelector('[data-testid=rep-count]')?.textContent) >= 2, null, { timeout: 45000 });
  const txt = await page.locator('.s3-bottom .cnt').textContent();
  await shot(page, '10-exercise-running.png');
  assert.match(txt, /✔ [1-9]/);
  // save the session for TEST 19
  await finishSession(page);
  await page.getByTestId('save-session').click();
  await page.getByTestId('saved-ok').waitFor();
  shared = await ctx.storageState();
  assert.deepEqual(errors, []);
  await ctx.close();
  return txt.replace(/\s+/g, ' ').trim();
});

await test('TEST 11', 'Hastanın yanlış egzersiz yapması (sentetik: sınır aşımı)', async () => {
  const { ctx, page, errors } = await newPage({ storageState: shared });
  await page.goto(BASE + `?debug=1#/patient/${patientId}`);
  await page.getByTestId('assignment-card').filter({ hasText: 'Topuk Kaydırma' }).getByTestId('start-assignment').click();
  await page.getByRole('button', { name: /Sentetik demo/ }).click();
  await page.getByRole('checkbox', { name: /Hatalı hareket/ }).check();
  await page.getByTestId('start-session').click();
  await page.getByTestId('safety-stop').waitFor({ timeout: 45000 });
  assert.match(await page.getByTestId('safety-stop').textContent(), /Hareket sınırı aşıldı/);
  assert.deepEqual(errors, []);
  await ctx.close();
  return 'güvenlik durdurması gösterildi';
});

await test('TEST 12', 'Eksik tekrar tam sayılmaz (sentetik)', async () => unit('partial|TEST 16', ['tests/unit/engine.test.ts', 'tests/unit/analyzer.test.ts']));
await test('TEST 13', 'Hasta kameradan çıkınca ölçüm durur (sentetik)', async () => unit('TEST 08|frame exit|invisib', ['tests/unit/engine.test.ts']));

await test('TEST 14', 'Hastanın sesli asistana soru sorması (sahte konuşma tanıma)', async () => {
  const { ctx, page, errors } = await newPage({ storageState: shared });
  await page.goto(BASE + `?debug=1#/patient/${patientId}`);
  await page.getByTestId('assignment-card').filter({ hasText: 'Topuk Kaydırma' }).getByTestId('start-assignment').click();
  const answers = [];
  answers.push(await ask(page, 'Bu hareketi nasıl yapacağım?', /Topuk Kaydırma[^:]*:/));
  answers.push(await ask(page, 'Dizimi kaç derece bükmeliyim?', /70 derece.*80 dereceyi geçmeyin/));
  answers.push(await ask(page, 'Kaç tekrar yapmam gerekiyor', /tekrar istedi/));
  answers.push(await ask(page, 'Doktorum bana hangi egzersizleri verdi', /egzersiz verdi/));
  // a question containing "başla" must not start the camera session (UX review, critical)
  answers.push(await ask(page, 'Koşuya ne zaman başlayabilirim?', /doktorunuz/));
  assert.equal(await page.getByTestId('start-session').count(), 1, 'still on the setup screen');
  // typed alternative (no microphone)
  await page.getByTestId('assistant-type-toggle').first().click();
  await page.getByTestId('assistant-input').fill('ilaç alabilir miyim');
  await page.getByTestId('assistant-send').click();
  await page.waitForFunction(() => /tanı koyamam/.test(document.querySelector('[data-testid=assistant-answer]')?.textContent ?? ''));
  await shot(page, '14-assistant-answer.png');
  const log = await page.evaluate(() => window.__orthorehabDialog);
  assert.deepEqual(errors, []);
  await ctx.close();
  const ms = log.map((x) => x.answerMs);
  return `6/6 soru doğru cevaplandı ("koşuya ne zaman başlayabilirim" oturumu başlatmadı); cevap hazırlama süresi ${Math.min(...ms)}–${Math.max(...ms)} ms`;
}, { manual: 'gerçek Türkçe konuşma tanıma doğruluğu (gürültü, aksan, yaşlı ses)' });

await test('TEST 15', 'Sesli asistanın cevap vermesi (ses çıkışı kuyruğa giriyor)', async () => {
  const { ctx, page, errors } = await newPage({ storageState: shared });
  await page.goto(BASE + `?debug=1#/patient/${patientId}`);
  await ask(page, 'bugünkü egzersizlerimi tamamladım mı', /tamamladınız|Kalanlar/);
  await page.waitForFunction(() => (window.__orthorehabVoice ?? []).some((x) => /tamamladınız|Kalanlar/.test(x.text)), null, { timeout: 8000 });
  const st = await page.evaluate(() => window.__orthorehabDialog.at(-1));
  assert.deepEqual(errors, []);
  await ctx.close();
  return `cevap seslendirme kuyruğuna girdi${st.speechStartMs ? `; ses başlama ${st.speechStartMs} ms` : ' (headless ses motoru başlama zamanı bildirmedi)'}`;
}, { manual: 'hoparlörden gerçek Türkçe ses ve anlaşılırlık' });

await test('TEST 16', 'Sesli komutla egzersizin durdurulması', async () => {
  const { ctx, page, errors } = await newPage({ storageState: shared });
  await page.goto(BASE + `?debug=1#/patient/${patientId}`);
  await page.getByTestId('assignment-card').filter({ hasText: 'Topuk Kaydırma' }).getByTestId('start-assignment').click();
  await page.getByRole('button', { name: /Sentetik demo/ }).click();
  await page.getByTestId('start-session').click();
  await page.getByTestId('session-running').waitFor({ timeout: 20000 });
  await ask(page, 'durdur', /duraklattım/);
  await page.getByText('⏸ Duraklatıldı').waitFor();
  const n1 = await page.getByTestId('rep-count').textContent();
  await page.waitForTimeout(4000);
  assert.equal(await page.getByTestId('rep-count').textContent(), n1, 'no counting while paused');
  // TEST 17 in the same session
  await ask(page, 'devam et', /Devam ediyoruz/);
  await page.getByText('⏸ Duraklatıldı').waitFor({ state: 'detached' });
  await page.waitForFunction((n) => Number(document.querySelector('[data-testid=rep-count]')?.textContent) > Number(n), n1, { timeout: 40000 });
  assert.deepEqual(errors, []);
  await ctx.close();
  return 'duraklatıldı, sayım durdu; "devam et" ile sayım sürdü (TEST 17 dahil)';
});
results.push({ ...results.at(-1), id: 'TEST 17', name: 'Sesli komutla egzersizin devam ettirilmesi', note: 'TEST 16 ile aynı oturumda doğrulandı' });
console.log(`  ${results.at(-1).status === 'PASS' ? '✓' : '✗'} TEST 17 (TEST 16 içinde)`);

await test('TEST 18', 'Hastanın ağrı / kırmızı bayrak bildirmesi', async () => {
  const { ctx, page, errors } = await newPage({ storageState: shared });
  await page.goto(BASE + `?debug=1#/patient/${patientId}`);
  await page.getByTestId('assignment-card').filter({ hasText: 'Topuk Kaydırma' }).getByTestId('start-assignment').click();
  await page.getByRole('button', { name: /Sentetik demo/ }).click();
  await page.getByTestId('start-session').click();
  await page.getByTestId('session-running').waitFor({ timeout: 20000 });
  await ask(page, 'dizim ağrıyor', /sıfır ile on/);
  await page.getByText('⏸ Duraklatıldı').waitFor();
  await page.evaluate(() => window.__sr.queue.push('baldırım şişti ve çok ağrıyor'));
  await page.getByTestId('assistant-mic').first().click();
  await page.getByTestId('safety-stop').waitFor({ timeout: 10000 });
  assert.match(await page.getByTestId('safety-stop').textContent(), /Egzersiz durduruldu/);
  await shot(page, '18-red-flag.png');
  // speech-independent reporting: "⚠ Bir sorun var" on the home screen
  await page.goto(BASE + `?debug=1#/patient/${patientId}`);
  await page.getByTestId('concern-button').first().click();
  await page.getByTestId('concern-option').filter({ hasText: 'Ateş' }).click();
  await page.getByText(/Doktorunuza bildirim gönderildi/).first().waitFor();
  shared = await ctx.storageState();
  await ctx.close();
  // the treating doctor sees the alert, another doctor does not
  const d = await newPage({ ...DESK, storageState: shared });
  await d.page.goto(BASE + '#/doctor');
  await d.page.getByTestId(`login-${doctorId}`).click();
  await d.page.getByTestId('doc-login-pin').fill(PIN);
  await d.page.getByTestId('doc-login-submit').click();
  await d.page.getByTestId('doctor-alerts').waitFor();
  assert.match(await d.page.getByTestId('doctor-alerts').textContent(), /baldırım şişti/);
  assert.match(await d.page.getByTestId('doctor-alerts').textContent(), /Bir sorun var düğmesi\) Ateş/);
  await shot(d.page, '18-doctor-alert.png');
  await d.page.getByTestId('logout').click();
  await d.page.goto(BASE + '#/doctor');
  await d.page.getByTestId('login-dr-demo').click();
  assert.equal(await d.page.getByTestId('doctor-alerts').count(), 0);
  assert.deepEqual([...errors, ...d.errors], []);
  await d.ctx.close();
  return 'ağrı → puan istendi + duraklatıldı; kırmızı bayrak (ses ve ⚠ düğmesi) → durdurma + yalnız tedavi eden doktora uyarı';
});

await test('TEST 19', 'Egzersiz raporunun doktor paneline ulaşması', async () => {
  const { ctx, page, errors } = await newPage({ ...DESK, storageState: shared });
  await page.goto(BASE + '#/doctor');
  await page.getByTestId(`login-${doctorId}`).click();
  await page.getByTestId('doc-login-pin').fill(PIN);
  await page.getByTestId('doc-login-submit').click();
  await page.goto(BASE + `#/doctor/patient/${patientId}`);
  await page.getByText(/Topuk Kaydırma/).first().waitFor();
  const body = await page.locator('body').innerText();
  assert.match(body, /seans|Seans/);
  assert.deepEqual(errors, []);
  await ctx.close();
  return 'aynı cihazda kaydedilen seans doktor sayfasında';
}, { manual: 'farklı cihazlar arası aktarım sunucu gerektirir (bkz. CLINICAL_SAFETY_REPORT R4)' });

await test('TEST 20', 'Yavaş internet bağlantısı (~400 kbps, 400 ms)', async () => {
  const { ctx, page, errors } = await newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: 50000, uploadThroughput: 50000 });
  const t0 = Date.now();
  await page.goto(BASE, { timeout: 120000 });
  await page.getByTestId('role-patient').waitFor({ timeout: 120000 });
  const home = Date.now() - t0;
  await page.goto(BASE + '#/library/heel_slide');
  const t1 = Date.now();
  await page.waitForFunction(() => document.querySelector('.ref-canvas')?.getAttribute('data-ready') === '1', null, { timeout: 120000 });
  const ref = Date.now() - t1;
  assert.deepEqual(errors, []);
  await ctx.close();
  return `ana sayfa ${(home / 1000).toFixed(1)} sn, örnek hareket +${(ref / 1000).toFixed(1)} sn (ilk ziyaret, önbellek yok)`;
}, { manual: 'gerçek mobil ağ; ikinci ziyarette SW önbelleği' });

await test('TEST 21', 'Mobil cihaz kullanımı (Pixel 7 görünümü, dokunma hedefleri)', async () => {
  const { ctx, page, errors } = await newPage({ storageState: shared });
  await page.goto(BASE + `?debug=1#/patient/${patientId}`);
  await page.getByTestId('assistant-mic').waitFor();
  const small = await page.evaluate(() => [...document.querySelectorAll('button, a.button, input, select')].filter((e) => e.offsetParent).map((e) => ({ t: (e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 30), h: e.getBoundingClientRect().height, w: e.getBoundingClientRect().width })).filter((r) => r.h < 44 || r.w < 44));
  await shot(page, '21-patient-home-mobile.png');
  await ctx.close();
  assert.deepEqual(errors, []);
  return small.length ? `44 px altı hedef: ${small.length} (${small.slice(0, 4).map((x) => x.t).join(', ')})` : 'tüm dokunma hedefleri ≥ 44 px';
}, { manual: 'gerçek iPhone/Android, yaşlı kullanıcı testi' });

await test('TEST 22', 'Mikrofon izninin reddedilmesi → yazılı soru alternatifi', async () => {
  const { ctx, page, errors } = await newPage({ storageState: shared });
  await page.goto(BASE + `?debug=1#/patient/${patientId}`);
  await page.evaluate(() => (window.__sr.mode = 'denied'));
  await page.getByTestId('assistant-mic').click();
  await page.getByText(/Mikrofon izni verilmedi/).waitFor();
  await page.getByTestId('assistant-input').fill('kaçıncı haftadayım');
  await page.getByTestId('assistant-send').click();
  await page.waitForFunction(() => /hafta|gün/.test(document.querySelector('[data-testid=assistant-answer]')?.textContent ?? ''));
  assert.deepEqual(errors, []);
  await ctx.close();
  return 'hata mesajı + yazılı soru kutusu açıldı, cevap geldi';
});

await test('TEST 23', 'Kamera izninin reddedilmesi', async () => {
  const { ctx, page, errors } = await newPage({ storageState: shared });
  await ctx.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }));
  });
  await page.goto(BASE + `?debug=1#/patient/${patientId}`);
  await page.getByTestId('assignment-card').filter({ hasText: 'Topuk Kaydırma' }).getByTestId('start-assignment').click();
  await page.getByTestId('start-session').click();
  await page.getByTestId('session-error').waitFor({ timeout: 20000 });
  const t = await page.getByTestId('session-error').textContent();
  assert.match(t, /Kamera izni verilmedi/);
  await ctx.close();
  return t.trim();
});

await test('TEST 24', 'Yanlış doktor hesabından / yetkisiz hasta erişimi', async () => {
  const { ctx, page, errors } = await newPage({ ...DESK, storageState: shared });
  await page.goto(BASE + '#/doctor');
  await page.getByTestId('login-dr-demo').click();
  await page.goto(BASE + `#/doctor/patient/${patientId}`);
  await page.getByTestId('not-your-patient').waitFor();
  await ctx.close();
  // a fresh device opening the patient URL must enter the access code
  const p2 = await newPage();
  await p2.page.goto(BASE + `?debug=1#/patient/${patientId}`);
  await p2.page.getByTestId('patient-guard').waitFor();
  await p2.page.getByTestId('guard-code').fill('WRONG1');
  await p2.page.getByTestId('guard-submit').click();
  await p2.page.getByText(/ait değil/).waitFor();
  await p2.ctx.close();
  assert.deepEqual(errors, []);
  return 'başka doktor engellendi; kod bilmeyen cihaz hasta sayfasını açamadı';
}, { manual: 'istemci tarafı koruma; gerçek yetkilendirme sunucu gerektirir' });

await test('TEST 25', 'Egzersiz sırasında bağlantının kesilmesi', async () => {
  const { ctx, page, errors } = await newPage({ storageState: shared });
  await page.goto(BASE + `?debug=1#/patient/${patientId}`);
  await page.getByTestId('assignment-card').filter({ hasText: 'Topuk Kaydırma' }).getByTestId('start-assignment').click();
  await page.getByRole('button', { name: /Sentetik demo/ }).click();
  await page.getByTestId('start-session').click();
  await page.getByTestId('session-running').waitFor({ timeout: 20000 });
  await ctx.setOffline(true);
  await page.waitForFunction(() => Number(document.querySelector('[data-testid=rep-count]')?.textContent) >= 1, null, { timeout: 40000 });
  await finishSession(page);
  await page.getByTestId('save-session').click();
  await page.getByTestId('saved-ok').waitFor();
  await ctx.setOffline(false);
  assert.deepEqual(errors, []);
  await ctx.close();
  return 'çevrimdışıyken sayım sürdü ve seans cihaza kaydedildi';
}, { manual: 'gerçek kamera ile çevrimdışı (model önbellekteyse) ve sunucu senkronu' });

writeFileSync(join(root, 'test-results/v4-scenarios.json'), JSON.stringify(results, null, 2));
const pass = results.filter((r) => r.status === 'PASS').length;
console.log(`\n${pass}/${results.length} PASS (otomatik); MANUAL notu olanlar gerçek cihazda ayrıca doğrulanmalı`);
await browser.close();
server.kill();
process.exit(results.some((r) => r.status === 'FAIL') ? 1 : 0);
