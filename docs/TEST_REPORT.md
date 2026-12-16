# OrthoRehab AI – Test Raporu

Oluşturulma: 2026-12-16 19:23 UTC  
Oluşturan: `npm run report` (birim testleri + sentetik doğruluk ölçümü) ve `npm run e2e`, `npm run e2e:real`.

## 1. Birim testleri (Vitest)

**102/102 test geçti**, 6 dosya.

| Dosya | Geçen | Toplam |
|---|---|---|
| unit/acl.test.ts | 11 | 11 |
| unit/analyzer.test.ts | 67 | 67 |
| unit/data.test.ts | 5 | 5 |
| unit/geometry.test.ts | 4 | 4 |
| unit/synthetic.test.ts | 13 | 13 |
| unit/voice.test.ts | 2 | 2 |

## 2. Sentetik anatomik noktalarla doğruluk

Her yapılandırma için 5 farklı tohumla (sol/sağ taraf dönüşümlü) 8'er tekrarlık, tepe açısı ±8° rastgele değişen diziler üretildi. Gerçek değer, gürültüsüz 3B iskelet üzerinde aynı klinik ölçümle hesaplandı. Gürültü: normalize görüntü koordinatında Gauss standart sapması (0.004 ≈ 720p görüntüde ~3 piksel; dünya koordinatlarında z ekseni 3 kat gürültülü – MediaPipe davranışına benzer).

- **Tekrar doğruluğu**: tüm tekrarların eksiksiz sayıldığı koşu oranı
- **Tepe MAE**: tekrar başına ölçülen tepe açısının gerçek değerden ortalama mutlak sapması
- **Kare MAE**: kare bazında açı hatası (One-Euro filtre gecikmesi dahil)

### Açı kaynağı: `image2d` (varsayılan)

| Egzersiz | Gürültü | Tekrar doğruluğu | Tepe MAE | Kare MAE |
|---|---|---|---|---|
| knee_flexion_standing | 0 | %100 | 0.0° | 1.3° |
| knee_flexion_standing | 0.002 | %100 | 0.5° | 1.6° |
| knee_flexion_standing | 0.004 | %100 | 1.2° | 2.0° |
| knee_flexion_standing | 0.008 | %100 | 2.6° | 3.5° |
| knee_extension_seated | 0 | %100 | 0.0° | 1.3° |
| knee_extension_seated | 0.002 | %100 | 0.4° | 1.4° |
| knee_extension_seated | 0.004 | %100 | 0.9° | 1.8° |
| knee_extension_seated | 0.008 | %100 | 1.8° | 3.0° |
| mini_squat | 0 | %100 | 0.0° | 1.0° |
| mini_squat | 0.002 | %100 | 0.6° | 1.3° |
| mini_squat | 0.004 | %100 | 1.3° | 1.9° |
| mini_squat | 0.008 | %100 | 3.0° | 3.4° |
| shoulder_abduction | 0 | %100 | 0.0° | 1.6° |
| shoulder_abduction | 0.002 | %100 | 0.7° | 1.8° |
| shoulder_abduction | 0.004 | %100 | 1.5° | 2.3° |
| shoulder_abduction | 0.008 | %100 | 3.3° | 3.7° |
| shoulder_flexion | 0 | %100 | 0.7° | 2.2° |
| shoulder_flexion | 0.002 | %100 | 1.1° | 2.3° |
| shoulder_flexion | 0.004 | %100 | 2.0° | 2.6° |
| shoulder_flexion | 0.008 | %100 | 3.9° | 3.8° |
| elbow_flexion | 0 | %100 | 0.0° | 1.5° |
| elbow_flexion | 0.002 | %100 | 0.4° | 1.9° |
| elbow_flexion | 0.004 | %100 | 0.9° | 2.8° |
| elbow_flexion | 0.008 | %100 | 2.3° | 4.8° |
| hip_abduction_standing | 0 | %100 | 0.0° | 0.7° |
| hip_abduction_standing | 0.002 | %100 | 0.6° | 1.0° |
| hip_abduction_standing | 0.004 | %100 | 1.5° | 1.6° |
| hip_abduction_standing | 0.008 | %100 | 3.3° | 3.4° |
| heel_slide | 0 | %100 | 0.0° | 1.3° |
| heel_slide | 0.002 | %100 | 0.4° | 1.5° |
| heel_slide | 0.004 | %100 | 0.9° | 1.8° |
| heel_slide | 0.008 | %100 | 2.0° | 2.8° |
| straight_leg_raise | 0 | %100 | 0.4° | 2.4° |
| straight_leg_raise | 0.002 | %100 | 0.3° | 2.5° |
| straight_leg_raise | 0.004 | %100 | 0.7° | 2.6° |
| straight_leg_raise | 0.008 | %100 | 1.7° | 2.6° |
| glute_bridge | 0 | %100 | 2.2° | 1.4° |
| glute_bridge | 0.002 | %100 | 2.6° | 1.5° |
| glute_bridge | 0.004 | %100 | 3.1° | 1.8° |
| glute_bridge | 0.008 | %100 | 3.5° | 2.7° |
| heel_raise | 0 | %100 | 0.0° | 0.7° |
| heel_raise | 0.002 | %100 | 0.9° | 1.3° |
| heel_raise | 0.004 | %100 | 2.4° | 2.6° |
| heel_raise | 0.008 | %20 | 5.7° | 6.0° |

