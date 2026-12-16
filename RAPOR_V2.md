# RAPOR_V2 – OrthoRehab AI hareket analizi ve uygulama geliştirme (v2)

Tarih: 16.12.2026 · Dal: `claude/v2-motion-engine` · Çalışan sürüm korunuyor: `claude/practical-ritchie-twk2vw` (canlı demo)

## 0. Özet
- **P0 – Kök nedenler bulundu ve ölçüldü** (LANDMARK_ANALYSIS.md):
  - v1, en gürültülü modeli (Lite) kullanıyordu.
  - Noktaların kendisine filtre uygulamıyordu; yalnızca açıya filtre vardı.
  - İskeleti, çıkarımı yapılan kareden **daha yeni** bir video karesinin üzerine çiziyordu. Hareket sırasında iskelet uzuvun gerisinde kalıyordu.
  - "Sabit ekstremite" ve sağ-sol kimlik tutarlılığı kavramları yoktu.
- **P1 – Stabilizasyon motoru yazıldı.** Her nokta için bağımsız filtre (One Euro / adaptif Kalman / EMA / medyan) var. Sıçrama reddi, kayıp sonrası kontrollü yeniden başlatma, sağ-sol kimlik düzeltmesi ve segment uzunluğu tutarlılığı eklendi. Her nokta için hız, ivme, yön, yer değiştirme ve güvenilirlik hesaplanıyor. Sabit/hareketli durum makinesi histerezisli, vücut boyuna göre normalize ve kontralateral sızıntı kompanzasyonlu. Parametreler test kayıtları üzerinde ızgara aramasıyla seçildi (FILTER_COMPARISON.md).
- **P2 – Egzersize özgü motor:** her egzersiz için aktif ve sabit ekstremite, düzlem, kamera yönü, fizyolojik sınırlar, kritik hatalar ve sesli ipuçları tanımlı. 10 durumlu Türkçe durum makinesi, doğru/hatalı tekrar ayrımı, başlangıç pozisyonu doğrulaması ve güvenilmez ölçümü reddetme var.
- **P3 – Bölünmüş ekran:** özgün 3D anatomik avatarla doğru hareket gösterimi ve eş zamanlı canlı kamera analizi. İkisi birbirinden bağımsız; hasta videonun zamanlamasına göre değerlendirilmiyor. Animasyonlar "uzman onayı bekliyor" olarak işaretli.
- **P4 – Arayüz:** Büyük yazı ve dokunma hedefleri eklendi. Hasta ekranına rehabilitasyon takvimi, haftalık gelişim, hatırlatmalar (.ics), doktor talimatları ve "Araştırma prototipi" etiketleri geldi.
- **P5 – Kalibrasyon ve ses:** Otomatik hazırlık ekranı kişiyi, kadrajı, mesafeyi, kamera açısını, ışığı, başlangıç pozisyonunu ve 2 sn sabit duruşu kontrol ediyor. Sesli geri bildirim önceliklendiriliyor, tekrarı sınırlanıyor ve zamansal doğrulama yapılıyor.
- **P6 – Testler:** 143 birim testi, 11 uçtan uca test, gerçek model bench'i, v1/v2 karşılaştırması; hepsi geçiyor (TEST_REPORT.md).
- **P7 – İzometrik modül:** Patella bölgesinde mikro-hareket ölçen deneysel bir sayfa (`#/isometric`) eklendi; EMG senkronizasyonu için zaman damgalı dışa aktarma var. Kasılma ölçtüğü iddia edilmiyor.

## 1. Önceki sürümdeki hataların nedenleri
Ayrıntı: LANDMARK_ANALYSIS.md. Kısaca:

| Şikâyet | Neden | Düzeltme |
|---|---|---|
| Noktalar çok titriyor | Lite model + ekrana ham noktalar | Full model, nokta başına adaptif Kalman, sabitken ölü bölge |
| Noktalar eklemle örtüşmüyor | Landmark'lar daha yeni video karesinin üzerine çiziliyordu | `requestVideoFrameCallback`; çıkarımı yapılan kare çiziliyor |
| Sabitken iskelet oynuyor | Nokta filtresi ve sabitlik kavramı yok | Sabitlik durum makinesi + çapa ölü bölgesi |
| Bir ayak sabitken ikisi hareketli görünüyor | Modelin bacaklar arası sızıntısı; sabit ekstremite izlenmiyordu | Kök-göreli kinematik, normalize eşik, sızıntı kompanzasyonu, sabit ekstremite izleme |
| Sağ-sol karışıyor | Model kimlik değişimi (gerçek ölçümde gözlendi) | Zamansal kimlik düzeltmesi (kalça tabanlı, yanlış kilitlenme korumalı) |
| Doğruluk güvenilir görünmüyor | Güvenilmez kareler de ölçülüyordu | Güvenilirlik kapıları + "Ölçüm güvenilir değil" |

