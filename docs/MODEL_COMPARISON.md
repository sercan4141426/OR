# Poz Tahmini Model Karşılaştırması (AGENT 04 – Bilgisayarlı Görü & Biyomekanik)

Tarih: 2026-12-17 · Kapsam: Tarayıcı içi / mobil, gerçek zamanlı, klinik eklem açısı ölçümü
Mevcut durum: `@mediapipe/tasks-vision` 1.4.0, `PoseLandmarker` (lite / full / heavy), GPU delegate → CPU yedeği (`src/pose/mediapipe.ts`, `src/pose/CameraPoseSource.ts`).

> **Okuma kuralı:** Bu belgede **"ölçüldü"** etiketli değerler bu depoda gerçekten ölçülmüştür. **"Üretici/literatür bildirimi"** etiketli değerler kaynağın beyanıdır, bu projede ölçülmemiştir. Bu çalışma sırasında ağ erişimi kısıtlı olduğundan kaynaklar canlı olarak yeniden açılıp kontrol **edilemedi**; emin olunmayan her değer **"doğrulanmadı"** olarak işaretlenmiştir. Hiçbir sayı tahminle doldurulmamıştır; bilinmeyen hücreler boş bırakılmış ya da "—" yazılmıştır.

---

## 1. Yerel ölçüm (ölçüldü)

`ls -la public/models` ve `du -sh public/mediapipe/wasm/*` çıktısı (2026-12-17):

| Dosya | Boyut (bayt) | Yaklaşık |
|---|---:|---:|
| `public/models/pose_landmarker_lite.task` | 5 777 746 | 5,5 MiB |
| `public/models/pose_landmarker_full.task` | 9 398 198 | 9,0 MiB |
| `pose_landmarker_heavy.task` | depoda yok | CDN'den (`storage.googleapis.com`) çalışma anında indiriliyor; boyutu burada ölçülmedi |
| `public/mediapipe/wasm/vision_wasm_internal.wasm` | — | 15 MiB (du) |
| `public/mediapipe/wasm/vision_wasm_module_internal.wasm` | — | 15 MiB (du) |
| `vision_wasm_internal.js` / `vision_wasm_module_internal.js` | — | 332 KiB (du) her biri |

Gözlemler:
- İlk açılışta tipik indirme yükü ≈ model (5,5 veya 9 MiB) + bir adet WASM (15 MiB). İki WASM varyantı kopyalanıyor; çalışma anında yalnızca biri yüklenir (diğeri yalnızca disk/PWA önbellek alanı kaplar — service worker önbelleğine ikisi birden alınıyorsa gereksiz ~15 MiB). Bu, "ilk açılış gecikmesi" ve "video geç yükleniyor" şikâyetleriyle bant genişliği açısından yarışır; Performans ajanının kontrol etmesi önerilir.
- Heavy modeli CDN'e bağlı olduğundan çevrimdışı PWA'da kullanılamaz.
- Bu çalışmada FPS / inference süresi **ölçülmedi** (gerçek kamera ve hedef mobil cihaz yok). Uygulama içi `stats.inferenceMs`, `inferenceFps`, `latencyMs` alanları ölçüm için hazırdır (bkz. §6).

---

## 2. Karşılaştırma tablosu

