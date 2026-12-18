# PERFORMANCE_REPORT – Performans (AGENT 06)

Tarih: 18.12.2026 · Ölçüm aracı: `tests/perf/measure.mjs` (Playwright + Chromium headless + sahte kamera + **SwiftShader, yani yazılımsal GPU**). Her değer 3 tekrarın medyanıdır.

> **Önemli:** Bu ölçümler bir bulut sunucusunda alındı, gerçek telefonda değil. SwiftShader GPU'yu CPU'da taklit ettiği için çıkarım süreleri telefonlardakinden çok daha uzundur. Mutlak değerler cihaz performansını göstermez. Aynı makinede **önce/sonra karşılaştırması** için kullanılmıştır. Gerçek cihaz ölçümleri **MANUAL VALIDATION REQUIRED**.

## 1. Önce / sonra (aynı makine, aynı senaryo)

"Önce" = `checkpoint-v3-stable-2026-12-17` etiketi. "Sonra" = `claude/v4-overnight`. Senaryo: hasta ana sayfayı açar, 3 sn bekler, egzersizi açar, 1,5 sn talimat okur ve **Başla**'ya basar.

| Metrik | Önce | Sonra | Not |
|---|---:|---:|---|
| Başla → kamera görüntüsü ekranda | 486 ms | 447–475 ms | Kamera görüntüsü analizi beklemez (canlı `<video>`, ayrı katman) |
| **Başla → ilk anatomik nokta sonucu** | **5 766 ms** | **1 882–1 941 ms** | Model artık talimat okunurken yükleniyor ve GPU ısınması önceden yapılıyor; kamera izniyle paralel |
| Egzersiz sayfası → örnek hareketin ilk karesi (sayfa içi işaret) | ölçülmedi (işaret yoktu) | **160 ms** | `performance.mark('orthorehab:ref-first-frame')` |
| Egzersiz sayfası → örnek hareket ekran görüntüsünde değişiyor | 1 070 ms | 1 262–1 302 ms | ⚠️ Ölçüm yöntemi etkileniyor: ilk karede model ön yüklemesi başlıyor ve ekran görüntüsü almayı geciktiriyor. Sayfa içi işaret 160 ms. Gerçek cihazda doğrulanmalı. |
| Çıkarım süresi (SwiftShader) | 173 ms (5 fps) | 145 ms (6 fps) | Kamera 960×540 → 640×480. Model girişi 256×256 olduğu için büyük kare yalnız kopyalama maliyeti ekler. |
| Ana JS paketi | 650,6 kB (gzip 197,9 kB) | 525,5 kB (gzip 162,4 kB) | MediaPipe çalışma zamanı ayrı parçaya ayrıldı (154,6 kB) |
| Ana sayfa, yavaş ağ (~400 kbps, 400 ms), ilk ziyaret | – | 4,3 sn | E2E TEST 20 |
| Örnek hareket, yavaş ağ, ilk ziyaret | – | +3,4–3,7 sn | three.js parçası 545 kB. Ana sayfada boşta önceden indiriliyor. |

## 2. Yapılan optimizasyonlar
1. **Model kamera ile paralel yükleniyor** (`CameraPoseSource.start`). Önceden kamera açıldıktan *sonra* yükleniyordu.
2. **Ön yükleme:** Egzersiz kurulum ekranı açılınca, örnek hareketin ilk karesi çizildikten sonra (ikisi yarışmasın diye) `preloadPose('full')` çalışıyor. Model bellekte hazır bekliyor.
3. **GPU ısınması:** İlk çıkarım shader derlediği için yüzlerce ms sürebilir. 256×256 boş bir karede önceden yapılıyor.
4. **Kamera çözünürlüğü 640×480.** Model 256×256 girişle çalıştığından daha büyük kare yalnız GPU'ya kopyalama süresi ekler.
5. **Kod bölme:** `@mediapipe/tasks-vision` dinamik import. three.js avatar zaten ayrıydı; artık ana sayfada boşta önceden indiriliyor.
6. **Çizim:** İskelet ekran tazeleme hızında çiziliyor; hareket eden noktalar en fazla 120 ms ileri kestiriliyor (v3 genel kontrol). Kamera görüntüsü analizden bağımsız `<video>` öğesinde.
7. **Eski kare birikmesi yok:** `requestVideoFrameCallback` yalnız yeni kareyi işler ve çıkarım senkron yapılır, yani kuyruk oluşmaz. Aynı kare ikinci kez işlenmez (`droppedStale`).
8. **Otomatik model düşürme:** Full model 3 sn boyunca > 60 ms sürerse Lite'a geçiliyor.

## 3. Yapılmayanlar / öneriler
| Öneri | Neden yapılmadı | Beklenen etki |
|---|---|---|
| Web Worker + OffscreenCanvas'ta çıkarım | MediaPipe Tasks'ın worker içinde GPU delegesi iOS Safari'de belirsiz; gerçek cihaz testi olmadan riskli | Ana iş parçacığı serbest kalır, arayüzde takılma azalır |
| Uyarlanabilir çözünürlük (480×360'a düşme) | Gerçek cihaz verisi yok | Düşük uç telefonlarda +%10–20 fps (tahmin, ölçülmedi) |
| CPU/GPU/RAM ölçümü | Headless'ta anlamlı değil | Gerçek cihazda Chrome DevTools Performance ve `performance.memory` ile ölçülmeli |
| Ses tanıma ve yanıt başlama gecikmesi | Headless'ta gerçek mikrofon ve Türkçe ses yok | `window.__orthorehabDialog` gerçek cihazda kaydeder |

## 4. Gerçek cihazda nasıl ölçülür
Adresin sonuna `?debug=1` ekleyin. Ekranın köşesinde kamera fps, çıkarım fps, çıkarım ms, model ve delege görünür. Ayrıca:
- `performance.getEntriesByType('mark')`: `orthorehab:model-ready:*`, `orthorehab:ref-first-frame`
- `window.__orthorehabDialog`: her soru için `answerMs` ve `speechStartMs`

Hedefler (30 fps kamera, 20–30 fps takip, < 100 ms analiz, < 1 sn video) gerçek cihazda ölçülmeden **karşılandı denemez**.
