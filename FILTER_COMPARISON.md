# FILTER_COMPARISON – Anatomik nokta stabilizasyonu

Kod: `src/core/tracking/filters.ts`, `src/core/tracking/stabilizer.ts` · Ayarlama: `scripts/tune-filters.ts` (çıktı `test-results/filter-tuning.json`)

## Uygulanan yöntemler

Her anatomik nokta ve her eksen için **bağımsız** filtre durumu tutulur; eklemler ya da ekstremiteler arasında paylaşılan durum yoktur.

| Yöntem | Açıklama | Güçlü yanı | Zayıf yanı |
|---|---|---|---|
| One Euro | Hıza göre kesim frekansı uyarlanan alçak geçiren filtre | Hareket başında düşük gecikme | Yavaş ve ilişkili sapmayı (wander) bastıramaz |
| Kalman (sabit hız) | Konum + hız durumlu, güven ağırlıklı ölçüm gürültüsü (visibility ile R büyür) | Hız tahmini, kısa kayıplarda öngörü | Sabit parametrede hareket–durağanlık dengesi zor |
| **Adaptif Kalman** | Yeniliğe (innovation) göre R'yi uyarlar: kalıcı büyük sapma → gerçek hareket, R küçülür; tek seferlik sapma → aykırı değer | Hareketi gecikmesiz izler, tekil sıçramaları yumuşatır | Parametre ayarı gerekir |
| EMA | Üstel ortalama | Basit | Sabit gecikme |
| Medyan | Kayan medyan (n kare) | Tekil sıçramalara dirençli | Gecikme, merdiven etkisi |
| Güven ağırlıklı | `visibility < 0.5` → ölçüme alınmaz ve gri çizilir; Kalman'da R/visibility | Görünmeyen eklemi kesinmiş gibi göstermez | – |
| Zamansal tutarlılık | Fizyolojik olmayan hız (> 14 gövde/sn) reddedilir (≤3 kare), kalıcıysa kabul edilip filtre yeniden başlatılır; > 400 ms kayıp sonrası kontrollü yeniden başlatma; sağ-sol kimlik düzeltmesi; segment uzunluğu sıçrama kontrolü | Ani koordinat sıçramalarını eler | – |
| Hız tabanlı adaptif (sabitlik) | Pencere yayılımı + medyan tabanlı gürültü tahmini ile sabit/hareketli durum; sabitken çapa etrafında ölü bölge, hareket onaylanınca doğrudan takip | Sabitken titreşimi büyük ölçüde gizler, gerçek hareketi gizlemez | Hareket başlangıcının "hareketli" etiketi ~250 ms gecikir |

## Amaç fonksiyonu (parametreler rastgele seçilmedi)

