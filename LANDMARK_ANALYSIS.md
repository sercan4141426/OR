# LANDMARK_ANALYSIS – Görüntü işleme altyapısı denetimi (P0)

Tarih: 2026-12-16 · Dal: `claude/v2-motion-engine` · Ölçüm araçları: `tests/bench/run-model-bench.mjs`, `scripts/bench-metrics.ts`

> Bulgular, kod incelemesi + gerçek MediaPipe modelleriyle gerçek bir insan fotoğrafı üzerinde yapılan
> ölçümlere dayanır (MediaPipe'ın herkese açık test görseli, kare kare gürültü/karartma/sarsıntı/döndürme/
> kırpma uygulanarak). Ölçümler bulut ortamında, başsız Chromium'da, masaüstü CPU üzerinde yapılmıştır;
> **telefon performansı ve canlı insan hareketi ölçülmemiştir.**

## 1. Mevcut (v1) hattın envanteri

| Konu | v1 durumu | Değerlendirme |
|---|---|---|
| Model | MediaPipe Pose Landmarker **Lite** (float16, `@mediapipe/tasks-vision` 1.4.0), VIDEO modu, 1 kişi | En gürültülü varyant (bkz. §2) |
| Model girişi | Kare MediaPipe tarafından 256×256'ya küçültülür (BlazePose) | Kamera çözünürlüğü doğruluğu sınırlamaz |
| Kamera çözünürlüğü | 1280×720 "ideal" | Gereksiz büyük; dönüştürme maliyeti |
| Kare zamanlaması | `requestAnimationFrame` + `video.currentTime` kontrolü | Çizim ile görüntü senkron değil (§3.2) |
| FPS / gecikme | Yalnızca kaba FPS sayacı; gecikme ölçülmüyor | Performans görünmez |
| Koordinatlar | Normalize (x/W, y/H); açılarda x en-boy oranıyla ölçekleniyor | **Doğru** |
| Aynalama | Ön kamerada yalnızca gösterim aynalanıyor, modele aynasız görüntü veriliyor | **Doğru** (bkz. §3.6) |
| Sağ/sol eşleştirme | Modelin etiketleri olduğu gibi kullanılıyor; zamansal tutarlılık yok | Kimlik karışmaları düzeltilmiyor |
| Canvas / video | `<video>` `object-fit: contain`, üstte canvas; çizimde aynı contain eşlemesi | Geometri doğru, zamanlama yanlış |
| Ekran döndürme | En-boy oranı her karede okunuyor; filtre durumu sıfırlanmıyor | Döndürmede kısa süreli sıçrama |
| visibility / presence | Yalnızca gerekli eklemler için `visibility ≥ 0.5` kapısı; tüm noktalar çiziliyor | Görünmeyen eklemler kesinmiş gibi çiziliyor |
| Zamansal filtre | **Yalnızca hesaplanan açıya** One Euro; noktaların kendisine filtre yok | Ekrandaki iskelet ham ve titrek |
| Kareler arası tutarlılık | Sıçrama reddi, kayıp sonrası sıfırlama, segment kontrolü yok | Ani hatalar doğrudan ölçüme giriyor |
| Kayıp nokta tahmini | Model görünmeyen noktaları da tahmin ediyor (düşük visibility ile) | v1 bunları ayırmıyordu |

## 2. Gerçek model ölçümleri (aynı görüntü, aynı bozulmalar)

Titreşim (jitter) = alt ekstremite noktalarının (kalça, diz, ayak bileği, topuk, ayak ucu) zaman içindeki
standart sapmasının RMS'i, **gövde uzunluğuna oranla**. "Sabit" senaryosunda kişi gerçekten hareketsizdir;
ölçülen tüm değişim modelden ve görüntü gürültüsünden gelir.

| Model | Senaryo | Tespit | Çıkarım (ms, masaüstü CPU) | Alt ekst. ort. visibility | Ham titreşim (alt) | v2 sonrası |
|---|---|---|---|---|---|---|
| Lite | Sabit + sensör gürültüsü | %100 | 28 | 0,98 | **%0,70** | %0,32 |
| Full | Sabit + sensör gürültüsü | %100 | 47 | 0,99 | **%0,44** | %0,15 |
| Heavy | Sabit + sensör gürültüsü | %100 | 152 | 0,93 | %0,31 | %0,10 |
| Lite | Düşük ışık (%30 parlaklık + gürültü) | %100 | 30 | 0,97 | %1,34 | %0,39 |
| Full | Düşük ışık | %100 | 47 | 0,99 | %1,02 | %0,34 |
| Heavy | Düşük ışık | %100 | 160 | 0,95 | %1,08 | %0,26 |
| Lite / Full / Heavy | Yatar pozisyon (90° döndürülmüş) | %97 / %97 / %100 | 34 / 49 / 156 | 0,98 / 0,99 / 0,90 | %0,81 / %0,39 / %0,83 | Heavy'de kimlik değişimi (§3.4) |
| Full | Alt %30 kırpılmış (kısmi kadraj) | %100 | 45 | **0,64** | **%178** (bacaklar uyduruluyor) | güvenilmez işaretlenmeli |

Ek gözlemler:
- 45 karelik ilk koşuda Lite modelin düşük ışıkta **kol noktalarında savrulma** gösterdi (üst ekstremite titreşimi %19,8); Full aynı koşulda %0,45'te kaldı. 120 karelik tekrar koşuda bu olay oluşmadı: seyrek ama gerçek bir model kararsızlığı.
- Heavy model, masaüstü CPU'da bile ~155 ms/kare (≈6 fps); mobil cihazda gerçek zamanlı kullanım için uygun değil.

## 3. Kök nedenler