## 2. Algoritmik değişiklikler (dosyalar)
- `src/core/tracking/filters.ts`: One Euro, Kalman (sabit hız, güven ağırlıklı), adaptif Kalman, EMA, medyan.
- `src/core/tracking/stabilizer.ts`: PoseStabilizer (bkz. dosya başı açıklaması).
- `src/core/engine/engine.ts`, `specs.ts`, `feedback.ts`: egzersize özgü değerlendirme, durum makinesi, geri bildirim zamanlayıcısı.
- `src/core/synthetic.ts`: gerçekçi gürültü modeli (beyaz + AR(1) + sıçrama + sağ-sol karışması + sızıntı), kamera sarsıntısı, aynalama, tıkanma; yeni egzersiz kinematikleri (yatar pozisyon, köprü için ters kinematik, oturup kalkma, kalça fleksiyon/ekstansiyon, SAQ).
- `src/pose/CameraPoseSource.ts`: rVFC, Full + otomatik Lite, istatistikler, model yükleme zaman aşımı ve yedek model.

## 3. Önce / sonra (sentetik "full" gürültü modeli ve gerçek kayıtlar)

| Metrik | v1 | v2 |
|---|---|---|
| Sabit bacakta yanlış hareket | %93.6 | **%0.6** |
| Tekrar sayım hatası (MAE) | 0.67 | **0.00** |
| Sağ-sol karışma | %1.1 | **%0.0** |
| Sabit duruşta açı std | 1.80° | **0.25°** |
| Sabit duruş titreşimi (sentetik full / lite) | – | %64 / %59 azalma |
| Gerçek kayıtlarda titreşim azalması | – | lite-static %66, full-static %74, lite-lowlight %71, full-lowlight %67, heavy-static %70, heavy-lowlight %80 |
| Tepe açısı MAE (düşük gürültü) | 0.74° | 1.21° (**kötüleşti**) |
| "Hareketli" durumu onay gecikmesi | – | ~251 ms |

Tam tablolar: MOVEMENT_ACCURACY_REPORT.md.

## 4. Sabit ekstremite testleri
TEST 02–05 (sağ/sol, ayakta diz fleksiyonu ve topuk kaydırma; sızıntılı gürültü modeli) geçti:
- Sabit ayak karelerin %8'inden azında "hareketli" görünüyor.
- Hareketli ayak, gerçek hareket karelerinin %70'inden fazlasında algılanıyor.
- 4 tekrarın hepsi doğru sayılıyor.

TEST 15'te karşı bacak 45° büküldüğünde tekrarlar "hatalı" sayılıyor (sabit ekstremite ihlali). Lite benzeri ve zorlayıcı gürültüde sabit ayak yanlış hareket oranı %17–34'te kalıyor. Bu, iyileştirilmesi gereken açık bir zayıflık.

## 5. Geliştirilen egzersizler
- ÖÇB kütüphanesi 20 egzersiz: 12'si kamerayla açı ölçümlü, 8'i sesli zamanlayıcılı.
- İstenen 12 egzersizin karşılığı:
  - **Heel slide:** topuk kaydırma
  - **Straight leg raise:** düz bacak kaldırma
  - **Long arc quad:** oturarak diz ekstansiyonu
  - **Short arc quad:** yeni
  - **Quadriceps setting:** sesli zamanlayıcı; deneysel kamera modülü de var
  - **Ankle pump:** sesli zamanlayıcı
  - **Standing knee flexion:** ayakta diz fleksiyonu
  - **Standing hip abduction:** ayakta kalça abdüksiyonu
  - **Sit to stand:** yeni
  - **Mini squat**
  - **Hip flexion:** ayakta kalça fleksiyonu, yeni
  - **Hip extension:** ayakta kalça ekstansiyonu, yeni; gövde eğilmesi ve diz bükülmesi kontrollü
- Ek olarak hamstring setting (izometrik, sesli zamanlayıcı) eklendi.

## 6. Videolar ve animasyonlar
- Lisanslı ya da rakip videosu **kullanılmadı**.
- Her egzersiz için **özgün 3D anatomik avatar** (Three.js, MIT) üretildi. Avatar, analiz motorunun kullandığı aynı kinematik iskeletle sürülüyor.
- Avatarın özellikleri:
  - Önden ve yandan görünüm, sürükleyerek döndürme
  - Oynat/duraklat, baştan oynat, 0,5× yavaş oynatma
  - Başlangıç/bitiş pozisyonunda dondurma, hedef pozisyon gölgesi, hareket yönü oku
  - Hareket eden ekstremite renkli, sabit ekstremite gri ve kilitli
  - Sesli anlatım
- Tümü "Taslak · uzman onayı bekliyor" etiketli.

