# PROJECT_STATUS – OrthoRehab AI

## v4 gece çalışması (18.12.2026) – `claude/v4-overnight`
- Durum ve ölçümler: ORTHOREHAB_OVERNIGHT_REPORT.md. Açık işler: BUG_TRACKER.md, ROADMAP.md.
- Kararlı başlangıç noktası: `checkpoint-v3-stable-2026-12-17` etiketi. Canlı demo ve v3 önizleme değişmedi.
- Testler: 243 birim, 14 E2E, TEST 01–25 (25/25 otomatik; 12'si gerçek cihazda ayrıca doğrulanmalı).
- Kaldığım yer: v4 önizleme yayını kullanıcı onayı bekliyor (varsayılan dal iş akışı değişikliği gerekir). Sonraki adım: gerçek cihaz ölçümleri (ROADMAP Faz 1).

## v3 (17.12.2026) – `claude/v3-doctor-integration`
- Önizleme: https://sercan4141426.github.io/OR/v3/ (varsayılan daldaki iş akışı v3 dalını /v3/ altında derler; 6 saatte bir ve varsayılan dala her gönderimde yenilenir).
- Tamamlandı: kamera öncelikli ekran + PiP, sesli asistan (doğrulamalı etkinleştirme, Türkçe yedek ses dosyaları), iki demo doktor, hasta kaydı/onayı, sürümlü programlar ve onay akışı, haftalık hedefler ve güvenlik sınırları, programa bağlı sesli koç, hedef/gerçekleşen grafiği, mesajlaşma. Ayrıntı: RAPOR_V3.md.
- Testler: 168 birim, 14 E2E, gerçek fotoğraf 2/2. Gerçek iPhone/Android cihaz testi yapılmadı.
- Genel ölçüm kontrolü (17.12.2026): L/R karışma kilidi, kamera hareketi yanlış alarmı, sabit ayak kontrolü, uzak taraf görünürlüğü, çizim gecikmesi ve kalibrasyon düzeltildi. Ayrıntı: RAPOR_V3.md §7.
- Açık: cihazlar arası senkronizasyon (sunucu yok), gerçek cihaz testleri, daha doğal yedek ses.


Son güncelleme: 2026-12-16 (gece oturumu, v2)

## Dallar
- `claude/practical-ritchie-twk2vw` – **çalışan sürüm / canlı demo** (GitHub Pages, deponun varsayılan dalı). v2 çalışması bu dala dokunmadı.
- `claude/v2-motion-engine` – **v2 geliştirme dalı** (bu oturumun tüm işleri, push edildi).

## v2 durumu (öncelik sırasıyla)

| Öncelik | İş | Durum |
|---|---|---|
| P0 | Landmark/koordinat hatalarının tespiti | ✅ LANDMARK_ANALYSIS.md |
| P1 | Jitter azaltma, sabit/hareketli ekstremite ayrımı | ✅ (hedef %70 kısmen; FILTER_COMPARISON.md) |
| P2 | Egzersize özgü değerlendirme motoru + durum makinesi | ✅ |
| P3 | Eş zamanlı referans (3D avatar) + canlı kamera ekranı | ✅ (avatar taslak, uzman onayı bekliyor) |
| P4 | Profesyonel hasta arayüzü | ✅ takvim, haftalık gelişim, hatırlatma, talimatlar, erişilebilirlik |
| P5 | Sesli yönlendirme ve kamera kalibrasyonu | ✅ |
| P6 | Testler ve performans karşılaştırması | ✅ 143 birim + 11 E2E + bench + v1/v2 karşılaştırma |
| P7 | İzometrik analiz (deneysel) ve diğer egzersizler | ✅ deneysel modül; 5 yeni takipli egzersiz |

## Önizleme
- v2 kameralı önizleme yayında: https://sercan4141426.github.io/OR/v2/. Varsayılan daldaki iş akışı v2 dalını `/v2/` altında derleyip yayınlıyor; ayrıca 6 saatte bir otomatik yenileniyor. Kök service worker `/v2/` isteklerine karışmıyor.
- Karar bekleyen: v2'yi `main`'e birleştirip canlı demoyu v2'ye taşımak.

## Doğrulanamayanlar
- Gerçek telefon kamerası ile tüm canlı testler, mobil FPS/gecikme, iOS Safari ses tanıma.
- Gerçek hasta verisi kullanılmadı (kural gereği).

## Sonraki adımlar
RAPOR_V2.md §11–12.

## Kaldığım nokta
v2 tamamlandı, testler geçiyor, `claude/v2-motion-engine` dalına push edildi. Yeni oturumda:
`git checkout claude/v2-motion-engine && npm install && npm test && npm run build && npm run e2e`.