### 3.1 Titreşim: model + filtre eksikliği (ikisi birlikte)
- **Model kaynaklı:** Lite, Full'un ~1,6–2 katı titreşiyor. v1 Lite kullanıyordu.
- **Filtre kaynaklı:** v1 ekrana ham noktaları çiziyordu; One Euro yalnızca açıya uygulanıyordu. Hasta sabitken bile iskelet çizgileri her karede oynuyordu.
- **Düzeltme:** varsayılan model Full (yavaş cihazda otomatik Lite'a düşer), her nokta ve eksen için bağımsız filtre, sabit durumda ölü bölge (bkz. FILTER_COMPARISON.md).

### 3.2 Noktaların eklemle örtüşmemesi: zamanlama (koordinat dönüşümü değil)
- Geometrik eşleme doğru (contain + en-boy oranı). Sorun, v1'in iskeleti **canlı oynayan `<video>` öğesinin üzerine** çizmesiydi. Çıkarım 30–50 ms sürdüğünden landmarklar, ekranda zaten daha yeni bir karenin üzerine çiziliyordu. Hareket sırasında iskelet uzuvun gerisinde kalıyordu.
- **Düzeltme:** `requestVideoFrameCallback` ile her yeni kamera karesinde çıkarım yapılıyor. Çıkarımı yapılan **aynı kare** canvas'a çizilip landmarklar onun üzerine basılıyor; eski karenin noktası yeni görüntüye çizilemiyor. `<video>` artık doğrudan gösterilmiyor.

### 3.3 "Bir ayağım sabitken iki ayak da hareket ediyor görünüyor": model sızıntısı + sabitlik kavramının olmaması
- Tek kameralı poz modelleri bacakları birlikte tahmin eder. Bir bacak hareket ettiğinde diğer bacağın tahmini de bir miktar kayar (sızıntı/coupling). v1'de "sabit ekstremite" kavramı yoktu; her küçük kayma hareket olarak çiziliyordu.
- **Düzeltme:** her nokta için kök (omuz + kalça ortalaması) göreli kinematik, gürültüye uyarlanmış eşik, histerezisli sabit/hareketli durum makinesi. Vücut boyuna göre normalize asgari hareket eşiği (gövde uzunluğunun %8'i) var. Sızıntı kompanzasyonu, karşı bacağın hareketine küçük oranlı ve yüksek korelasyonlu eşlik eden kaymayı ayırıyor. Egzersiz motorunda sabit kalması gereken ekstremite ayrıca izleniyor.

### 3.4 Sağ-sol karışması: model kimlik değişimi
- Gerçek ölçüm: Heavy model yatar pozisyonda bacak kimliklerini kareler arasında değiştirdi (örn. 2→3. karede sol diz y=0,51→0,39, sağ diz 0,47→0,55). Yandan çekimde bacaklar üst üste geldiğinde bu durum her modelde olabilir.
- **Düzeltme:** distal noktalar (diz, ayak bileği, topuk, ayak ucu) için iki kimlik hipotezi, önceki filtrelenmiş konumlara göre karşılaştırılıyor; kalçalar tarafı belirliyor. Model 12 kareden uzun süre yeni kimlikte kalırsa yeni kimlik kabul ediliyor (yanlış kilitlenmeyi önler).

### 3.5 Görünmeyen eklemlerin kesinmiş gibi gösterilmesi
- **Düzeltme:** `visibility < 0.5` olan nokta güvenilmez sayılıyor. Gri ve kesikli çiziliyor, ölçüme girmiyor; ölçüm "Ölçüm güvenilir değil" olarak raporlanıyor. Kısmi kadraj ölçümünde (Full, alt %30 kırpılmış) model görünmeyen bacakları yüksek titreşimle uydurdu. Bu nedenle kenara çok yakın noktalar (`too_close`) ve düşük görünürlük kesin ret nedeni.

### 3.6 Aynalama
- Ölçüm: aynalanmış görüntü verildiğinde model, gördüğü anatomiye göre etiketler; hastanın gerçek sol bacağı "sağ" olarak etiketlenir. v1 ve v2 modele aynasız görüntü verir, yalnızca gösterimi aynalar (**doğru**). Ek güvence: önden çekimde yüz görünürken omuz sırası ters ise "görüntü aynalanmış olabilir" uyarısı.

### 3.7 Ekran döndürme
- En-boy oranı değiştiğinde normalize koordinatların anlamı değişir. v2 bu durumda stabilizatörü sıfırlıyor ve yeniden başlatıyor (TEST 13).

### 3.8 3B dünya koordinatları
- `worldLandmarks` z ekseni gürültülü. Küçük hareket açıklığında (ör. kalça ekstansiyonu 15°) world3d kaynağı fazla tekrar saydı. Uygulama görüntü düzleminde (en-boy düzeltmeli 2B) ölçmeye devam ediyor; world3d tek kameradan doğrulanmış anatomik ölçüm olarak kabul edilmiyor.

## 4. Sonuç: hangi kaynak, ne oranda?

| Belirti | Model | Koordinat/zamanlama | Filtreleme/mantık |
|---|---|---|---|
| Sabitken titreşim | ✔ (Lite) | – | ✔ (nokta filtresi yok) |
| Nokta eklemle örtüşmüyor | kısmen | ✔ (eski kare yeni görüntüye çiziliyor) | – |
| Sabit bacak hareketli görünüyor | ✔ (sızıntı) | – | ✔ (sabitlik kavramı yok) |
| Sağ-sol karışıyor | ✔ (kimlik değişimi) | – | ✔ (zamansal tutarlılık yok) |
| Görünmeyen eklem çiziliyor | – | – | ✔ (güvenilirlik gösterimi yok) |

Sayısal önce/sonra karşılaştırması: MOVEMENT_ACCURACY_REPORT.md.
