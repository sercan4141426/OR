# OrthoRehab AI

Telefon tarayıcısından açılan, kamera destekli, mobil uyumlu bir **ortopedik rehabilitasyon PWA'sı**.
Hasta, doktorunun yazdığı egzersizleri telefon kamerası karşısında yapar; **MediaPipe Pose** ile eklem
açıları canlı ölçülür, tekrarlar sayılır, hatalı form (kompansasyon) sesli olarak uyarılır. Doktor
panelinde hasta, program, seans geçmişi, eklem hareket açıklığı (ROM) ve ağrı grafikleri yönetilir.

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

**Egzersizler:** ayakta diz fleksiyonu, oturarak diz ekstansiyonu, mini squat, omuz abdüksiyonu,
omuz fleksiyonu, dirsek fleksiyonu, ayakta kalça abdüksiyonu.

**Form kontrolleri:** gövde yana/öne eğilmesi, omuz kaldırma (shrug), dirsek bükülmesi, üst kol
salınımı, bacaklar arası asimetri, aşırı hızlı tekrar.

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
