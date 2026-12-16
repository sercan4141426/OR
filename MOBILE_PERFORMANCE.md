# MOBILE_PERFORMANCE – Performans, model seçimi ve mobil optimizasyon

> **Ölçüm ortamı:** bulut konteyner, başsız Chromium, masaüstü sınıfı CPU, yazılımsal WebGL (SwiftShader).
> **Gerçek telefonlarda ölçüm yapılmadı.** Aşağıdaki milisaniyeler göreli karşılaştırma içindir; telefonda
> değerler cihaza göre 1,5–4 kat değişebilir. Gerçek cihaz değerleri geliştirici ekranında (`#/debug`) canlı görülür.

## 1. Pose modeli karşılaştırması

### Ölçülen (MediaPipe Pose Landmarker, aynı görüntü ve bozulmalar, `tests/bench/run-model-bench.mjs`)

| Model | Boyut | Çıkarım (ms/kare, bu ortam) | Sabit titreşim (alt ekst., gövde %) | Düşük ışık titreşimi | Yatar poz. | Kısmi kadraj vis. | Not |
|---|---|---|---|---|---|---|---|
| Lite | 5,8 MB | ~28–34 | 0,70 | 1,34 | stabil | 0,54 | v1 varsayılanı; bir koşuda kol savrulması |
| **Full** | 9,4 MB | ~45–58 | **0,44** | **1,02** | **stabil** | 0,64 | **v2 varsayılanı** |
| Heavy | 30,7 MB | ~150–170 | 0,31 | 1,08 | **kimlik değişimi** | 0,44 | mobilde gerçek zamanlı değil |

**Seçim: Full.** Lite'a göre belirgin şekilde daha az titreşiyor ve düşük ışıkta daha kararlı. Heavy'nin ek doğruluğu küçük; mobilde 5–10 kat yavaş olması ve yatar pozisyondaki kimlik değişimi nedeniyle seçilmedi. Cihaz Full ile saniyede ~15 kareyi yakalayamazsa (`ortalama çıkarım > 60 ms`, 3 sn boyunca) uygulama otomatik olarak Lite'a geçer.

### Ölçülemeyen alternatifler (literatür + lisans; bu ortamda model indirme sunucularına erişim yok)

| Model | Nokta seti | Tarayıcı | Mobil performans (yayınlanmış) | Lisans | Değerlendirme |
|---|---|---|---|---|---|
| BlazePose GHUM (MediaPipe Lite/Full/Heavy) | 33 (ayak dahil) + 3B | WASM/WebGL ✔ | Lite/Full gerçek zamanlı | Apache-2.0 | Kullanılıyor (Full) |
| MoveNet Lightning | 17 (ayak ucu/topuk yok) | TF.js ✔ | çok hızlı | Apache-2.0 | Topuk/ayak ucu yok → ayak bileği egzersizleri ve sabit ayak tespiti için yetersiz |
| MoveNet Thunder | 17 | TF.js ✔ | orta | Apache-2.0 | Aynı eksik; daha doğru ama ayak noktası yok |
| RTMPose (m/l) | 17 veya 133 (wholebody ayak dahil) | ONNX Runtime Web (WASM/WebGPU) | mobilde orta; ayrıca kişi tespit modeli gerekir | Apache-2.0 | En umut verici aday: yüksek doğruluk, ayak noktalı wholebody sürümü; entegrasyon ve ölçüm sonraki aşama |
| YOLO-Pose (Ultralytics) | 17 | ONNX/TF.js | hızlı | **AGPL-3.0** (ticari kullanım için lisans gerekir) | Lisans riski; ayak noktası yok |
| ViTPose | 17/133 | ağır | mobilde gerçek zamanlı değil | Apache-2.0 | Sunucu tarafı/çevrimdışı doğrulama için uygun |

Öneri: Bir sonraki aşamada RTMPose-wholebody'yi (ONNX Runtime Web + WebGPU) aynı bench ve geliştirici kayıtlarıyla karşılaştırmak. Model yalnızca daha yeni veya büyük olduğu için değiştirilmemeli.

## 2. Uygulanan optimizasyonlar

