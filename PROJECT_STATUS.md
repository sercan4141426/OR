# PROJECT_STATUS – OrthoRehab AI

Son güncelleme: 2026-12-15 (bulut oturumu)

## Durum özeti

Çalışan bir PWA prototipi tamamlandı: hasta uygulaması, doktor paneli, MediaPipe ile canlı kamera
analizi, sentetik anatomik veriyle test altyapısı, Capacitor ile Android/iOS iskeleti.

| Alan | Durum |
|---|---|
| Analiz motoru (`src/core`) – 7 egzersiz, açı ölçümü, tekrar sayımı, form kontrolleri | ✅ tamam |
| Sentetik iskelet üreteci (gürültü, kayıp, kompansasyon) | ✅ tamam |
| MediaPipe PoseLandmarker kamera hattı (self-host WASM + paketli model, GPU→CPU) | ✅ tamam, başsız Chromium'da doğrulandı |
| Hasta ekranı (giriş, günlük program, seans, ağrı, geçmiş, ilerleme, sonuç paylaşımı) | ✅ tamam |
| Doktor paneli (PIN, hasta CRUD, program yazma, bağlantı, içe aktarma, grafikler, CSV, yedek) | ✅ tamam |
| PWA (manifest, ikonlar, service worker, çevrimdışı) | ✅ tamam |
| Capacitor `android/` ve `ios/` projeleri + kamera izinleri | ✅ iskelet hazır (derleme denenmedi: SDK yok) |
| CI + GitHub Pages iş akışı | ✅ dosya hazır (`.github/workflows/ci-pages.yml`) |
| Testler: 64 birim, 7 E2E, 2 gerçek-görüntü MediaPipe | ✅ hepsi geçiyor (bkz. docs/TEST_REPORT.md) |

## ⛔ Engeller (kullanıcı müdahalesi gerekiyor)

1. **GitHub'a push yapılamadı (HTTP 403).** Claude GitHub uygulamasının `sercan4141426/OR` deposuna
   erişimi yok. Commit'ler bulut konteynerinde `claude/practical-ritchie-twk2vw` dalında duruyor.
   Çözüm: https://claude.ai/connect-github adresinden GitHub hesabını bağlayın ve Claude GitHub
   App'i depoya kurun; ardından bu oturumda “push et” deyin.
2. **`OrthoRehab_AI` private deposu oluşturulamadı** (oturum token'ının yetkisi yok: 403). Depoyu
   GitHub'da kendiniz oluşturup Claude App'e erişim verirseniz kod oraya taşınabilir. İş şimdilik
   oturuma bağlı `OR` deposunda yapıldı.
3. **Telefonda açma:** Pages için depoda Settings → Pages → Source: *GitHub Actions* seçilmeli.
   (`OR` deposu public; `OrthoRehab_AI` private olursa ücretsiz planda Pages çalışmaz → Netlify/Cloudflare Pages.)

## Doğrulanamayanlar

- Fiziksel telefon kamerasıyla canlı hareket (bulutta kamera yok). Yerine: sahte kamera akışı +
  gerçek insan fotoğrafı ile gerçek MediaPipe çıkarımı (omuz abdüksiyonu ~90° → 96°/103° ölçüldü).
- Android/iOS derlemesi (Android SDK / Xcode yok).

## Sonraki adımlar (öncelik sırasıyla)

1. Push + Pages'i etkinleştir, gerçek telefonda (Android Chrome, iOS Safari) kamera testi.
2. Gerçek hastalarla goniometre referanslı doğrulama; egzersiz başına eşik kalibrasyonu
   (özellikle omuz kaldırma eşiği – normal skapular ritim yanlış alarm verebilir).
3. Arka uç: `DataStore` için REST/Firebase uygulaması, gerçek kimlik doğrulama, KVKK uyumu.
4. Program bağlantısı için QR kod; doktor tarafında bildirim/uyarı (düşük uyum, artan ağrı).
5. Ek egzersizler (ayak bileği dorsifleksiyonu, kalça fleksiyonu, düz bacak kaldırma, omuz dış rotasyonu).
6. Capacitor native kamera/MediaPipe eklentisi ile performans iyileştirmesi; uygulama mağazası paketleme.

## Kaldığım nokta

Tüm planlanan bağımsız işler tamamlandı ve yerelde commit edildi. Bekleyen tek iş GitHub'a push
(yukarıdaki engel 1). Yeni oturum başlarsa: `npm install && npm test && npm run build && npm run e2e`.