### Açı kaynağı: `world3d`

| Egzersiz | Gürültü | Tekrar doğruluğu | Tepe MAE | Kare MAE |
|---|---|---|---|---|
| knee_flexion_standing | 0 | %100 | 0.0° | 1.3° |
| knee_flexion_standing | 0.002 | %100 | 0.9° | 2.0° |
| knee_flexion_standing | 0.004 | %100 | 2.0° | 3.8° |
| knee_flexion_standing | 0.008 | %80 | 5.3° | 8.4° |
| knee_extension_seated | 0 | %100 | 0.0° | 1.3° |
| knee_extension_seated | 0.002 | %100 | 0.5° | 1.7° |
| knee_extension_seated | 0.004 | %100 | 0.9° | 2.6° |
| knee_extension_seated | 0.008 | %100 | 1.9° | 4.9° |
| mini_squat | 0 | %100 | 0.0° | 1.0° |
| mini_squat | 0.002 | %100 | 1.2° | 1.9° |
| mini_squat | 0.004 | %100 | 2.8° | 3.9° |
| mini_squat | 0.008 | %60 | 6.7° | 9.3° |
| shoulder_abduction | 0 | %100 | 0.0° | 1.6° |
| shoulder_abduction | 0.002 | %100 | 0.4° | 1.8° |
| shoulder_abduction | 0.004 | %100 | 0.9° | 2.4° |
| shoulder_abduction | 0.008 | %100 | 2.8° | 4.6° |
| shoulder_flexion | 0 | %100 | 0.0° | 1.6° |
| shoulder_flexion | 0.002 | %100 | 1.5° | 2.3° |
| shoulder_flexion | 0.004 | %100 | 3.2° | 3.5° |
| shoulder_flexion | 0.008 | %100 | 5.5° | 6.2° |
| elbow_flexion | 0 | %100 | 0.0° | 1.5° |
| elbow_flexion | 0.002 | %100 | 1.3° | 2.9° |
| elbow_flexion | 0.004 | %100 | 2.8° | 5.2° |
| elbow_flexion | 0.008 | %100 | 7.4° | 11.6° |
| hip_abduction_standing | 0 | %100 | 0.0° | 0.7° |
| hip_abduction_standing | 0.002 | %100 | 0.5° | 1.0° |
| hip_abduction_standing | 0.004 | %100 | 1.0° | 1.7° |
| hip_abduction_standing | 0.008 | %80 | 2.8° | 3.9° |
| heel_slide | 0 | %100 | 0.0° | 1.3° |
| heel_slide | 0.002 | %100 | 0.9° | 1.5° |
| heel_slide | 0.004 | %100 | 2.4° | 2.1° |
| heel_slide | 0.008 | %100 | 6.5° | 4.5° |
| straight_leg_raise | 0 | %100 | 0.0° | 0.8° |
| straight_leg_raise | 0.002 | %100 | 0.8° | 1.1° |
| straight_leg_raise | 0.004 | %100 | 1.9° | 1.7° |
| straight_leg_raise | 0.008 | %100 | 5.0° | 3.5° |
| glute_bridge | 0 | %100 | 0.0° | 0.9° |
| glute_bridge | 0.002 | %100 | 0.5° | 1.3° |
| glute_bridge | 0.004 | %100 | 0.9° | 2.1° |
| glute_bridge | 0.008 | %100 | 1.5° | 4.4° |
| heel_raise | 0 | %100 | 0.0° | 0.7° |
| heel_raise | 0.002 | %100 | 2.8° | 2.4° |
| heel_raise | 0.004 | %40 | 6.8° | 5.5° |
| heel_raise | 0.008 | %0 | 6.8° | 11.1° |