Her yapılandırma iki veri kümesinde değerlendirildi:
1. **Gerçek MediaPipe kayıtları** (Lite ve Full; sabit ve düşük ışık; 120'şer kare): sabit duruş titreşimi / ham titreşim (`static(real)`).
2. **Sentetik hareketler** (gerçekçi gürültü modeli: beyaz + AR(1) sapma + sıçramalar + sağ-sol karışması + kontralateral sızıntı; 4 egzersiz):
   - sabit fazda gerçek konuma göre hata oranı (`static(synth)`)
   - **hareket sırasında gerçek konuma göre RMSE oranı** (`motion`). 1'den büyükse filtre hareketi geciktiriyor/kaybediyor demektir.
   - sabit kalan bacağın yanlışlıkla "hareketli" sayılma oranı.

Skor = 0,35·static(real) + 0,25·static(synth) + 0,30·motion + 0,5·yanlış hareket (düşük daha iyi). Toplam 10 en iyi ve yöntem başına en iyi sonuçlar aşağıda; tarama 10 yöntem ailesinde toplam yüzlerce yapılandırmayı kapsadı.

### Yöntem başına en iyi yapılandırma

| Yöntem | Parametreler | static(real) | static(synth) | motion RMSE oranı | Sabit bacak yanlış hareket | Skor |
|---|---|---|---|---|---|---|
| kalman-adaptive+still | `q=2 r=0.04 deadband=2.5 frac=0.5 minMove=0.08` | 0.36 | 0.68 | 0.73 | %0.0 | 0.513 |
| kalman | `q=2 r=0.04 deadband=4` | 0.41 | 0.68 | 0.78 | %0.0 | 0.550 |
| kalman-adaptive | `q=2 r=0.04 deadband=4` | 0.41 | 0.69 | 0.79 | %0.0 | 0.553 |
| oneeuro+still | `minCutoff=1.5 beta=3 deadband=2.5 frac=0.3 minMove=0.1 leakMax=0` | 0.40 | 0.59 | 0.91 | %0.0 | 0.561 |
| oneeuro | `minCutoff=1.5 beta=3 deadband=2.5` | 0.43 | 0.58 | 0.91 | %0.7 | 0.574 |
| ema | `alpha=0.5 deadband=4` | 0.39 | 0.65 | 0.96 | %0.0 | 0.588 |
| median | `n=3 deadband=4` | 0.43 | 0.62 | 0.97 | %0.0 | 0.596 |
| none+gating | `deadband=4` | 0.45 | 0.82 | 0.80 | %0.0 | 0.606 |
| raw | `-` | 1.00 | 1.00 | 1.00 | %2.8 | 0.914 |
| v1-equivalent (no landmark filter) | `swap/jump off` | 1.00 | 1.00 | 1.00 | %2.8 | 0.914 |

### İlk 10

| # | Yöntem | Parametreler | static(real) | motion | yanlış hareket | skor |
|---|---|---|---|---|---|---|
| 1 | kalman-adaptive+still | `q=2 r=0.04 deadband=2.5 frac=0.5 minMove=0.08` | 0.356 | 0.733 | %0.0 | 0.513 |
| 2 | kalman-adaptive+still | `q=5 r=0.04 deadband=2.5 frac=0.5 minMove=0.08` | 0.360 | 0.721 | %0.0 | 0.515 |
| 3 | kalman-adaptive+still | `q=2 r=0.04 deadband=2.5 frac=0.7 minMove=0.08` | 0.350 | 0.760 | %0.0 | 0.525 |
| 4 | kalman-adaptive+still | `q=5 r=0.04 deadband=2.5 frac=0.7 minMove=0.08` | 0.351 | 0.746 | %0.0 | 0.525 |
| 5 | kalman-adaptive+still | `q=2 r=0.04 deadband=4 frac=0.5 minMove=0.08` | 0.355 | 0.765 | %0.0 | 0.528 |
| 6 | kalman-adaptive+still | `q=2 r=0.04 deadband=4 frac=0.7 minMove=0.08` | 0.350 | 0.769 | %0.0 | 0.528 |
| 7 | kalman-adaptive+still | `q=5 r=0.04 deadband=4 frac=0.7 minMove=0.08` | 0.351 | 0.756 | %0.0 | 0.528 |
| 8 | kalman-adaptive+still | `q=5 r=0.04 deadband=4 frac=0.5 minMove=0.08` | 0.359 | 0.754 | %0.0 | 0.529 |
| 9 | kalman-adaptive+still | `q=2 r=0.04 deadband=2.5 frac=0.3 minMove=0.1` | 0.380 | 0.774 | %0.0 | 0.530 |
| 10 | kalman-adaptive+still | `q=10 r=0.02 deadband=2.5 frac=0.5 minMove=0.08` | 0.369 | 0.721 | %0.0 | 0.531 |

## Seçilen varsayılan

**Adaptif Kalman (q=2, r=0,04) + sabitlik durumu (ölü bölge K=2,5, çapa oranı 0,5, asgari hareket = gövde uzunluğunun %8'i, sızıntı oranı ≤ 0,25).**

- One Euro, hareket sırasında ham veriye yakın hata verirken (motion ≈ 0,9–1,0), adaptif Kalman hareket sırasındaki hatayı **ham verinin altına** indirdi (≈ 0,73). Yani gerçek hareket gecikmeden takip ediliyor ve gürültü de azalıyor.
- Sabitlik durumu olmadan hiçbir filtre, sabit bacağın modelden gelen sızıntıyla "hareket ediyormuş gibi" görünmesini engelleyemedi (%11–18 yanlış hareket). Sabitlik durumuyla bu oran %0'a indi.

## Gerçek kayıtlarda titreşim azalması (1 sn ısınmadan sonra)

| Kayıt | Kare | Ham | v2 | Azalma |
|---|---|---|---|---|
| lite-static | 120 | %0.67 | %0.23 | **%66** |
| full-static | 120 | %0.45 | %0.12 | **%74** |
| lite-lowlight | 120 | %1.38 | %0.40 | **%71** |
| full-lowlight | 120 | %1.01 | %0.33 | **%67** |
| heavy-static | 45 | %0.30 | %0.09 | **%70** |
| heavy-lowlight | 45 | %1.11 | %0.22 | **%80** |

**Hedef (%70) değerlendirmesi:**
- Gerçek kayıtlarda hedef karışık. Heavy düşük ışıkta %80, Full sabitte %74, Lite düşük ışıkta %71 ile hedefi geçti. Lite sabitte %66, Full düşük ışıkta %67, Heavy sabitte %70 ile hedefin hemen altında ya da sınırında kaldı.
- Sentetik gürültü modelinde azalma %59–65 ve hedefin altında. Bu modelde yavaş ilişkili sapma (AR(1), ρ=0,85–0,9) baskın ve bu sapma hareketten ayırt edilemediği için tamamen bastırılmadı.
- Başarısız tutulan deneyler de raporlandı. Kök noktası için ölü bölge ve mutlak çapalı gösterim titreşimi artırdığı için geri alındı.

## Sınırlamalar
- Gerçek kayıtlar tek bir fotoğraftan türetildi (sabit kişi + yapay sensör gürültüsü). Gerçek video sıkıştırması, hareket bulanıklığı ve otomatik pozlama değişimlerini içermiyor.
- Parametreler, geliştirici ekranından alınacak gerçek hasta-dışı test kayıtlarıyla (`#/debug` → JSON) yeniden ayarlanmalı. Betik bu kayıtları doğrudan kullanacak şekilde genişletilebilir.