## 7. Mobil arayüz ekran görüntüleri
`docs/screenshots/`:
- `13-split-screen.png`: telefon dikey, referans + kamera
- `15-split-landscape.png`: telefon yatay
- `16-split-desktop.png`: masaüstü
- `03a-calibration.png`: hazırlık kontrolü
- `07-patient-home.png`, `17-patient-progress.png` (takvim ve haftalık gelişim), `18-patient-today.png`
- `14-debug-panel.png`: geliştirici ekranı
- `10b-real-mediapipe-v2.png`: gerçek fotoğrafta gerçek MediaPipe, v2 ekranı
- `09a-doctor-acl-protocol.png`: doktor protokol ekranı

## 8. Başarılı / başarısız testler
- **Başarılı:** 143/143 birim (TEST 01–18 senaryoları dahil), 11/11 uçtan uca (TEST 19, TEST 20, geliştirici ekranı dahil), gerçek fotoğrafta gerçek model 2/2 (beklenen ~90°, ölçülen 97–104°; beklenen değer gözle tahmin).
- **Hedefin altında kalanlar** (başarısız sayılmalı):
  - Titreşimde %70 azalma: gerçek kayıtların 2'sinde (%66, %67) ve sentetikte (%59–65) sağlanamadı.
  - Lite/zorlayıcı gürültüde sabit ayak yanlış hareket oranı yüksek (%17–34).
  - Düşük gürültüde tepe açısı hatası arttı (0,74° → 1,21°).
  - World3d kaynağı küçük hareket açıklığında güvenilir değil.
- Test geçirmek için ölçüm değiştirilmedi. Geri alınan iki deney (kök ölü bölgesi, mutlak çapalı gösterim) FILTER_COMPARISON.md'de raporlandı.

## 9. Demo bağlantıları
- **Canlı demo (değişmedi, v1-ÖÇB):** https://sercan4141426.github.io/OR/
- **v2 kamerasız önizleme (Claude sayfası, yalnızca size açık):** https://claude.ai/artifact/FwfRHE3UxYCXQc5dKjiGe5. Sentetik demo, kalibrasyon, motor, geliştirici ekranı ve hasta/doktor ekranları çalışır. Kamera ve 3D avatar bu sayfada yoktur.
- **v2 kameralı önizleme (`/OR/v2/`):** iş akışı hazır, ancak varsayılan dala gönderilmesi onayınızı bekliyor (PROJECT_STATUS.md).

## 10. Sizin fiziksel olarak test etmeniz gerekenler
1. Telefonda (Android Chrome ve iPhone Safari) kameralı seans: kalibrasyon adımları, iskeletin eklemle örtüşmesi, sabitken titreşim.
2. Tek bacak hareketi: sabit bacak "🔒 sabit" kalıyor mu? Hareketli bacak gecikmesiz izleniyor mu?
3. Yatarak egzersizler (topuk kaydırma, SLR, SAQ, köprü): telefon yer hizasında ve yan tarafta.
4. Düşük ışık, kadrajdan çıkma, telefonu döndürme, telefonu elde tutma (kamera hareketi uyarısı).
5. Sesli asistan ve sesli komutlar (Android'de "başla, dur, devam, bitir").
6. Geliştirici ekranından (`#/debug`, Kaynak: Kamera) gerçek kayıt alıp JSON'u paylaşın; filtreler bu verilerle yeniden ayarlanacak.
7. Cihazdaki FPS ve çıkarım süresi (HUD'da "fps · ms · model").

## 11. Tamamlanamayan görevler
- v2 kameralı önizlemenin GitHub Pages'te `/v2/` altında yayınlanması (onay bekliyor).
- Gerçek telefon üzerinde performans ve doğruluk ölçümü (bulutta kamera ve telefon yok).
- RTMPose/MoveNet ile aynı veride karşılaştırma (model sunucularına erişim yok; literatür ve lisans karşılaştırması yapıldı).
- MediaPipe'ın Web Worker'a taşınması, WebGPU denemesi.
- Profesyonel eğitmen videoları (lisanslı içerik yok); 3D avatar uzman onayı bekliyor.
- Referansta "yaygın hata" animasyonu, egzersiz başına ön ve yan görünümün ayrı doğrulanması.
- Yatar pozisyon için görüntüyü döndürerek modele verme (yön normalizasyonu).

## 12. Bir sonraki geliştirme aşaması
1. Gerçek cihaz kayıtlarıyla parametre ayarı ve hedeflerin yeniden ölçümü.
2. RTMPose-wholebody (ONNX Runtime Web) karşılaştırması.
3. Worker tabanlı çıkarım, yön normalizasyonu.
4. Klinik doğrulama Aşama 0–1 (CLINICAL_VALIDATION_PLAN.md).
5. Uzman onaylı animasyonlar/videolar, yaygın hata gösterimleri.
6. Arka uç (KVKK uyumlu), gerçek kimlik doğrulama.
