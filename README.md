# OrthoRehab AI – ÖÇB Rehabilitasyonu

**Ön çapraz bağ (ÖÇB) rekonstrüksiyonu sonrası** hastalar için telefon tarayıcısından açılan, kamera
destekli, Türkçe **sesli asistanlı** bir rehabilitasyon PWA'sı. Hasta, ameliyat sonrası haftasına göre
hazırlanan egzersizleri yapar; **MediaPipe Pose** ile diz/kalça/ayak bileği açıları canlı ölçülür,
tekrarlar sayılır, son noktada "tutun… 3, 2, 1" sayımı yapılır, hatalı form sesli uyarılır. Egzersizler
**anatomik bölgelere** göre (Diz & Kuadriseps, Hamstring & Arka Uyluk, Kalça & Gluteal, Ayak Bileği &
Baldır, Core & Karın, Denge & Propriosepsiyon) ve dokunulabilir ön/arka vücut haritasıyla gösterilir.

Canlı: https://sercan4141426.github.io/OR/

> ⚠️ Prototip – tıbbi cihaz değildir. Ölçümler bilgilendirme amaçlıdır.

![Ana ekran](docs/screenshots/01-home.png)

## Özellikler

**Hasta uygulaması**
- Erişim kodu veya doktorun gönderdiği **program bağlantısı** ile giriş (sunucu gerekmez)
- Günlük egzersiz listesi, bugünkü ilerleme, 7 günlük uyum oranı
- Egzersiz öncesi/sonrası **ağrı skalası (NRS 0-10)**, doktora not
- Canlı kamera analizi: iskelet çizimi, ölçülen eklemin açısı, hedefe ilerleme çubuğu, tekrar sayacı
- Türkçe **sesli yönlendirme** (tekrar sayımı, form uyarıları), titreşim, ekranı açık tutma
- Kamera açısı denetimi (önden/yandan), görünmeyen eklem uyarısı, yarım tekrar algılama
- Seans özeti: en iyi açı, hedefe ulaşma oranı, kalite skoru, açı–zaman grafiği
- Sonuçları dosya olarak **paylaşma** (Web Share / indirme) → doktor içe aktarır
- Kamera yoksa **sentetik demo** kaynağı (hatalı form simülasyonu dahil)

**Doktor paneli** (yerel PIN korumalı)
- Hasta ekleme/düzenleme/silme, erişim kodu
- 7 egzersiz kütüphanesinden program yazma: taraf, hedef açı, tekrar, set, günlük sıklık, not
- Programı bağlantı olarak hastaya gönderme
- Hasta sonuç dosyalarını içe aktarma (çoklu dosya, tekrar aktarımda çoğaltma yok)
- Günlük en iyi açı (ROM) ve ağrı trend grafikleri, uyum oranı, seans tablosu ve tekrar ayrıntıları
- CSV dışa aktarma, tam veri yedeği

**ÖÇB protokolü (5 faz):** Erken koruma (0–2. hafta) → Kontrollü yükleme (2–6) → Kuvvetlendirme
(6–12) → İleri kuvvet ve koşuya hazırlık (12–24) → Spora dönüş (24+). Program ameliyat tarihinden
otomatik oluşturulur; **greft tipi** (hamstring/BTB/kuadriseps/allogreft) ve **menisküs onarımı**
kısıtları uygulanır (ör. hamstring greftte erken hamstring egzersizi yok, menisküs onarımında 6. haftaya
kadar fleksiyon ≤ 90°, açık zincir ekstansiyon 12. haftaya kadar 90°→45°). Faz hedefleri (tam
ekstansiyon, 90/120/130° fleksiyon, düz bacak kaldırmada ekstansiyon kaybı yok, ağrı, uyum) seans
ölçümlerinden otomatik değerlendirilir.

**Egzersizler (15):**
- Kamera ile açı ölçümü: topuk kaydırma, düz bacak kaldırma, köprü, topuk yükseltme, oturarak diz
  ekstansiyonu, ayakta diz fleksiyonu, mini squat, ayakta kalça abdüksiyonu
- Sesli zamanlayıcı: ayak bileği pompası, kuadriseps kasılması, topuk altı destekle ekstansiyon, karın
  kası aktivasyonu, tek ayak denge, duvarda oturma, basamak çıkma

**Sesli asistan:** egzersiz anlatımı (satır satır vurgulanır), "bugünüm" günlük özeti, tekrar ve set
sayımı, tutma sayımı, form uyarıları, sesli zamanlayıcı ve **sesli komutlar** ("başla, dur, devam,
bitir, tekrar anlat, sonraki" – Web Speech API destekleyen tarayıcılarda, ör. Android Chrome).

**Form kontrolleri:** düz bacak kaldırmada/topuk yükseltmede diz bükülmesi, gövde öne/yana eğilmesi,
bacaklar arası asimetri, aşırı hızlı tekrar (+ genel kütüphanede omuz/dirsek kontrolleri).

## Hızlı başlangıç

```bash
npm install          # MediaPipe WASM'ı public/mediapipe'a kopyalar
npm run dev          # http://localhost:5173 (telefondan aynı ağda --host adresiyle)
npm test             # birim testleri (Vitest)
npm run build        # üretim derlemesi -> dist/
npm run e2e          # Playwright uçtan uca testleri (derlemeden sonra)
npm run e2e:real     # gerçek MediaPipe çıkarımı, gerçek fotoğraf ile
npm run report       # birim test + sentetik doğruluk ölçümü -> docs/TEST_REPORT.md
```

> Kamera yalnızca **HTTPS** (veya localhost) üzerinde çalışır. Telefonda denemek için en kolay yol
> GitHub Pages'tir.

### Telefonda açmak (GitHub Pages)

1. Depoda **Settings → Pages → Source: GitHub Actions** seçin.
2. `.github/workflows/ci-pages.yml` her push'ta test eder, derler ve yayınlar.
3. `https://<kullanıcı>.github.io/<depo>/` adresini telefonda açın → “Ana ekrana ekle” ile uygulama gibi kurun.

Not: GitHub Pages ücretsiz planda yalnızca **public** depolarda çalışır; private depoda Pro/Team plan
veya Netlify / Cloudflare Pages / Vercel gibi bir statik barındırma gerekir (`dist/` klasörü yeterli).

### Android / iOS

Proje [Capacitor](https://capacitorjs.com) ile native kabuklara hazırdır (`android/`, `ios/`):

```bash
npm run cap:android   # derler, senkronize eder, Android Studio'da açar
npm run cap:ios       # macOS + Xcode gerekir
```

Kamera izinleri (`CAMERA`, `NSCameraUsageDescription`) eklenmiştir. Ayrıntılar: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Belgeler

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) – modüler mimari, veri akışı, açı hesaplama yöntemi
- [docs/TEST_REPORT.md](docs/TEST_REPORT.md) – test ve doğruluk raporu
- [PROJECT_STATUS.md](PROJECT_STATUS.md) – durum, açık işler, sonraki adımlar

## Gizlilik

Kamera görüntüleri **cihazda** işlenir; hiçbir görüntü sunucuya gönderilmez. Veriler tarayıcının
yerel deposunda tutulur ve yalnızca kullanıcı paylaştığında dosya/bağlantı olarak aktarılır.
