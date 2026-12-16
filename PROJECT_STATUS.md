# PROJECT_STATUS – OrthoRehab AI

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

## ⛔ Onay bekleyen
- **v2 kameralı önizleme** (`https://sercan4141426.github.io/OR/v2/`): varsayılan daldaki CI iş akışına "v2 dalını da derleyip `/v2/` altında yayınla" adımının eklenmesi gerekiyor. Ayrıca kök service worker'ın `/v2/` isteklerini yok sayması gerekiyor. Bu değişiklik canlı demo dalını etkilediği için otomatik olarak yapılmadı; kullanıcı onayı bekleniyor.
- Alternatif: v2 dalını `main`'e birleştirip canlı demoyu v2'ye taşımak (kullanıcı kararı).

## Doğrulanamayanlar
- Gerçek telefon kamerası ile tüm canlı testler, mobil FPS/gecikme, iOS Safari ses tanıma.
- Gerçek hasta verisi kullanılmadı (kural gereği).

## Sonraki adımlar
RAPOR_V2.md §11–12.

## Kaldığım nokta
v2 tamamlandı, testler geçiyor, `claude/v2-motion-engine` dalına push edildi. Yeni oturumda:
`git checkout claude/v2-motion-engine && npm install && npm test && npm run build && npm run e2e`.
