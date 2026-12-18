# COMPUTER_VISION_REPORT – Anatomik nokta takibi ve biyomekanik ölçüm (AGENT 04)

Tarih: 18.12.2026. Model karşılaştırması ayrıntısı: `docs/MODEL_COMPARISON.md`.

> Bu sayıların tamamı **sentetik** verilerden geliyor. Verilerde doğru açılar biliniyor; MediaPipe Full ve Lite'a benzer gürültü modelleri (beyaz + korelasyonlu gürültü, sıçrama, sol/sağ karışması, karşı bacağa sızıntı) kullanıldı. Gerçek hastada gonyometreyle doğrulama yapılmadı (`CLINICAL_VALIDATION_PLAN.md`). Kamera ölçümleri klinik gonyometre ölçümü gibi sunulmuyor.

## 1. "Bir ekstremite hareket ederken diğerinin noktaları da oynuyor": kök nedenler ve düzeltmeler
Bu sorunun kök nedenleri v3 genel kontrolünde bulundu ve düzeltildi (RAPOR_V3 §7). v4'te ölçülerek doğrulandı:

1. **Sol/sağ kimlik düzeltmesi hareketli bacağı kilitliyordu.** Bacaklar üst üste gelince model etiketleri karıştırabiliyor. Eski düzeltme bu karışmayı hareketli bacağa uygulayıp onu dondurabiliyordu. Yeni yöntem:
   - ham kareden ham kareye "iki bacak birbirinin yerine sıçradı mı" diye bakıyor;
   - ortalama sol/sağ ayrımını kullanıyor;
   - her düzeltmeyi son 1 sn'lik geçmişle oyluyor.
2. **Model sızıntısı:** Poz modelleri hareket eden bacağın hareketinin bir kısmını diğer bacağın tahminine sızdırır. Stabilizatör bunu iki yolla azaltır:
   - sabit noktalarda gürültü tabanlı bir ölü bölge ve sızıntı telafisi uygulanır;
   - her nokta için bağımsız hareket ve durağanlık durumu tutulur.
   Değerlendirme motoru da sabit ayak kontrolünde, hareketli bacağın yer değiştirmesinin %20'sini sızıntı toleransı olarak kabul eder.
3. **Sabit ayak kontrolü kalçaya göre yapılıyordu.** Squat ve otur-kalkta yerdeki ayak "oynadı" sayılıyordu. Artık sabit kamera karesinde değerlendiriliyor.

### Ölçüm: sabit ekstremitedeki yapay açı değişimi
`npx vite-node scripts/stable-limb.ts`. Sabit dizin gerçek açısı sabittir; tabloda ondan sapma var (5 tohum).

| Senaryo | Gürültü | Sapma RMS: ham → stabilize | En büyük anlık sapma: ham → stabilize | Hareketli bacak açı RMSE |
|---|---|---|---|---|
| Topuk kaydırma, sağ hareketli | Full | 7,1° → **1,7°** | 92° → 12° | 2,2° |
| Topuk kaydırma, sol hareketli | Full | 7,1° → **1,8°** | 91° → 11° | 2,2° |
| Ayakta diz fleksiyonu, sağ | Full | 7,0° → **1,5°** | 92° → 17° | 1,4° |
| Ayakta diz fleksiyonu, sol | Full | 7,1° → **1,3°** | 92° → 17° | 1,3° |
| Düz bacak kaldırma, sağ | Full | 9,8° → **0,6°** | 90° → 8° | 2,1° |
| Topuk kaydırma, sağ | Lite | 11,0° → **4,9°** | 95° → 27° | 2,8° |
| Ayakta diz fleksiyonu, sağ | Lite | 10,8° → **4,2°** | 96° → 21° | 2,0° |
| Düz bacak kaldırma, sağ | Lite | 14,0° → **2,1°** | 90° → 18° | 2,5° |

Hamdaki ~90°'lik sıçramalar sol/sağ karışmasından gelir. Stabilize çıktıda kalan kısa süreli 10–27°'lik sapmalar Lite gürültüsünde hâlâ var. Bunlar tekrar sayımını etkilemiyor (aşağıda) ama ekranda anlık oynama olarak görünebilir. **Açık iş:** sabit bacak için daha güçlü kısıt, örneğin kemik uzunluğu ve eklem sınırı tabanlı bir projeksiyon.

### Ölçüm: hareket sırasında açı takibi
`npx vite-node scripts/lag-check.ts --run`, ayakta diz fleksiyonu, Full gürültü:

| Kare hızı | Hızlı tekrar (1,2 sn) | Yavaş tekrar (2,5 sn) | Gecikme |
|---|---|---|---|
| 30 fps | RMSE 2,6° | 1,3° | 0 ms |
| 15 fps | 2,5° | 1,3° | 0 ms |
| 10 fps | 4,1° (v3 öncesi 20,9°) | 1,9° | 0 ms |

### Ölçüm: tekrar sayımı
`npx vite-node scripts/rep-sweep.ts`: 6 egzersiz × 8 tohum × {Full, Lite} × {30, 15 fps}, her seansta 4 gerçek tekrar.
- **Yanlış tekrar sayısı: 0 / 192 seans.**
- **Yanlış "hatalı tekrar" uyarısı:** Full 0–1/32, Lite 0–2/32 (egzersiz başına). v3 genel kontrol öncesi squat ve otur-kalkta 32/32'ydi.
- Eksik tekrarın tam sayılmaması, kameradan çıkınca ölçümün durması, kamera hareketi, ayna görüntü ve telefon döndürme birim testleriyle doğrulanıyor (`tests/unit/engine.test.ts`).

## 2. Bu gece yapılan bilgisayarlı görü değişiklikleri
- Kamera 640×480, model kamera açılışıyla paralel yükleniyor, GPU ısınması önceden yapılıyor (PERFORMANCE_REPORT).
- Ekran tazeleme hızında iskelet çizimi ve 120 ms'lik görsel ileri kestirim (yalnız çizim; ölçüm ham noktadan).
- Uzak taraf uyarısı: ölçülen bacak kameraya uzak taraftaysa hasta yönlendiriliyor.
- Görünürlük eşiği 0,35. Daha düşük güvenli noktalar "güvenilmez" olarak işaretleniyor ve açı söylenmiyor.

## 3. Biyomekanik referans noktaları (mevcut)
| Hareket | Noktalar (MediaPipe) | Kamera |
|---|---|---|
| Diz fleksiyonu / ekstansiyonu | kalça (23/24) – diz (25/26) – ayak bileği (27/28) | yandan |
| Kalça fleksiyonu | omuz – kalça – diz | yandan |
| Kalça abdüksiyonu | karşı kalça – kalça – diz | önden |
| Omuz fleksiyonu / abdüksiyonu | kalça – omuz – dirsek | yandan / önden |
| Dirsek fleksiyonu | omuz – dirsek – el bileği | yandan |
| Ayak bileği dorsi/plantar fleksiyonu | diz – ayak bileği – ayak ucu (31/32), topuk (29/30) | yandan |
| Gövde eğilmesi | omuz orta noktası – kalça orta noktası ile dikey arası açı | yandan / önden |

İki boyutlu görüntüden ölçümün sınırları:
- Düzlem dışı hareket (örneğin önden çekimde diz fleksiyonu) açıyı olduğundan küçük gösterir.
- Kamera açısı yanlışsa sistem "Kameraya yan dönün" uyarısı verir.
- `worldLandmarks` (3B) yalnızca destekleyici olarak kullanılır. Derinlik tahmini klinik ölçüm için yeterince güvenilir değildir.

## 4. Model seçimi (özet, ayrıntı `docs/MODEL_COMPARISON.md`)
- **Ana model MediaPipe Pose Landmarker Full, yedek Lite.** 33 nokta var, topuk ve ayak ucu dahil. Ayak bileği ölçümü yalnız bu modelde mümkün. 3B dünya koordinatları ve nokta başına görünürlük puanı veriyor. Lisans Apache-2.0.
- MoveNet ve COCO-17 tabanlı modellerde ayak noktası yok. YOLO-pose AGPL-3.0 lisanslı; kapalı ticari üründe ücretli lisans gerekir.
- RTMPose (Halpe26) yalnızca deneysel anahtar arkasında ve ONNX Runtime Web/WebGPU ile denenmeli.
- Seçim nokta sayısına göre değil, **gonyometreye karşı klinik ölçüm hatasına** göre yapılmalı (Bland–Altman, ICC).

## 5. Açık işler
1. Lite gürültüsünde sabit bacaktaki kısa süreli sapmaları azaltmak (kemik uzunluğu ve eklem sınırı projeksiyonu).
2. Web Worker'da çıkarım (PERFORMANCE_REPORT §3).
3. Gerçek hastada ve gerçek telefonda gonyometre doğrulaması (CLINICAL_VALIDATION_PLAN).