| Model | Anahtar nokta | Topuk / ayak ucu | 3B / dünya koordinatı | Mimari | Model boyutu | Lisans (kod / ağırlık) | Ticari uygunluk |
|---|---|---|---|---|---|---|---|
| **MediaPipe Pose Landmarker – Lite** (BlazePose GHUM) | 33 | **Var** (heel 29/30, foot_index 31/32) | **Var**: `worldLandmarks` (metre, kalça merkezli) + her noktada `visibility`/`presence` | Dedektör + landmark, tek kişi odaklı (numPoses ayarlanabilir), takip modunda dedektör atlanır | 5,5 MiB `.task` (**ölçüldü**) | Apache-2.0 (kod ve Google'ın yayınladığı modeller; model kartı mevcut) | Uygun (model kartındaki kullanım sınırlamaları okunmalı) |
| **MediaPipe – Full** | 33 | Var | Var | aynı | 9,0 MiB `.task` (**ölçüldü**) | Apache-2.0 | Uygun |
| **MediaPipe – Heavy** | 33 | Var | Var | aynı | Ölçülmedi (CDN) | Apache-2.0 | Uygun; mobilde ağır |
| **MoveNet Lightning** | 17 (COCO) | **Yok** (yalnızca ayak bileği) | Yok (yalnızca 2B + skor) | Tek aşamalı (CenterNet benzeri), girdi 192×192 | Birkaç MB (int8/float16 TFLite varyantları; tam değer doğrulanmadı) | Apache-2.0 (TF Hub / Kaggle Models) | Uygun |
| **MoveNet Thunder** | 17 (COCO) | Yok | Yok | Tek aşamalı, girdi 256×256 | Lightning'den büyük (tam değer doğrulanmadı) | Apache-2.0 | Uygun |
| **RTMPose-t / s / m** (MMPose, COCO/Body7) | 17 (COCO); **Halpe26 varyantı 26 nokta** (topuk + büyük/küçük ayak parmağı içerir); RTMW / wholebody 133 nokta | COCO sürümünde yok; **Halpe26 / wholebody sürümlerinde var** | Yok (2B). (Ayrı 3B projeler mevcut; bu karşılaştırmaya alınmadı) | **İki aşamalı top-down**: ayrı insan dedektörü (ör. RTMDet-nano) + SimCC tabanlı poz kafası | ONNX: t ≈ birkaç MB, m ≈ onlarca MB (tam değer doğrulanmadı) | Kod Apache-2.0. **Ağırlıklar eğitim verisine bağlı**: COCO (görüntüler Flickr koşullarına tabi), AIC, CrowdPose, MPII, Halpe vb. Bazı veri setlerinin koşulları ticari kullanımı kısıtlayabilir → **hukuki inceleme gerekli** | Koşullu; ağırlıkların ticari kullanımı ayrı doğrulanmalı veya kendi verimizle yeniden eğitilmeli |
| **YOLOv8-pose / YOLO11-pose** (Ultralytics) | 17 (COCO) | Yok | Yok | Tek aşamalı, çok kişi | n varyantı küçük (birkaç MB; doğrulanmadı) | **AGPL-3.0** (kod + ağırlık) veya ücretli **Ultralytics Enterprise License** | **Kapalı kaynak ticari üründe AGPL ile kullanılamaz** (SaaS/ağ üzerinden sunum da AGPL kapsamında tüm kaynak kodu açma yükümlülüğü doğurur). Yalnızca kurumsal lisansla |

### Neden anahtar nokta sayısı klinik açıdan önemli
- **Ayak bileği dorsifleksiyon/plantar fleksiyon** açısı diz–ayak bileği–**ayak ucu** (veya topuk–ayak ucu ekseni) gerektirir. COCO-17 modellerde (MoveNet, RTMPose-COCO, YOLO-pose) ayak noktası olmadığından bu açı **ölçülemez**. Ayak bileği kırığı, TKA/ACL sonrası ayak bileği pompası gibi egzersizler için bu belirleyicidir.
- **Omurga/gövde**: hiçbir modelde gerçek omurga segmentleri yoktur; gövde açısı omuz–kalça orta noktalarından türetilir. Omurga cerrahisi için tüm modeller yalnızca kaba gövde eğimi verir.
- **El bileği / ön kol rotasyonu** (distal radius kırığı): Pose modelleri pronasyon/supinasyonu güvenilir ölçemez. MediaPipe'ın elde index/pinky/thumb noktaları kaba yön verir; gerçek ölçüm için ayrı **Hand Landmarker** (21 nokta) gerekir.
- **Dünya (3B) koordinatları**: Kameraya dik olmayan düzlemlerde 2B açı perspektif hatası içerir. MediaPipe `worldLandmarks` bu hatayı azaltabilir ancak derinlik tahmini monoküler olduğu için gürültülüdür; klinik doğruluğu bu projede **doğrulanmadı**.

---

## 3. Doğruluk ve hız (yayınlanmış değerler)

| Model | Yayınlanmış doğruluk | Yayınlanmış hız | Durum |
|---|---|---|---|
| MediaPipe BlazePose GHUM | Google model kartında yoga/dans/HIIT veri setlerinde PCK@0.2 değerleri yayınlanmıştır; Lite < Full < Heavy sıralaması. Kesin sayılar burada **doğrulanmadı**. | Google dokümanlarında Pixel/iPhone ve tarayıcı için ms/FPS tablosu vardır; kesin değerler burada **doğrulanmadı**. | Model kartı okunmalı |
| MoveNet Lightning / Thunder | Google, Thunder'ın daha doğru, Lightning'in daha hızlı olduğunu belirtir; COCO tabanlı sayısal değerler burada **doğrulanmadı**. | TF blog duyurusunda Lightning için modern cihazlarda "gerçek zamanlı (50+ FPS)" ifadesi geçer (**üretici bildirimi, doğrulanmadı**). | — |
| RTMPose (Jiang ve ark., 2023, arXiv:2303.07399) | COCO val AP: RTMPose-m ≈ 75,8 (**literatür bildirimi**), RTMPose-s ≈ 72,2, RTMPose-t ≈ 68,5 (**literatür bildirimi, burada yeniden doğrulanmadı**). Not: top-down değerler dedektör kutusuna bağlıdır. | Makalede RTMPose-m için Intel i7-11700 CPU'da 90+ FPS, GTX 1660 Ti'de 430+ FPS; RTMPose-s için Snapdragon 865'te 70+ FPS (**literatür bildirimi**; native çalışma zamanı, tarayıcı değil). | ORT-Web'de tarayıcı hızı **bilinmiyor** |
| YOLOv8/11-pose | Ultralytics dokümanlarında COCO-pose mAP50-95 tabloları vardır (n varyantı yaklaşık 50 civarı; **doğrulanmadı**). | Tablolar CPU-ONNX ve T4-TensorRT içindir; mobil tarayıcı değeri **yok**. | — |

**Önemli:** Bu sayıların hiçbiri **klinik eklem açısı hatası** değildir. COCO AP/PCK, anahtar noktanın görüntüdeki konum doğruluğudur; gonyometreye göre derece cinsinden hata hakkında doğrudan bilgi vermez. Model seçimi bu nedenle §6'daki klinik validasyona dayanmalıdır.

---

## 4. Çalışma zamanları (runtime)

| Runtime | Avantaj | Dezavantaj | OrthoRehab için not |
|---|---|---|---|
| **MediaPipe Tasks (WASM + WebGL2 GPU delegate)** | Hazır pipeline (dedektör + takip + ROI), `detectForVideo` ile zaman damgalı akış, kendi içinde smoothing, PWA'da kendi kendine barındırılabilir | ~15 MiB WASM; iOS Safari'de GPU delegate kararlılığı cihaza göre değişebilir; model değişimi sınırlı | Mevcut altyapı; GPU→CPU yedeği zaten var |
| **ONNX Runtime Web – WASM (SIMD + threads)** | Her tarayıcıda çalışır; RTMPose/YOLO ONNX doğrudan yüklenir | Çoklu iş parçacığı için `SharedArrayBuffer` → **COOP/COEP başlıkları** gerekir (barındırma ayarı); mobil CPU'da yavaş olabilir | Pre/post-processing (dedektör, kırpma, SimCC çözümü, takip) elle yazılmalı |
| **ONNX Runtime Web – WebGPU** | Desteklenen cihazlarda en yüksek potansiyel GPU performansı | WebGPU desteği tarayıcı/cihaza göre değişkendir (özellikle eski Android ve iOS sürümleri); operatör kapsamı modele göre değişir | Deneysel seçenek; özellik algılama + yedek şart |
| **TensorFlow.js (WebGL / WebGPU / WASM)** | MoveNet ve BlazePose için resmi `pose-detection` paketi | TF.js geliştirme temposu yavaşlamıştır; paket boyutu büyük | MoveNet denenecekse en kolay yol |
| **TFLite (native / LiteRT)** | Native uygulamada en iyi mobil performans | Tarayıcıda doğrudan yok (MediaPipe zaten TFLite'ı WASM içinde çalıştırıyor) | Gelecekte native (Capacitor vb.) uygulama için |
| **WebGPU / WebAssembly (genel)** | Altyapı katmanları; yukarıdaki runtime'lar bunları kullanır | — | Seçim runtime düzeyinde yapılmalı |

---

## 5. Değerlendirme ve öneri

1. **MediaPipe Pose Landmarker Full'ü birincil model olarak koru.** Gerekçe: 33 nokta (topuk + ayak ucu → ayak bileği açısı ölçülebilir), `worldLandmarks` (3B), nokta başına `visibility` (güvenilmez noktayı ölçümden dışlamak için kritik), Apache-2.0, depoda zaten çevrimdışı paketli, dedektör+takip pipeline'ı hazır.
2. **Lite'ı otomatik yedek olarak koru** (mevcut `auto` modu: yavaş kare serisinde lite'a geçiş). Düşük uçlu cihazda FPS'in düşük kalması, titreme ve tekrar sayım hatasından daha zararlıdır. Lite'a geçildiğinde kullanıcıya/doktor raporuna "düşük doğruluk modu" bilgisi kaydedilmeli.
3. **Heavy'yi varsayılan yapma.** Mobilde gerçek zamanlı olması beklenmez, CDN'e bağlıdır (çevrimdışı çalışmaz). Yalnızca masaüstü + klinik ölçüm (ör. doktor kontrolünde ROM testi) modunda isteğe bağlı.
4. **RTMPose'u ORT-WebGPU ile deney (feature flag) olarak değerlendir**, şartlarla: (a) ayak bileği ihtiyacı için **Halpe26 / wholebody** varyantı kullanılmalı; (b) dedektör + takip + smoothing kodu yazılmalı; (c) ağırlıkların eğitim verisi lisansları hukuken incelenmeli; (d) yalnızca §6 validasyonunda MediaPipe'tan **anlamlı biçimde düşük açı hatası** gösterirse üretime alınmalı.
5. **MoveNet**: Hız için cazip ama 17 nokta + 3B yok + ayak yok → ayak bileği ve rotasyon gerektiren protokoller için yetersiz. Yalnızca çok düşük uçlu cihaz yedeği olarak düşünülebilir; MediaPipe Lite zaten bu rolü üstleniyor, ek değer düşük.
6. **YOLO-pose**: AGPL-3.0 nedeniyle **ticari ürün için Ultralytics Enterprise lisansı olmadan kullanılmamalı**. Ayrıca 17 nokta, 3B yok. Önerilmez.
7. Model değişiminden önce yapılması daha etkili olan işler (Performans/CV ajanları ile): kamera çözünürlüğünü 640×480 civarında tutmak, `requestVideoFrameCallback` ile kare başına tek inference, bayat kareleri atlamak, `visibility` eşiğine göre açı hesaplamayı dondurmak, One-Euro filtresi ile titreme azaltımı, sol/sağ ekstremite için bağımsız durum/filtre tutmak. Bunlar model değiştirmeden gecikme ve titreme şikâyetlerini doğrudan hedefler.

---

## 6. Validasyon planı (seçim kriteri: klinik ölçüm hatası, anahtar nokta sayısı değil)

**Amaç:** Her aday model/runtime için eklem açısı hatasını gonyometreye (tercihen ek olarak IMU veya marker tabanlı sisteme) karşı derece cinsinden ölçmek.

1. **Protokol (doktor/fizyoterapist onayı gerekir):**
   - Eklemler: diz fleksiyonu (TKA, ACL, menisküs), kalça fleksiyon/abdüksiyonu (THA), omuz fleksiyon/abdüksiyonu (rotator cuff), dirsek, ayak bileği dorsifleksiyon/plantar fleksiyon (ayak bileği kırığı).
   - Her eklemde sabit açılar (ör. 0°, 30°, 60°, 90°, 120° — eklem fizyolojisine göre) + sürekli hareket.
   - Kamera açısı: sagital (90°), 45° eğik, frontal; mesafe 2–3 m; 2 ışık koşulu; en az 2 cihaz sınıfı (orta segment Android, iPhone, masaüstü).
   - Katılımcılar: sağlıklı gönüllüler (gerçek hasta verisi GitHub'a yüklenmeyecek; videolar yerel ve onamlı).
2. **Referans:** Deneyimli fizyoterapistin universal gonyometre ölçümü (ölçüm başına 2 tekrar; gözlemci içi tekrarlanabilirlik raporlanır). Mümkünse IMU tabanlı sürekli referans.
3. **Metrikler:**
   - Ortalama mutlak hata (MAE, °), Bland–Altman yanlılık ve %95 uyum sınırları, ICC(2,1).
   - **Sabit ekstremite yapay açı değişimi**: karşı taraf hareket ederken sabit tarafta açının standart sapması ve maksimum sapması (°).
   - Titreme: hareketsiz pozda açı SD'si (°) ve kare-kare jitter.
   - Gecikme: kamera karesi → açı çıktısı (ms), inference ms, efektif FPS (uygulama içi `stats` alanları).
   - Tekrar sayımı: el ile sayılan tekrarlara göre doğruluk/F1.
   - Görünürlük kaybında doğru "ölçülemiyor" davranışı (yanlış açı üretmeme oranı).
4. **Kabul eşiği (taslak, klinik onay gerekli):** Literatürde gonyometrinin kendi gözlemciler arası hatası birkaç derece mertebesindedir; model hatası bu mertebeye yakın olmalı. Sayısal eşik (ör. MAE ≤ X°) **doktor ve fizyoterapist ajanlarının/klinisyenin onayıyla** belirlenmeli; bu belge eşik koymaz.
5. **Karar kuralı:** Her eklem × kamera açısı × cihaz için en düşük MAE ve en dar uyum sınırını veren, aynı zamanda hedef cihazda ≥ hedef FPS'i (eşik Performans ajanı ile belirlenir) sağlayan model seçilir. Bir model bir eklemde başarısızsa o eklem için uygulama "ölçüm" yerine yalnızca "rehberlik" modunda kalmalıdır.
6. **Kayıt:** Sonuçlar `docs/` altında tablolanır; ölçülmeyen değer raporlanmaz.

---

## 7. Açık noktalar / doğrulanması gerekenler
- MediaPipe model kartı PCK değerleri ve resmi latency tablosu (bu çalışmada açılamadı).
- MoveNet ve YOLO-pose resmi sayısal doğruluk/boyut değerleri.
- RTMPose ağırlıklarının (özellikle Body7/Halpe26/wholebody) eğitim veri setlerinin ticari kullanım koşulları — hukuki inceleme.
- `public/mediapipe/wasm` altındaki iki WASM varyantının service worker önbelleğine birlikte alınıp alınmadığı (gereksiz ~15 MiB).
- Hedef cihazlarda gerçek inference süresi ve FPS (uygulama içi `stats` ile ölçülmeli).