**Özet (gürültü 0.004):** image2d → tekrar doğruluğu %100, tepe MAE 1.5°; world3d → %95, 2.3°. Bu nedenle uygulama varsayılan olarak 2B görüntü noktalarını (en-boy oranı düzeltmeli) ve egzersize özel kamera açısını kullanır.

### Kompansasyon (hatalı form) tespiti – gürültü 0.004

| Egzersiz | Hata | Duyarlılık | Özgüllük |
|---|---|---|---|
| shoulder_abduction | trunk_lean | %100 | %100 |
| shoulder_abduction | shoulder_hike | %97 | %100 |
| shoulder_flexion | elbow_bent | %100 | %100 |
| elbow_flexion | upper_arm_swing | %100 | %100 |
| mini_squat | asymmetry | %100 | %100 |
| hip_abduction_standing | trunk_lean | %100 | %100 |
| knee_flexion_standing | trunk_forward_lean | %100 | %100 |
| straight_leg_raise | knee_lag | %100 | %100 |
| heel_raise | knee_lag | %100 | %100 |

## 3. Uçtan uca testler (Playwright, başsız Chromium, Pixel 7 emülasyonu)

| Senaryo | Sonuç | Süre |
|---|---|---|
| home page renders, manifest and service worker are served | ✅ | 1.0 sn |
| library: anatomical regions filter and synthetic heel slide counts reps live | ✅ | 15.2 sn |
| library: voice-guided quad set runs a timer plan and summarises | ✅ | 5.4 sn |
| doctor: PIN, new ACL patient, automatic phase programme, program link | ✅ | 0.9 sn |
| patient phone: open program link, do exercise (synthetic), save, export results | ✅ | 23.0 sn |
| doctor: import patient results and review session | ✅ | 0.5 sn |
| doctor: demo data progress charts | ✅ | 1.3 sn |
| camera mode: real MediaPipe PoseLandmarker loads and runs on the (fake) camera stream | ✅ | 7.6 sn |

## 4. Gerçek MediaPipe çıkarımı – gerçek insan fotoğrafı

MediaPipe'ın herkese açık test görseli (kollar ~90° abdüksiyonda, savaşçı II pozu) Chromium'un sahte web kamerasına Y4M video olarak verildi; uygulamanın kamera hattı (getUserMedia → PoseLandmarker VIDEO modu → analiz) değiştirilmeden çalıştı.

| Taraf | Ortalama ölçüm | SS | Beklenen |
|---|---|---|---|
| left | 96° | 0° | ~90° (gözle) ✅ |
| right | 103° | 0° | ~90° (gözle) ✅ |

Not: beklenen değer fotoğraftan gözle tahmindir (kol hafif yukarıda, gövde hafif eğik); goniometre ile ölçülmüş referans değildir.

![Gerçek MediaPipe](screenshots/10-real-mediapipe.png)

## 5. Sınırlamalar

- Doğruluk ölçümleri sentetik iskelet ve tek bir fotoğrafla yapılmıştır; klinik geçerlilik için goniometre/IMU referanslı hasta çalışması gerekir.
- Fiziksel bir telefon kamerasıyla canlı hareket testi bu bulut ortamında yapılamamıştır.
- 2B ölçüm, hareket düzleminin kameraya dik olmasını varsayar; uygulama kamera açısını omuz genişliği/gövde oranıyla denetler ve uyarır.