| Teknik | Durum | Açıklama |
|---|---|---|
| WASM | ✔ | MediaPipe Tasks Vision WASM, uygulamayla birlikte (self-host, çevrimdışı) |
| WebGL / GPU delegate | ✔ | Önce GPU, olmazsa CPU (`activeDelegate` HUD'da gösterilir) |
| `requestVideoFrameCallback` | ✔ | Yalnızca yeni kamera karesinde çıkarım; desteklenmiyorsa rAF + `currentTime` kontrolü |
| Kare–landmark senkronu | ✔ | Çıkarımı yapılan aynı kare canvas'a çizilir; eski sonuç yeni görüntüye çizilmez |
| Adaptif model | ✔ | Full → Lite otomatik düşüş (yavaş cihaz) |
| Adaptif çözünürlük | Kısmi | Kamera 960×540 "ideal" (v1: 1280×720); model zaten 256×256 girişle çalışır |
| Model yükleme zaman aşımı | ✔ | 25 sn; Full başarısızsa paketli Lite; ikisi de olmazsa hastaya açık hata (TEST 20) |
| Tembel yükleme | ✔ | 3D avatar (Three.js, ~136 kB gzip) yalnızca egzersiz ekranında yüklenir |
| Stabilizatör maliyeti | ✔ | Kare başına ~0,05–0,2 ms (geliştirici ekranında "stab ms") |
| Web Worker | ✖ (sonraki adım) | MediaPipe'ı OffscreenCanvas ile worker'a taşımak ana iş parçacığını rahatlatır; iOS Safari'de OffscreenCanvas/WebGL desteği sürüme bağlı olduğundan önce ölçülmeli |
| WebGPU | ✖ | MediaPipe Tasks Web için kararlı WebGPU delegate yok; RTMPose + ORT WebGPU ile değerlendirilebilir |
| Bellek | ✔ | Tek PoseLandmarker örneği önbellekte; oturum bitince kamera akışı ve rAF/rVFC durdurulur |
| Ekranı açık tutma | ✔ | Wake Lock API (destekleniyorsa) |

## 3. Ölçülen değerler (bu ortam)

| Ölçüm | Değer |
|---|---|
| Full model çıkarım (CPU, masaüstü) | 45–58 ms (≈ 17–22 fps) |
| Lite model çıkarım | 28–34 ms (≈ 30 fps) |
| E2E testte sahte kamera akışı (GPU/SwiftShader) | HUD'da canlı "fps · ms · model/delegate" |
| Stabilizatör + motor | < 0,5 ms/kare |
| Demo veri üretimi (91 seans) | ~0,6 sn (tek seferlik) |
| İlk yükleme (gzip) | uygulama ~170 kB + model 9,4 MB (Full) + WASM ~10 MB; sonraki açılışlar service worker önbelleğinden |

**30 FPS hedefi:** Kamera görüntüsü kendi hızında çizilir. Poz çıkarımı Full ile masaüstünde ~20 fps; telefonda ölçülmedi. Hedefin sağlandığı **iddia edilmemektedir**.

## 4. iPhone Safari / Android Chrome uyumluluğu

| Özellik | Android Chrome | iOS Safari | Not |
|---|---|---|---|
| getUserMedia (HTTPS) | ✔ | ✔ (iOS 14.3+) | |
| WebGL2 (MediaPipe GPU) | ✔ | ✔ (iOS 15+) | Olmazsa CPU |
| requestVideoFrameCallback | ✔ | ✔ (iOS 15.4+) | Yoksa rAF yedeği |
| SpeechSynthesis tr-TR | ✔ | ✔ | Ses kalitesi cihaza bağlı |
| SpeechRecognition (sesli komut) | ✔ (webkit) | Kısıtlı / sürüme bağlı | Desteklenmiyorsa düğme gizlenir |
| Wake Lock | ✔ | ✔ (iOS 16.4+) | |
| Web Share (dosya) | ✔ | ✔ | Yoksa indirme |
| PWA kurulum | ✔ | "Ana ekrana ekle" | |

Bu tablo platform belgelerine dayanır; **gerçek cihazlarda doğrulanmamıştır.**
