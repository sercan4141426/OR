// Builds docs/TEST_REPORT.md from test-results/*.json
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const read = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null);
const unit = read('test-results/unit.json');
const ev = read('test-results/evaluation.json');
const e2e = read('test-results/e2e.json');
const real = read('test-results/real-image.json');
const f1 = (x) => x.toFixed(1);
const pct = (x) => `%${Math.round(x * 100)}`;
let md = `# OrthoRehab AI – Test Raporu\n\nOluşturulma: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC  \nOluşturan: \`npm run report\` (birim testleri + sentetik doğruluk ölçümü) ve \`npm run e2e\`, \`npm run e2e:real\`.\n\n`;
if (unit) {
  md += `## 1. Birim testleri (Vitest)\n\n**${unit.numPassedTests}/${unit.numTotalTests} test geçti**, ${unit.testResults.length} dosya.\n\n| Dosya | Geçen | Toplam |\n|---|---|---|\n`;
  for (const f of unit.testResults) md += `| ${f.name.split('/tests/')[1]} | ${f.assertionResults.filter((a) => a.status === 'passed').length} | ${f.assertionResults.length} |\n`;
  md += '\n';
}
if (ev) {
  md += `## 2. Sentetik anatomik noktalarla doğruluk\n\nHer yapılandırma için 5 farklı tohumla (sol/sağ taraf dönüşümlü) 8'er tekrarlık, tepe açısı ±8° rastgele değişen diziler üretildi. Gerçek değer, gürültüsüz 3B iskelet üzerinde aynı klinik ölçümle hesaplandı. Gürültü: normalize görüntü koordinatında Gauss standart sapması (0.004 ≈ 720p görüntüde ~3 piksel; dünya koordinatlarında z ekseni 3 kat gürültülü – MediaPipe davranışına benzer).\n\n- **Tekrar doğruluğu**: tüm tekrarların eksiksiz sayıldığı koşu oranı\n- **Tepe MAE**: tekrar başına ölçülen tepe açısının gerçek değerden ortalama mutlak sapması\n- **Kare MAE**: kare bazında açı hatası (One-Euro filtre gecikmesi dahil)\n\n`;
  for (const src of ['image2d', 'world3d']) {
    md += `### Açı kaynağı: \`${src}\`${src === 'image2d' ? ' (varsayılan)' : ''}\n\n| Egzersiz | Gürültü | Tekrar doğruluğu | Tepe MAE | Kare MAE |\n|---|---|---|---|---|\n`;
    for (const r of ev.rows.filter((r) => r.source === src)) md += `| ${r.exercise} | ${r.noise} | ${pct(r.repAcc)} | ${f1(r.peakMae)}° | ${f1(r.frameMae)}° |\n`;
    md += '\n';
  }
  const sum = (src, n) => { const rs = ev.rows.filter((r) => r.source === src && r.noise === n); return { acc: rs.reduce((a, r) => a + r.repAcc, 0) / rs.length, mae: rs.reduce((a, r) => a + r.peakMae, 0) / rs.length }; };
  md += `**Özet (gürültü 0.004):** image2d → tekrar doğruluğu ${pct(sum('image2d', 0.004).acc)}, tepe MAE ${f1(sum('image2d', 0.004).mae)}°; world3d → ${pct(sum('world3d', 0.004).acc)}, ${f1(sum('world3d', 0.004).mae)}°. Bu nedenle uygulama varsayılan olarak 2B görüntü noktalarını (en-boy oranı düzeltmeli) ve egzersize özel kamera açısını kullanır.\n\n`;
  md += `### Kompansasyon (hatalı form) tespiti – gürültü 0.004\n\n| Egzersiz | Hata | Duyarlılık | Özgüllük |\n|---|---|---|---|\n`;
  for (const c of ev.compRows) md += `| ${c.exercise} | ${c.issue} | ${pct(c.sensitivity)} | ${pct(c.specificity)} |\n`;
  md += '\n';
}
if (e2e) {
  md += `## 3. Uçtan uca testler (Playwright, başsız Chromium, Pixel 7 emülasyonu)\n\n| Senaryo | Sonuç | Süre |\n|---|---|---|\n`;
  for (const r of e2e.results) md += `| ${r.name} | ${r.ok ? '✅' : '❌'} | ${(r.ms / 1000).toFixed(1)} sn |\n`;
  md += '\n';
}
if (real) {
  md += `## 4. Gerçek MediaPipe çıkarımı – gerçek insan fotoğrafı\n\nMediaPipe'ın herkese açık test görseli (kollar ~90° abdüksiyonda, savaşçı II pozu) Chromium'un sahte web kamerasına Y4M video olarak verildi; uygulamanın kamera hattı (getUserMedia → PoseLandmarker VIDEO modu → analiz) değiştirilmeden çalıştı.\n\n| Taraf | Ortalama ölçüm | SS | Beklenen |\n|---|---|---|---|\n`;
  for (const r of real.results) md += `| ${r.side} | ${r.mean}° | ${r.sd}° | ~90° (gözle) ${r.ok ? '✅' : '❌'} |\n`;
  md += `\nNot: beklenen değer fotoğraftan gözle tahmindir (kol hafif yukarıda, gövde hafif eğik); goniometre ile ölçülmüş referans değildir.\n\n![Gerçek MediaPipe](screenshots/10-real-mediapipe.png)\n\n`;
}
md += `## 5. Sınırlamalar\n\n- Doğruluk ölçümleri sentetik iskelet ve tek bir fotoğrafla yapılmıştır; klinik geçerlilik için goniometre/IMU referanslı hasta çalışması gerekir.\n- Fiziksel bir telefon kamerasıyla canlı hareket testi bu bulut ortamında yapılamamıştır.\n- 2B ölçüm, hareket düzleminin kameraya dik olmasını varsayar; uygulama kamera açısını omuz genişliği/gövde oranıyla denetler ve uyarır.\n`;
writeFileSync('docs/TEST_REPORT.md', md);
console.log('docs/TEST_REPORT.md written');
